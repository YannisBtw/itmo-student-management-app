import {WebSocketServer, WebSocket} from "ws";
import {requireUser} from "../auth.js";

export function attachRagWebSocket(server, runtime) {
    const wss = new WebSocketServer({
        noServer: true,
        maxPayload: 4096
    });

    const allowedOrigin =
        process.env.ALLOWED_ORIGIN || "http://localhost:3000";

    let closed = false;

    function reject(socket, status, message) {
        socket.end(
            `HTTP/1.1 ${status} ${message}\r\n` +
            "Connection: close\r\n" +
            "Content-Length: 0\r\n\r\n"
        );
    }

    async function upgrade(request, socket, head) {
        const onError = () => socket.destroy();
        socket.on("error", onError);

        try {
            const url = new URL(
                request.url || "/",
                "http://localhost"
            );

            if (url.pathname !== "/api/rag/ws") {
                return reject(socket, 404, "Not Found");
            }

            if (closed || !runtime) {
                return reject(socket, 503, "Service Unavailable");
            }

            if (request.headers.origin !== allowedOrigin) {
                return reject(socket, 403, "Forbidden");
            }

            await requireUser(request, ["ADMIN"]);

            if (closed || socket.destroyed) {
                socket.destroy();
                return;
            }

            socket.removeListener("error", onError);

            wss.handleUpgrade(request, socket, head, ws => {
                wss.emit("connection", ws, request);
            });

        } catch (error) {
            const status = error.status;

            if (status === 401) {
                reject(socket, 401, "Unauthorized");
            } else if (status === 403) {
                reject(socket, 403, "Forbidden");
            } else {
                reject(socket, 503, "Service Unavailable");
            }
        }
    }

    server.on("upgrade", upgrade);

    wss.on("connection", (ws, request) => {
        ws.isAlive = true;
        ws.authRequest = request;

        ws.on("error", () => ws.terminate());

        ws.on("pong", () => {
            ws.isAlive = true;
        });

        ws.send(JSON.stringify({
            type: "CONNECTED"
        }));
    });

    async function broadcastProgress(event) {
        const message = JSON.stringify({
            type: "RAG_PROGRESS",
            data: event
        });

        await Promise.allSettled(
            [...wss.clients].map(async ws => {
                if (ws.readyState !== WebSocket.OPEN) {
                    return;
                }

                try {
                    await requireUser(ws.authRequest, ["ADMIN"]);

                    if (ws.readyState === WebSocket.OPEN) {
                        ws.send(message);
                    }
                } catch {
                    ws.close(1008, "Unauthorized");
                }
            })
        );
    }

    runtime?.bus.on("progress", broadcastProgress);

    const heartbeat = setInterval(() => {
        for (const ws of wss.clients) {
            if (!ws.isAlive) {
                ws.terminate();
                continue;
            }

            ws.isAlive = false;
            ws.ping();
        }
    }, 30000);

    heartbeat.unref();

    return function closeRagWebSocket() {
        closed = true;

        clearInterval(heartbeat);

        server.removeListener("upgrade", upgrade);

        runtime?.bus.off("progress", broadcastProgress);

        for (const ws of wss.clients) {
            ws.terminate();
        }

        wss.close();
    };
}