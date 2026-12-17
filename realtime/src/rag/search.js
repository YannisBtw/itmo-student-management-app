function badRequest(message) {
    const error = new Error(message);
    error.status = 400;
    return error;
}

const RRF_K = 60;
const CANDIDATE_LIMIT = 30;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function fuseResults(resultLists, limit = 5) {
    const merged = new Map();

    for (const {source, hits} of resultLists) {
        const seen = new Set();
        let rank = 0;

        for (const hit of hits) {
            const payload = hit.payload;

            if (!payload?.messageKey) continue;

            const key = payload.messageKey;

            if (seen.has(key)) continue;

            seen.add(key);
            rank++;

            let item = merged.get(key);

            if (!item) {
                item = {
                    messageKey: key,
                    chatId: payload.chatId,
                    chatName: payload.chatName,
                    messageId: payload.messageId,
                    author: payload.author,
                    date: payload.date,
                    originalText: payload.originalText,
                    photos: payload.photos ?? [],
                    score: 0,
                    matches: []
                };

                merged.set(key, item);
            }

            item.score += 1 / (RRF_K + rank);

            item.matches.push({
                source,
                modality: payload.modality,
                similarity: hit.score,
                rank
            });
        }
    }

    return [...merged.values()]
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}

export async function searchAds(
    {query = "", image_b64 = null, limit = 5} = {},
    {embeddings, qdrant}
) {
    const startedAt = Date.now();

    if (typeof query !== "string") {
        throw badRequest("Query must be a string");
    }

    query = query.trim();

    if (query.length > 2000) {
        throw badRequest("Query is too long");
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
        throw badRequest("Limit must be between 1 and 20");
    }

    if (image_b64 !== null) {
        if (
            typeof image_b64 !== "string" ||
            !image_b64.length
        ) {
            throw badRequest("Invalid image");
        }

        if (
            image_b64.length >
            Math.ceil(MAX_IMAGE_BYTES / 3) * 4
        ) {
            const error = new Error("Image is too large");
            error.status = 413;
            throw error;
        }
    }

    if (!query && !image_b64) {
        throw badRequest("Provide text or an image");
    }

    const resultLists = [];

    if (query) {
        const [textVector] = await embeddings.embedTexts(
            [query],
            {
                role: "query",
                recipe: "native"
            }
        );

        const textHits = await qdrant.search({
            vector: textVector,
            modality: "text",
            limit: CANDIDATE_LIMIT
        });

        resultLists.push({
            source: "text-to-text",
            hits: textHits
        });

        const [mediaVector] = await embeddings.embedTexts(
            [query],
            {
                role: "query",
                recipe: "chat"
            }
        );

        const mediaHits = await qdrant.search({
            vector: mediaVector,
            modality: "image",
            limit: CANDIDATE_LIMIT
        });

        resultLists.push({
            source: "text-to-image",
            hits: mediaHits
        });
    }

    if (image_b64) {
        const [result] = await embeddings.embedBatch([
            {
                id: "search-image",
                type: "image",
                image_b64
            }
        ]);

        if (!result?.ok) {
            throw badRequest(
                result?.error || "Cannot process image"
            );
        }

        const imageHits = await qdrant.search({
            vector: result.embedding,
            modality: "image",
            limit: CANDIDATE_LIMIT
        });

        resultLists.push({
            source: "image-to-image",
            hits: imageHits
        });
    }

    const items = fuseResults(resultLists, limit);

    return {
        mode: query && image_b64
            ? "hybrid"
            : image_b64
                ? "image"
                : "text",
        query,
        items,
        elapsedMs: Date.now() - startedAt
    };
}