import path from "node:path";
import {realpath, stat} from "node:fs/promises";
import {createReadStream} from "node:fs";
import {pipeline} from "node:stream/promises";
import {resolveExportDir} from "./config.js";

const CONTENT_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif"
};

function httpError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function isInside(root, target) {
    const relative = path.relative(root, target);

    return relative !== "" &&
        relative !== ".." &&
        !relative.startsWith(".." + path.sep) &&
        !path.isAbsolute(relative);
}

export async function servePhoto(response, url, runtime) {
    const messageKey = url.searchParams.get("messageKey");
    const rawIndex = url.searchParams.get("index");

    if (!messageKey || messageKey.length > 200 ||
        rawIndex === null || !/^\d+$/.test(rawIndex)) {
        throw httpError(400, "Некорректные параметры");
    }

    const index = Number(rawIndex);

    if (!Number.isSafeInteger(index)) {
        throw httpError(400, "Некорректный индекс");
    }

    const points = await runtime.qdrant.scrollByMessage(
        messageKey
    );

    const payload = points.find(point =>
        point.payload?.modality === "image" &&
        point.payload?.photoIndex === index
    )?.payload;

    if (!payload?.photoPath) {
        throw httpError(404, "Фотография не найдена");
    }

    let root;
    let file;
    let info;

    try {
        const dataRoot = await realpath(
            runtime.config.dataDir
        );

        root = await realpath(
            resolveExportDir(runtime.config)
        );

        if (root !== dataRoot && !isInside(dataRoot, root)) {
            throw httpError(403, "Доступ запрещён");
        }

        const candidate = path.resolve(
            root,
            payload.photoPath
        );

        if (!isInside(root, candidate)) {
            throw httpError(403, "Доступ запрещён");
        }

        file = await realpath(candidate);

        if (!isInside(root, file)) {
            throw httpError(403, "Доступ запрещён");
        }

        info = await stat(file);

    } catch (error) {
        if (error.status) throw error;

        throw httpError(404, "Фотография недоступна");
    }

    if (!info.isFile()) {
        throw httpError(404, "Фотография не найдена");
    }

    const contentType = CONTENT_TYPES[
        path.extname(file).toLowerCase()
        ];

    if (!contentType) {
        throw httpError(415, "Неподдерживаемый формат");
    }

    response.writeHead(200, {
        "Content-Type": contentType,
        "Content-Length": info.size,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff"
    });

    try {
        await pipeline(createReadStream(file), response);
    } catch {
        response.destroy();
    }
}