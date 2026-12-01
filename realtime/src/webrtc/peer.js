import {randomUUID} from "node:crypto";
import {PeerConnection} from "node-datachannel";
import {ApiError, javaRequest} from "../api.js";

const connections = new Map();

const HOST_IP = process.env.WEBRTC_HOST_IP;
const PORT_BEGIN = Number(
    process.env.WEBRTC_PORT_BEGIN ?? 50000
);
const PORT_END = Number(
    process.env.WEBRTC_PORT_END ?? 50019
);

export function closePeer(id) {
    const connection = connections.get(id);

    if (!connection) return;

    connections.delete(id);

    clearTimeout(connection.timer);

    connection.peer.close();

    console.log(`[WEBRTC] Closed: ${id}`);
}

export function closeAllPeers() {
    for (const id of connections.keys()) {
        closePeer(id);
    }
}

export async function createPeerAnswer(offer, user, token) {
    if (!HOST_IP) {
        throw new ApiError(
            500,
            "WEBRTC_HOST_IP is not configured"
        );
    }

    if (connections.size >= 20) {
        throw new ApiError(
            503,
            "Too many WebRTC connections"
        );
    }

    const id = randomUUID();

    const peer = new PeerConnection(id, {
        iceServers: [],
        portRangeBegin: PORT_BEGIN,
        portRangeEnd: PORT_END
    });

    const connection = {
        peer,
        user,
        token,
        channel: null,
        timer: null
    };

    connections.set(id, connection);

    connection.timer = setTimeout(() => {
        closePeer(id);
    }, 30000);

    peer.onStateChange(state => {
        console.log(`[WEBRTC] ${id}: ${state}`);

        if (state === "failed" || state === "closed") {
            closePeer(id);
        }
    });

    peer.onDataChannel(channel => {
        if (channel.getLabel() !== "student-events") {
            channel.close();
            return;
        }

        connection.channel = channel;

        channel.onOpen(() => {
            if (!connections.has(id)) return;

            clearTimeout(connection.timer);

            connection.timer = setTimeout(() => {
                closePeer(id);
            }, 15 * 60 * 1000);

            console.log(`[WEBRTC] Channel opened: ${id}`);

            channel.sendMessage(JSON.stringify({
                type: "HELLO",
                message: "Hello from Node.js"
            }));
        });

        channel.onClosed(() => {
            closePeer(id);
        });

        channel.onError(error => {
            console.error("[WEBRTC]", error);
            closePeer(id);
        });
    });

    try {
        return await new Promise((resolve, reject) => {
            let description = null;
            let gatheringComplete = false;

            const candidates = [];

            const timeout = setTimeout(() => {
                reject(new ApiError(
                    504,
                    "WebRTC negotiation timed out"
                ));
            }, 15000);

            function finish() {
                if (!description || !gatheringComplete) {
                    return;
                }

                clearTimeout(timeout);

                if (candidates.length === 0) {
                    reject(new ApiError(
                        503,
                        "No ICE candidates"
                    ));
                    return;
                }

                resolve({
                    connectionId: id,
                    type: "answer",
                    sdp: description,
                    candidates
                });
            }

            peer.onLocalDescription((sdp, type) => {
                if (type !== "answer") return;

                description = sdp
                    .split(/\r?\n/)
                    .filter(line =>
                        !line.startsWith("a=candidate:") &&
                        line !== "a=end-of-candidates"
                    )
                    .join("\r\n");

                finish();
            });

            peer.onLocalCandidate((candidate, mid) => {
                const value = candidate
                    .replace(/^a=/, "");

                const parts = value.split(/\s+/);

                if (
                    parts[2]?.toLowerCase() !== "udp" ||
                    parts[7] !== "host" ||
                    !/^\d+\.\d+\.\d+\.\d+$/.test(parts[4])
                ) {
                    return;
                }

                parts[4] = HOST_IP;

                candidates.push({
                    candidate: parts.join(" "),
                    sdpMid: mid
                });
            });

            peer.onGatheringStateChange(state => {
                if (state === "complete") {
                    gatheringComplete = true;
                    finish();
                }
            });

            try {
                peer.setRemoteDescription(
                    offer.sdp,
                    "offer"
                );
            } catch (error) {
                clearTimeout(timeout);
                reject(error);
            }
        });
    } catch (error) {
        closePeer(id);
        throw error;
    }
}


export async function broadcastStudentEvent(event) {

    const message = JSON.stringify({
        type: "STUDENT_EVENT",
        data: event
    });

    const activeConnections = [...connections.entries()];

    await Promise.allSettled(
        activeConnections.map(async ([id, connection]) => {
            try {
                const channel = connection.channel;

                if (!channel || !channel.isOpen()) {
                    return;
                }

                const user = await javaRequest({
                    path: "/auth/me",
                    token: connection.token
                });

                if (user?.role !== "ADMIN") {
                    closePeer(id);
                    return;
                }

                if (
                    !connections.has(id) ||
                    !channel.isOpen()
                ) {
                    return;
                }

                const sent = channel.sendMessage(message);

                if (!sent) {
                    closePeer(id);
                    return;
                }

                console.log(
                    `[WEBRTC] Sent ${event.type} to ${user.username}`
                );

            } catch (error) {
                console.error(
                    `[WEBRTC] Delivery failed: ${id}`,
                    error.message
                );

                closePeer(id);
            }
        })
    );
}