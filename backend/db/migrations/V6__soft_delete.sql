BEGIN;

CREATE TEMP TABLE soft_delete_before ON COMMIT DROP AS
SELECT
    (SELECT COUNT(*) FROM students_history) AS history_rows,
    (SELECT COUNT(*) FROM outbox_events) AS outbox_rows,
    (SELECT COALESCE(SUM(version), 0) FROM students) AS version_sum,
    (SELECT COUNT(*) FROM students) AS student_rows;



ALTER TABLE students
    ADD COLUMN deleted_at TIMESTAMPTZ DEFAULT NULL;



CREATE INDEX IF NOT EXISTS idx_students_active_id
    ON students(id)
    WHERE deleted_at IS NULL;



CREATE OR REPLACE FUNCTION assert_student_history_consistency()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    target_student_id BIGINT;
    current_version BIGINT;
    history_version BIGINT;
    latest_history_id BIGINT;
    fields_match BOOLEAN;
    deleted_match BOOLEAN;
BEGIN
    IF TG_TABLE_NAME = 'students' THEN
        target_student_id := NEW.id;
    ELSE
        target_student_id := NEW.student_id;
    END IF;

    SELECT
        s.version,
        h.version,
        h.id,

        ROW(
            s.fullname,
            s.isuid,
            s.student_group,
            s.dormitorynumber,
            s.roomnumber,
            s.moveindate,
            s.isforeign,
            s.notes
        )
        IS NOT DISTINCT FROM
        ROW(
            h.fullname,
            h.isuid,
            h.student_group,
            h.dormitorynumber,
            h.roomnumber,
            h.moveindate,
            h.isforeign,
            h.notes
        ),

        s.deleted_at IS NOT DISTINCT FROM
            CASE
                WHEN h.event_type = 'STUDENT_DELETED'
                    THEN h.created_at
                ELSE NULL
            END

    INTO
        current_version,
        history_version,
        latest_history_id,
        fields_match,
        deleted_match

    FROM students s
    LEFT JOIN LATERAL (
        SELECT
            sh.id,
            sh.version,
            sh.fullname,
            sh.isuid,
            sh.student_group,
            sh.dormitorynumber,
            sh.roomnumber,
            sh.moveindate,
            sh.isforeign,
            sh.notes,
            sh.event_type,
            sh.created_at
        FROM students_history sh
        WHERE sh.student_id = s.id
        ORDER BY sh.version DESC
        LIMIT 1
    ) h ON TRUE
    WHERE s.id = target_student_id;

    IF NOT FOUND
        OR history_version IS NULL
        OR current_version IS DISTINCT FROM history_version
        OR fields_match IS DISTINCT FROM TRUE
        OR deleted_match IS DISTINCT FROM TRUE
    THEN
        RAISE EXCEPTION
            'students/current history mismatch for student_id=% (latest history_id=%)',
            target_student_id,
            latest_history_id
            USING ERRCODE = '23514';
    END IF;

    RETURN NULL;
END;
$$;



WITH latest_history AS (
    SELECT DISTINCT ON (student_id)
        student_id,
        event_type,
        created_at
    FROM students_history
    ORDER BY student_id, version DESC
)
UPDATE students s
SET deleted_at = CASE
    WHEN h.event_type = 'STUDENT_DELETED'
        THEN h.created_at
    ELSE NULL
END
FROM latest_history h
WHERE s.id = h.student_id
  AND s.deleted_at IS DISTINCT FROM
      CASE
          WHEN h.event_type = 'STUDENT_DELETED'
              THEN h.created_at
          ELSE NULL
      END;


SET CONSTRAINTS ALL IMMEDIATE;



DO $$
DECLARE
    inconsistent_count BIGINT;
    before_state RECORD;
BEGIN
    SELECT COUNT(*)
    INTO inconsistent_count
    FROM students s
    LEFT JOIN LATERAL (
        SELECT
            version,
            event_type,
            created_at,
            fullname,
            isuid,
            student_group,
            dormitorynumber,
            roomnumber,
            moveindate,
            isforeign,
            notes
        FROM students_history
        WHERE student_id = s.id
        ORDER BY version DESC
        LIMIT 1
    ) h ON TRUE
    WHERE h.version IS NULL
       OR s.version IS DISTINCT FROM h.version
       OR ROW(
            s.fullname,
            s.isuid,
            s.student_group,
            s.dormitorynumber,
            s.roomnumber,
            s.moveindate,
            s.isforeign,
            s.notes
       ) IS DISTINCT FROM ROW(
            h.fullname,
            h.isuid,
            h.student_group,
            h.dormitorynumber,
            h.roomnumber,
            h.moveindate,
            h.isforeign,
            h.notes
       )
       OR s.deleted_at IS DISTINCT FROM
           CASE
               WHEN h.event_type = 'STUDENT_DELETED'
                   THEN h.created_at
               ELSE NULL
           END;

    IF inconsistent_count > 0 THEN
        RAISE EXCEPTION
            'V6 validation failed: % inconsistent students',
            inconsistent_count;
    END IF;

    SELECT *
    INTO before_state
    FROM soft_delete_before;

    IF (SELECT COUNT(*) FROM students_history)
            <> before_state.history_rows

       OR (SELECT COUNT(*) FROM outbox_events)
            <> before_state.outbox_rows

       OR (SELECT COALESCE(SUM(version), 0) FROM students)
            <> before_state.version_sum

       OR (SELECT COUNT(*) FROM students)
            <> before_state.student_rows
    THEN
        RAISE EXCEPTION
            'V6 validation failed: history, Outbox or student versions changed';
    END IF;

    RAISE NOTICE 'V6 validation passed';
END;
$$;

COMMIT;