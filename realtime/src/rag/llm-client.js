export class LlmClient {
    constructor({
                    baseUrl = process.env.LLM_BASE_URL ||
                        "https://openrouter.ai/api/v1",
                    apiKey = process.env.LLM_API_KEY,
                    model = process.env.LLM_MODEL || "openai/gpt-4o",
                    timeoutMs = Number(
                        process.env.LLM_TIMEOUT_MS || 60000
                    ),
                    fetchImpl = fetch
                } = {}) {
        this.baseUrl = baseUrl.replace(/\/$/, "");
        this.apiKey = apiKey;
        this.model = model;
        this.timeoutMs = timeoutMs;
        this.fetch = fetchImpl;
    }

    async complete(messages) {
        if (!this.apiKey) {
            const error = new Error(
                "LLM API key is not configured"
            );

            error.status = 503;
            throw error;
        }

        let response;

        try {
            response = await this.fetch(
                `${this.baseUrl}/chat/completions`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${this.apiKey}`
                    },
                    body: JSON.stringify({
                        model: this.model,
                        messages,
                        temperature: 0.1,
                        max_tokens: 1500
                    }),
                    signal: AbortSignal.timeout(
                        this.timeoutMs
                    )
                }
            );
        } catch (cause) {
            console.error("LLM request failed:", {
                name: cause.name,
                message: cause.message,
                code: cause.cause?.code,
                details: cause.cause?.message
            });

            const error = new Error(
                "LLM service is unavailable"
            );

            error.status = 502;
            throw error;
        }

        if (!response.ok) {
            const error = new Error(
                `LLM provider returned HTTP ${response.status}`
            );

            error.status = 502;
            throw error;
        }

        const result = await response.json();

        const content =
            result.choices?.[0]?.message?.content;

        if (typeof content !== "string" || !content.trim()) {
            const error = new Error("Empty LLM response");
            error.status = 502;
            throw error;
        }

        return {
            content,
            model: result.model || this.model,
            usage: result.usage ?? null
        };
    }
}