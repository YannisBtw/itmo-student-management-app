export function createAuditRepository(pool) {

    async function ensureReady() {
        await pool.query(`
            SELECT 1
            FROM audit_log
            LIMIT 1
        `);
    }

    async function list({
                            page = 0,
                            size = 20,
                            type,
                            actor
                        } = {}) {

        const offset = page * size;

        const values = [
            type || null,
            actor || null
        ];

        const count = await pool.query(`
            SELECT COUNT(*) AS total
            FROM audit_log
            WHERE ($1::text IS NULL OR action = $1)
              AND (
                  $2::text IS NULL
                  OR actor ILIKE '%' || $2 || '%'
              )
        `, values);

        const result = await pool.query(`
            SELECT
                event_id,
                student_id,
                actor,
                action,
                created_at,
                fullname,
                isuid
            FROM audit_log
            WHERE ($1::text IS NULL OR action = $1)
              AND (
                  $2::text IS NULL
                  OR actor ILIKE '%' || $2 || '%'
              )
            ORDER BY created_at DESC, event_id DESC
            LIMIT $3 OFFSET $4
        `, [...values, size, offset]);

        return {
            items: result.rows.map(row => ({
                eventId: String(row.event_id),
                type: row.action,

                occurredAt: new Date(
                    row.created_at
                ).toISOString(),

                actor: row.actor,

                student: {
                    id: Number(row.student_id),
                    isuId: row.isuid,
                    fullName: row.fullname
                }
            })),

            page,
            size,

            total: Number(count.rows[0].total)
        };
    }

    return {
        ensureReady,
        list
    };
}