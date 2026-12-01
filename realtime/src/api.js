const JAVA_API_URL = (
    process.env.JAVA_API_URL ??
    "http://backend:8080/web-lab-3/api"
).replace(/\/+$/, "");

export class ApiError extends Error {
    constructor(status, message, details = null) {
        super(message);

        this.name = "ApiError";
        this.status = status;
        this.details = details;
    }
}

export async function javaRequest({
                                      method = "GET",
                                      path,
                                      token,
                                      body,
                                      headers = {},
                                      signal
                                  }) {
    const url = JAVA_API_URL + path;

    const requestHeaders = {
        Accept: "application/json",
        ...headers
    };

    if (token) {
        requestHeaders.Cookie = `access_token=${token}`;
    }

    if (body !== undefined) {
        requestHeaders["Content-Type"] = "application/json";
    }

    let response;
    let text;

    try {
        const timeout = AbortSignal.timeout(15000);

        response = await fetch(url, {
            method,
            headers: requestHeaders,
            body: body === undefined
                ? undefined
                : JSON.stringify(body),
            signal: signal
                ? AbortSignal.any([signal, timeout])
                : timeout
        });

        text = await response.text();

    } catch (error) {
        if (
            error.name === "TimeoutError" ||
            error.name === "AbortError"
        ) {
            const apiError = new ApiError(
                504,
                "Java API request timed out"
            );

            apiError.code = "ETIMEDOUT";

            throw apiError;
        }

        const apiError = new ApiError(
            503,
            "Java backend is unavailable"
        );

        apiError.code = "NETWORK_ERROR";

        throw apiError;
    }

    let data = null;

    if (text) {
        try {
            data = JSON.parse(text);
        } catch {
            data = text;
        }
    }

    if (!response.ok) {
        throw new ApiError(
            response.status,
            data?.message ??
            `Java API returned ${response.status}`,
            data?.details ?? null
        );
    }

    return data;
}