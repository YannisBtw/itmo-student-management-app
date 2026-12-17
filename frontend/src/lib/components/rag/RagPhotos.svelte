<script>
    let {source} = $props();

    function photoUrl(index) {
        const params = new URLSearchParams({
            messageKey: source.messageKey,
            index: String(index)
        });

        return `/api/rag/photo?${params}`;
    }
</script>

{#if source.photos?.length}
    <div class="rag-photos">
        {#each source.photos as photo, index}
            <a
                href={photoUrl(index)}
                target="_blank"
                rel="noopener noreferrer"
                class="rag-photo-link"
            >
                <img
                    src={photoUrl(index)}
                    alt={"Фотография объявления №" + source.messageId}
                    loading="lazy"
                />
            </a>
        {/each}
    </div>
{/if}