import {javaRequest} from "../api.js";
import {handleStudentEvent} from "./handler.js";

const INTERVAL_MS = 1000;

let running = false;
let timer = null;

async function consumeEvents() {

    if (!running) return;

    try {
        const headers = {
            "X-Internal-Token":
            process.env.INTERNAL_SERVICE_TOKEN
        };

        const events = await javaRequest({
            method: "GET",
            path: "/internal/events?limit=100",
            headers
        });

        if (!Array.isArray(events)) {
            throw new Error(
                "Invalid outbox response"
            );
        }

        for (const event of events) {

            if (!running) break;

            await handleStudentEvent(event);

            await javaRequest({
                method: "POST",
                path:
                    `/internal/events/${event.eventId}/ack`,
                headers
            });

            console.log(
                `[OUTBOX] Processed: ${event.type} ${event.eventId}`
            );
        }

    } catch (error) {
        console.error(
            "[OUTBOX] Processing failed:",
            error.message
        );

    } finally {
        if (running) {
            timer = setTimeout(
                consumeEvents,
                INTERVAL_MS
            );
        }
    }
}

export function startEventConsumer() {

    if (running) return;

    if (!process.env.INTERNAL_SERVICE_TOKEN) {
        throw new Error(
            "INTERNAL_SERVICE_TOKEN is not configured"
        );
    }

    running = true;

    console.log("[OUTBOX] Consumer started");

    void consumeEvents();
}

export function stopEventConsumer() {

    running = false;

    clearTimeout(timer);

    console.log("[OUTBOX] Consumer stopped");
}