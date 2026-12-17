<script>
    import RagPhotos from "./RagPhotos.svelte";

    let {sources = []} = $props();

    function formatDate(date) {
        if (!date) return "Не указана";

        return new Date(date).toLocaleString("ru-RU");
    }

    const matchNames = {
        "text-to-text": "Текст → текст",
        "text-to-image": "Текст → фото",
        "image-to-image": "Фото → фото"
    };
</script>

<section class="rag-sources">
    <h2>Подтверждающие источники</h2>

    {#if sources.length === 0}
        <p class="hint">
            Подтверждающие источники отсутствуют.
        </p>
    {:else}
        {#each sources as source (source.messageKey)}
            <article
                class="rag-source"
                id={"source-" + source.sourceNumber}
            >
                <div class="rag-source-header">
                    <strong>
                        [{source.sourceNumber}]
                        Сообщение №{source.messageId}
                    </strong>
                </div>

                <div class="rag-meta">
                    <span>
                        Автор: {source.author || "Не указан"}
                    </span>

                    <span>
                        Дата: {formatDate(source.date)}
                    </span>
                </div>

                <RagPhotos {source}/>

                <div class="rag-quote">
                    {source.originalText ||
                    "Сообщение без текстового описания."}
                </div>

                {#if source.matches?.length}
                    <div class="rag-matches">
                        {#each source.matches as match}
                            <span class="rag-badge">
                                {matchNames[match.source] || match.source}
                                · {match.similarity.toFixed(3)}
                            </span>
                        {/each}
                    </div>
                {/if}
            </article>
        {/each}
    {/if}
</section>