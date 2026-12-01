import {error} from "@sveltejs/kit";
import {apiRequest} from "$lib/server/api.js";

const TYPES = new Set([
    "STUDENT_CREATED",
    "STUDENT_UPDATED",
    "STUDENT_DELETED"
]);

export async function load({locals, url, depends}) {

    if (locals.user?.role !== "ADMIN") {
        throw error(403, "Недостаточно прав");
    }

    depends("app:audit");

    const page = Number(
        url.searchParams.get("page") ?? 0
    );

    const size = 20;

    const type =
        url.searchParams.get("type") ?? "";

    const actor =
        url.searchParams.get("actor") ?? "";

    if (
        !Number.isInteger(page) ||
        page < 0 ||
        (type && !TYPES.has(type))
    ) {
        throw error(400, "Некорректные параметры");
    }

    let result;

    try {
        result = await apiRequest({
            service: "realtime",
            method: "GET",
            path: "/audit",
            token: locals.token,
            query: {
                page,
                size,
                type,
                actor
            }
        });

    } catch (e) {
        throw error(
            e.status || 500,
            e.userMessage ??
            "Не удалось загрузить журнал"
        );
    }

    return {
        events: result.items,
        page: result.page,
        size: result.size,
        total: result.total,
        filters: {
            type,
            actor
        }
    };
}