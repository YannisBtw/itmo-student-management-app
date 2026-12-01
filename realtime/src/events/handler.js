import {appendAuditEvent} from "../audit/service.js";
import {broadcastStudentEvent} from "../webrtc/peer.js";

const FRONTEND_URL = (
    process.env.FRONTEND_URL ??
    "http://frontend:3000"
).replace(/\/+$/, "");

async function invalidateStudentCache() {

    const response = await fetch(
        FRONTEND_URL + "/internal/cache/students",
        {
            method: "POST",
            headers: {
                "X-Internal-Token":
                process.env.INTERNAL_SERVICE_TOKEN
            },
            signal: AbortSignal.timeout(5000)
        }
    );

    if (!response.ok) {
        throw new Error(
            `Cache invalidation failed: ${response.status}`
        );
    }

    console.log("[EVENTS] Student cache invalidated");
}

export async function handleStudentEvent(event) {

    await appendAuditEvent(event);

    console.log(
        `[EVENTS] Audit saved: ${event.eventId}`
    );

    await invalidateStudentCache();

    await broadcastStudentEvent(event);
}