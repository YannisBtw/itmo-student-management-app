export function realtimeRequest(path, options = {}) {
    return fetch(`/api/realtime${path}`, {
        ...options,
        credentials: "same-origin"
    });
}

export async function realtimeErrorMessage(response) {

    const payload = await response.json()
        .catch(() => null);

    if (response.status === 401) {
        return "Сессия истекла. Обновите страницу.";
    }

    if (response.status === 403) {
        return "Недостаточно прав";
    }

    if (response.status === 413) {
        return "Файл превышает допустимый размер";
    }

    return payload?.message ??
        `Ошибка запроса (${response.status})`;
}