import {error, fail, redirect} from "@sveltejs/kit";

import {
    getStudent,
    updateStudent
} from "$lib/server/students.js";

import {readStudentForm} from
        "$lib/server/studentForm.js";

import {clearCache} from
        "$lib/server/cache.js";


export async function load({params, locals}) {

    if (locals.user?.role !== "ADMIN") {
        throw redirect(303, "/students");
    }

    try {
        const student = await getStudent(
            locals.token,
            params.id
        );

        return {student};

    } catch (e) {
        throw error(
            e.status || 503,
            e.userMessage ??
            "Не удалось загрузить студента"
        );
    }
}


export const actions = {

    default: async ({request, params, locals}) => {

        if (locals.user?.role !== "ADMIN") {
            return fail(403, {
                error: "Недостаточно прав"
            });
        }

        const form = await request.formData();

        const values = Object.fromEntries(form);

        const rawVersion = form.get("version");

        const version = Number(rawVersion);

        if (
            rawVersion === null ||
            !/^\d+$/.test(String(rawVersion)) ||
            !Number.isSafeInteger(version) ||
            version < 0
        ) {
            return fail(400, {
                error: "Некорректная версия студента",
                values
            });
        }

        const payload = readStudentForm(form);

        try {
            await updateStudent(
                locals.token,
                params.id,
                payload,
                version
            );

        } catch (e) {

            if (e.status === 409) {
                clearCache();
            }

            return fail(e.status || 503, {
                error: e.userMessage ??
                    "Не удалось сохранить изменения",

                versionConflict:
                    e.status === 409 &&
                    e.message === "Student version conflict",

                fieldErrors: e.fieldErrors ?? {},

                values
            });
        }

        throw redirect(
            303,
            `/students/${params.id}`
        );
    }
};