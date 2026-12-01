import {ApiError, javaRequest} from "./api.js";

function readAccessToken(request) {
    const cookies = request.headers.cookie ?? "";

    const accessCookie = cookies
        .split(";")
        .map(cookie => cookie.trim())
        .find(cookie => cookie.startsWith("access_token="));

    if (!accessCookie) {
        return null;
    }

    return accessCookie.slice("access_token=".length);
}

export async function requireUser(
    request,
    roles = ["USER", "ADMIN"]
) {
    const token = readAccessToken(request);

    if (!token) {
        throw new ApiError(
            401,
            "Authentication required"
        );
    }

    const user = await javaRequest({
        method: "GET",
        path: "/auth/me",
        token
    });

    if (!user || !user.username || !user.role) {
        throw new ApiError(
            502,
            "Invalid authentication response"
        );
    }

    if (!roles.includes(user.role)) {
        throw new ApiError(
            403,
            "Insufficient role"
        );
    }

    return {
        user,
        token
    };
}