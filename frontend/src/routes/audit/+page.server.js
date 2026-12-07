import {error, fail, redirect} from "@sveltejs/kit";
import {apiRequest} from "$lib/server/api.js";

import {restoreStudent} from "$lib/server/students.js";

const TYPES = new Set([
    "STUDENT_CREATED",
    "STUDENT_UPDATED",
    "STUDENT_DELETED",
    "STUDENT_RESTORED",
    "STUDENT_BASELINED"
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


export const actions = {

    restore: async ({request, locals}) => {

        if (locals.user?.role !== "ADMIN") {
            return fail(403, {
                error: "Недостаточно прав"
            });
        }

        const form = await request.formData();

        const id = String(
            form.get("studentId") ?? ""
        );

        if (!/^[1-9]\d*$/.test(id)) {
            return fail(400, {
                error: "Некорректный ID студента"
            });
        }

        try {
            await restoreStudent(
                locals.token,
                id
            );

        } catch (e) {
            return fail(e.status || 500, {
                error: e.userMessage ??
                    "Не удалось восстановить студента"
            });
        }

        throw redirect(
            303,
            `/students/${id}`
        );
    }
};