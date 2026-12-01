import {env} from "$env/dynamic/private";
import {timingSafeEqual} from "node:crypto";
import {clearCache} from "$lib/server/cache.js";

export function POST({request}) {

    const token = request.headers.get(
        "X-Internal-Token"
    );

    const expected = env.INTERNAL_SERVICE_TOKEN;

    if (!expected || !token) {
        return new Response(null, {
            status: 403
        });
    }

    const actualBuffer = Buffer.from(token);
    const expectedBuffer = Buffer.from(expected);

    if (
        actualBuffer.length !== expectedBuffer.length ||
        !timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
        return new Response(null, {
            status: 403
        });
    }

    clearCache();

    return new Response(null, {
        status: 204
    });
}