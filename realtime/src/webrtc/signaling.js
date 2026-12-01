import {ApiError} from "../api.js";
import {requireUser} from "../auth.js";
import {sendJson} from "../http.js";
import {createPeerAnswer} from "./peer.js";

const ALLOWED_ORIGIN =
    process.env.ALLOWED_ORIGIN ??
    "http://localhost:3000";

async function readJson(request) {
    const chunks = [];
    let size = 0;

    for await (const chunk of request) {
        size += chunk.length;

        if (size > 65536) {
            throw new ApiError(
                413,
                "Request body is too large"
            );
        }

        chunks.push(chunk);
    }

    try {
        return JSON.parse(
            Buffer.concat(chunks).toString("utf8")
        );
    } catch {
        throw new ApiError(
            400,
            "Invalid JSON"
        );
    }
}

export async function handleSignaling(
    request,
    response,
    url
) {
    if (
        url.pathname !==
        "/api/realtime/webrtc/offer"
    ) {
        return false;
    }

    if (request.method !== "POST") {
        response.setHeader("Allow", "POST");

        throw new ApiError(
            405,
            "Method not allowed"
        );
    }

    const {user, token} = await requireUser(
        request,
        ["ADMIN"]
    );

    if (request.headers.origin !== ALLOWED_ORIGIN) {
        throw new ApiError(
            403,
            "Invalid origin"
        );
    }

    const contentType = String(
        request.headers["content-type"] ?? ""
    ).split(";")[0].trim().toLowerCase();

    if (contentType !== "application/json") {
        throw new ApiError(
            415,
            "Expected application/json"
        );
    }

    const offer = await readJson(request);

    if (
        offer?.type !== "offer" ||
        typeof offer.sdp !== "string" ||
        !offer.sdp
    ) {
        throw new ApiError(
            400,
            "Invalid SDP offer"
        );
    }

    const answer = await createPeerAnswer(
        offer,
        user,
        token
    );

    sendJson(response, 200, answer);

    return true;
}