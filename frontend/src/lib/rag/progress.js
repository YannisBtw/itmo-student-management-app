export function connectRagProgress({
                                       onProgress,
                                       onStatus,
                                       onConnected
                                   } = {}) {
    let socket;
    let reconnectTimer;
    let stopped = false;
    let delay = 1000;

    function connect() {
        if (stopped) return;

        const protocol =
            window.location.protocol === "https:"
                ? "wss:"
                : "ws:";

        const url =
            `${protocol}//${window.location.host}/api/rag/ws`;

        onStatus?.("connecting");

        socket = new WebSocket(url);

        socket.onopen = () => {
            delay = 1000;
            onStatus?.("connected");
            onConnected?.();
        };

        socket.onmessage = event => {
            try {
                const message = JSON.parse(event.data);

                if (message.type === "RAG_PROGRESS") {
                    onProgress?.(message.data);
                }
            } catch (error) {
                console.error("Invalid RAG event", error);
            }
        };

        socket.onerror = () => {
            socket.close();
        };

        socket.onclose = () => {
            if (stopped) return;

            onStatus?.("disconnected");

            reconnectTimer = setTimeout(
                connect,
                delay
            );

            delay = Math.min(delay * 2, 15000);
        };
    }

    connect();

    return () => {
        stopped = true;
        clearTimeout(reconnectTimer);
        socket?.close();
    };
}