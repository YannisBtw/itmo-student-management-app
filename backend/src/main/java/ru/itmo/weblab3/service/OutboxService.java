package ru.itmo.weblab3.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.json.Json;
import jakarta.json.JsonArray;
import jakarta.json.JsonArrayBuilder;
import jakarta.json.JsonReader;
import jakarta.json.bind.Jsonb;
import jakarta.json.bind.JsonbBuilder;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.transaction.Transactional;

import java.io.StringReader;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@ApplicationScoped
public class OutboxService {

    @PersistenceContext(unitName = "studentPU")
    private EntityManager entityManager;

    @Transactional
    public void studentEvent(
            String eventType,
            Long studentId,
            String actor,
            Object oldData,
            Object newData
    ) {
        Map<String, Object> payload =
                new LinkedHashMap<>();

        payload.put("oldData", oldData);
        payload.put("newData", newData);

        try (Jsonb jsonb = JsonbBuilder.create()) {

            entityManager.createNativeQuery("""
                INSERT INTO outbox_events
                    (id, aggregate_type, aggregate_id,
                     event_type, payload, actor)
                VALUES
                    (?1, 'STUDENT', ?2,
                     ?3, CAST(?4 AS jsonb), ?5)
                """)
                    .setParameter(1, UUID.randomUUID())
                    .setParameter(2, String.valueOf(studentId))
                    .setParameter(3, eventType)
                    .setParameter(4, jsonb.toJson(payload))
                    .setParameter(
                            5,
                            actor == null || actor.isBlank()
                                    ? "unknown"
                                    : actor
                    )
                    .executeUpdate();

        } catch (Exception e) {
            throw new IllegalStateException(
                    "Unable to persist student outbox event",
                    e
            );
        }
    }

    @Transactional
    public JsonArray findPendingEvents(int limit) {

        List<?> rows = entityManager.createNativeQuery("""
            SELECT CAST(
                jsonb_build_object(
                    'eventId', CAST(id AS text),
                    'type', event_type,
                    'occurredAt', created_at,
                    'actor', actor,
                    'student', jsonb_build_object(
                        'id', CAST(aggregate_id AS bigint),
                        'isuId', COALESCE(
                            payload->'newData'->'isuId',
                            payload->'oldData'->'isuId'
                        ),
                        'fullName', COALESCE(
                            payload->'newData'->'fullName',
                            payload->'oldData'->'fullName'
                        )
                    )
                ) AS text
            )
            FROM outbox_events
            WHERE processed_at IS NULL
              AND aggregate_type = 'STUDENT'
            ORDER BY created_at, id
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
    public boolean acknowledge(UUID eventId) {

        int updated = entityManager.createNativeQuery("""
            UPDATE outbox_events
            SET processed_at =
                COALESCE(processed_at, CURRENT_TIMESTAMP)
            WHERE id = CAST(?1 AS uuid)
            """)
                .setParameter(1, eventId.toString())
                .executeUpdate();

        return updated > 0;
    }
}