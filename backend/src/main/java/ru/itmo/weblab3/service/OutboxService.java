package ru.itmo.weblab3.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonArrayBuilder;
import jakarta.json.JsonReader;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;

import java.io.StringReader;
import java.util.List;

@ApplicationScoped
public class OutboxService {

    @PersistenceContext(unitName = "studentPU")
    private EntityManager entityManager;

    @Transactional
    public void studentEvent(Long historyId) {

        entityManager.createNativeQuery("""
                        INSERT INTO outbox_events (history_id)
                        VALUES (?1)
                        """)
                .setParameter(1, historyId)
                .executeUpdate();
    }

    @Transactional
    public JsonArray findPendingEvents(int limit) {

        List<?> rows = entityManager.createNativeQuery("""
                        SELECT CAST(
                            jsonb_build_object(
                                'eventId', CAST(h.id AS text),
                                'type', h.event_type,
                                'occurredAt', h.created_at,
                                'actor', h.actor,
                                'student', jsonb_build_object(
                                    'id', h.student_id,
                                    'isuId', h.isuid,
                                    'fullName', h.fullname
                                )
                            ) AS text
                        )
                        FROM outbox_events o
                        JOIN students_history h
                            ON h.id = o.history_id
                        ORDER BY h.created_at, h.id
                        LIMIT ?1
                        """)
                .setParameter(1, limit)
                .getResultList();

        JsonArrayBuilder result =
                Json.createArrayBuilder();

        for (Object row : rows) {
            try (JsonReader reader = Json.createReader(
                    new StringReader(row.toString())
            )) {
                result.add(reader.readObject());
            }
        }

        return result.build();
    }

    @Transactional
    public void acknowledge(Long historyId) {

        entityManager.createNativeQuery("""
                        DELETE FROM outbox_events
                        WHERE history_id = ?1
                        """)
                .setParameter(1, historyId)
                .executeUpdate();
    }
}