const BASE_URL = "/api/rag";

async function request(path, options = {}) {
    const response = await fetch(`${BASE_URL}${path}`, {
        ...options,
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.message ||
            data.error ||
            `HTTP ${response.status}`
        );
    }

    return data;
}

export function getRagHealth() {
    return request("/health");
}

export function startIndexing(force = false) {
    return request("/index", {
        method: "POST",
        body: JSON.stringify({force})
    });
}

export function getIndexingJobs() {
    return request("/index");
}

export function getIndexingJob(jobId) {
    return request(
        `/index/${encodeURIComponent(jobId)}`
    );
}

export function retryIndexingJob(jobId) {
    return request(
        `/index/${encodeURIComponent(jobId)}/retry`,
        {
            method: "POST",
            body: JSON.stringify({})
        }
    );
}

export function askRag(query, imageBase64 = null) {
    const body = {
        query: query.trim()
    };

    if (imageBase64) {
        body.image_b64 = imageBase64;
    }

    return request("/ask", {
        method: "POST",
        body: JSON.stringify(body)
    });
}

export function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
            const result = String(reader.result);
            resolve(result.slice(result.indexOf(",") + 1));
        };

        reader.onerror = () => {
            reject(new Error("Не удалось прочитать файл"));
        };

        reader.readAsDataURL(file);
    });
}