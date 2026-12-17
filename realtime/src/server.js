import http from "node:http";

import {handleCsv} from "./csv/routes.js";
import {handleAudit} from "./audit/routes.js";

import {sendError, sendJson} from "./http.js";
import {auditRepository} from "./audit/service.js";

import {handleSignaling} from "./webrtc/signaling.js";
import {closeAllPeers} from "./webrtc/peer.js";

import {startEventConsumer, stopEventConsumer} from "./events/consumer.js";

import {pool} from "./db.js";

import {ragConfig} from "./rag/config.js";
import {createRagRuntime} from "./rag/queue.js";
import {handleRag} from "./rag/routes.js";
import {attachRagWebSocket} from "./rag/websocket.js";

const port = Number(process.env.REALTIME_PORT ?? 3001);

const config = ragConfig();

let ragRuntime = null;

if (config.enabled) {
    ragRuntime = await createRagRuntime(config);
    console.log("RAG runtime initialized");
}

const server = http.createServer(
    async (request, response) => {
        try {
            const url = new URL(
                request.url || "/",
                `http://${request.headers.host || "localhost"}`
            );

            if (
                request.method === "GET" &&
                url.pathname === "/health"
            ) {
                await auditRepository.ensureReady();

                sendJson(response, 200, {
                    status: "ok",
                    service: "student-events-service"
                });

                return;
            }

            if (
                await handleRag(
                    request, response, url, ragRuntime
                )
            ) return;

            if (
                await handleSignaling(
                    request, response, url
                )
            ) return;

            if (
                await handleCsv(
                    request, response, url
                )
            ) return;

            if (
                await handleAudit(
                    request, response, url
                )
            ) return;

            sendError(
                response,
                404,
                "Маршрут не найден"
            );

        } catch (error) {
            if (
                !response.headersSent &&
                !response.destroyed
            ) {
                sendError(
                    response,
                    error.status || 500,
                    error.status
                        ? error.message
                        : "Внутренняя ошибка сервера"
                );
            } else if (!response.destroyed) {
                response.destroy(error);
            }

            console.error(error);
        }
    }
);

const closeRagWebSocket = attachRagWebSocket(
    server,
    ragRuntime
);

server.listen(port, "0.0.0.0", () => {
    console.log(
        `Student events service listening on ${port}`
    );

    startEventConsumer();
});

let shuttingDown = false;

function shutdown() {
    if (shuttingDown) return;

    shuttingDown = true;

    stopEventConsumer();

    closeAllPeers();

    closeRagWebSocket();

    server.close(async () => {
        try {
            await ragRuntime?.close();

            await pool.end();

            process.exit(0);
        } catch (error) {
            console.error(error);

            process.exit(1);
        }
    });

    setTimeout(() => {
        process.exit(1);
    }, 10000).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);