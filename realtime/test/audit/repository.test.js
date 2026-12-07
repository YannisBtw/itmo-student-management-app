import test from "node:test";
import assert from "node:assert/strict";

import {
    createAuditRepository
} from "../../src/audit/repository.js";

test("reads paginated audit records", async () => {

    const calls = [];

    const pool = {
        async query(sql, values) {

            calls.push({sql, values});

            if (sql.includes("COUNT(*)")) {
                return {
                    rows: [{total: "1"}]
                };
            }

            return {
                rows: [{
                    event_id: "101",
                    student_id: "15",
                    actor: "admin",
                    action: "STUDENT_CREATED",

                    created_at: new Date(
                        "2026-12-01T10:00:00Z"
                    ),

                    fullname: "Иванов Иван",
                    isuid: 123456
                }]
            };
        }
    };

    const repository =
        createAuditRepository(pool);

    const result = await repository.list({
        page: 1,
        size: 20,
        type: "STUDENT_CREATED",
        actor: "adm"
    });

    assert.equal(result.total, 1);
    assert.equal(result.page, 1);

    assert.equal(
        result.items[0].eventId,
        "101"
    );

    assert.equal(
        result.items[0].student.id,
        15
    );

    assert.equal(
        result.items[0].type,
        "STUDENT_CREATED"
    );

    assert.deepEqual(
        calls[0].values,
        ["STUDENT_CREATED", "adm"]
    );

    assert.deepEqual(
        calls[1].values,
        ["STUDENT_CREATED", "adm", 20, 20]
    );

    assert.match(
        calls[1].sql,
        /FROM audit_log/
    );
});

test("checks audit view availability", async () => {

    const pool = {
        async query(sql) {
            assert.match(sql, /FROM audit_log/);
            return {rows: []};
        }
    };

    const repository =
        createAuditRepository(pool);

    await repository.ensureReady();
});