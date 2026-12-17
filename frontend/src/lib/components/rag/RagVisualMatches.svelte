<script>
    import RagPhotos from "./RagPhotos.svelte";

    let {items = []} = $props();

    function visualMatch(item) {
        return item.matches?.find(
            match => match.source === "image-to-image"
        );
    }

    function formatDate(date) {
        return date
            ? new Date(date).toLocaleString("ru-RU")
            : "Не указана";
    }
</script>

{#if items.length}
    <section class="rag-sources">
        <h2>Визуально похожие объявления</h2>

        <p class="hint">
            Результаты сравнения эмбеддингов фотографий.
            Визуальное сходство не гарантирует совпадение
            характеристик товара.
        </p>

        <div class="rag-visual-grid">
            {#each items as item (item.messageKey)}
                <article class="rag-visual-card">

                    <RagPhotos source={item}/>

                    <div class="rag-visual-content">
                        <strong>
                            Сообщение №{item.messageId}
                        </strong>

                        {#if visualMatch(item)}
                            <div class="rag-matches">
                                <span class="rag-badge">
                                    Сходство:
                                    {visualMatch(item).similarity.toFixed(3)}
                                </span>

                                <span class="rag-badge">
                                    Ранг: {visualMatch(item).rank}
                                </span>
                            </div>
                        {/if}

                        <div class="rag-meta">
                            <span>
                                {item.author || "Автор не указан"}
                            </span>

                            <span>
                                {formatDate(item.date)}
                            </span>
                        </div>

                        <p class="rag-visual-description">
                            {item.originalText ||
                            "Текстовое описание отсутствует"}
                        </p>
                    </div>
                </article>
            {/each}
        </div>
    </section>
{/if}