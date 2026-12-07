import {invalidateAll} from "$app/navigation";
import {realtimeRequest} from "./http.js";
import {publishStudentEvent} from "./events.js";

const EVENT_TYPES = new Set([
    "STUDENT_CREATED",
    "STUDENT_UPDATED",
    "STUDENT_DELETED",
    "STUDENT_RESTORED"
]);

function waitForIceGathering(peer, signal) {

    return new Promise((resolve, reject) => {

        function cleanup() {
            peer.removeEventListener(
                "icegatheringstatechange",
                check
            );

            signal.removeEventListener(
                "abort",
                abort
            );
        }

        function check() {
            if (peer.iceGatheringState === "complete") {
                cleanup();
                resolve();
            }
        }

        function abort() {
            cleanup();
            reject(new Error("Connection cancelled"));
        }

        if (signal.aborted) {
            abort();
            return;
        }

        signal.addEventListener("abort", abort, {
            once: true
        });

        peer.addEventListener(
            "icegatheringstatechange",
            check
        );

        check();
    });
}

export function startRealtimeConnection() {

    let peer = null;
    let controller = null;

    let retryTimer = null;
    let connectionTimer = null;

    let stopped = false;
    let retryDelay = 1000;

    const receivedEvents = new Set();

    function closeConnection() {

        clearTimeout(connectionTimer);

        const current = peer;
        peer = null;

        controller?.abort();
        controller = null;

        current?.close();
    }

    function reconnect(current) {

        if (stopped || peer !== current) {
            return;
        }

        closeConnection();

        retryTimer = setTimeout(
            connect,
            retryDelay
        );

        retryDelay = Math.min(
            retryDelay * 2,
            15000
        );
    }

    function handleMessage(message) {

        let payload;

        try {
            payload = JSON.parse(message.data);
        } catch {
            return;
        }

        if (payload?.type !== "STUDENT_EVENT") {
            return;
        }

        const event = payload.data;

        if (
            typeof event?.eventId !== "string" ||
            !EVENT_TYPES.has(event.type)
        ) {
            return;
        }

        if (receivedEvents.has(event.eventId)) {
            return;
        }

        receivedEvents.add(event.eventId);

        if (receivedEvents.size > 1000) {
            const oldest = receivedEvents
                .values()
                .next()
                .value;

            receivedEvents.delete(oldest);
        }

        publishStudentEvent(event);
    }

    async function connect() {

        if (stopped) return;

        let current;

        try {
            current = new RTCPeerConnection({
                iceServers: []
            });
        } catch (error) {
            console.error("[WEBRTC]", error);
            return;
        }

        peer = current;

        controller = new AbortController();

        const signal = controller.signal;

        connectionTimer = setTimeout(() => {
            reconnect(current);
        }, 30000);

        try {
            const channel = current.createDataChannel(
                "student-events"
            );

            channel.onopen = () => {

                if (peer !== current) return;

                clearTimeout(connectionTimer);

                retryDelay = 1000;

                console.log("[WEBRTC] Connected");
            };

            channel.onmessage = message => {
                if (peer === current && !stopped) {
                    handleMessage(message);
                }
            };

            channel.onclose = () => {
                reconnect(current);
            };

            channel.onerror = () => {
                reconnect(current);
            };

            current.onconnectionstatechange = () => {

                if (
                    ["failed", "closed", "disconnected"]
                        .includes(current.connectionState)
                ) {
                    reconnect(current);
                }
            };

            const offer = await current.createOffer();

            await current.setLocalDescription(offer);

            await waitForIceGathering(current, signal);

            const response = await realtimeRequest(
                "/webrtc/offer",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(
                        current.localDescription
                    ),
                    signal
                }
            );

            if (response.status === 401) {
                await invalidateAll();

                throw new Error(
                    "WebRTC authentication expired"
                );
            }

            if (!response.ok) {
                throw new Error(
                    `Signaling error: ${response.status}`
                );
            }

            const answer = await response.json();

            await current.setRemoteDescription({
                type: answer.type,
                sdp: answer.sdp
            });

            for (const candidate of answer.candidates) {
                await current.addIceCandidate(candidate);
            }

        } catch (error) {

            if (stopped || peer !== current) {
                return;
            }

            console.error("[WEBRTC]", error.message);

            reconnect(current);
        }
    }

    void connect();

    return function stop() {

        stopped = true;

        clearTimeout(retryTimer);

        closeConnection();

        receivedEvents.clear();
    };
}