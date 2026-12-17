<script>
    import {
        askRag,
        fileToBase64
    } from "$lib/rag/api.js";

    import RagSources from "./RagSources.svelte";
    import RagVisualMatches from "./RagVisualMatches.svelte";


    let query = $state("");
    let imageFile = $state(null);
    let imagePreview = $state("");
    let imageInput = $state(null);

    let loading = $state(false);
    let error = $state("");
    let result = $state(null);

    const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

    function clearImage() {
        imageFile = null;
        imagePreview = "";

        if (imageInput) {
            imageInput.value = "";
        }
    }

    function selectImage(event) {
        error = "";

        const file = event.currentTarget.files?.[0];

        if (!file) return;

        if (!file.type.startsWith("image/")) {
            clearImage();
            error = "Выберите изображение";
            return;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            clearImage();
            error = "Размер изображения превышает 10 МБ";
            return;
        }

        imageFile = file;

        const reader = new FileReader();

        reader.onload = () => {
            if (imageFile === file) {
                imagePreview = String(reader.result);
            }
        };

        reader.readAsDataURL(file);
    }

    async function submit(event) {
        event.preventDefault();

        if (loading) return;

        if (!query.trim() && !imageFile) {
            error = "Введите вопрос или загрузите фотографию";
            return;
        }

        loading = true;
        error = "";
        result = null;

        try {
            const imageBase64 = imageFile
                ? await fileToBase64(imageFile)
                : null;

            result = await askRag(query, imageBase64);

        } catch (e) {
            error = e.message ||
                "Не удалось выполнить поиск";
        } finally {
            loading = false;
        }
    }

    const modeNames = {
        text: "Текстовый поиск",
        image: "Поиск по фотографии",
        hybrid: "Гибридный поиск"
    };
</script>

<section class="rag-panel">
    <h2>Поиск объявлений</h2>

    <p class="hint">
        Задайте вопрос о товарах или загрузите фотографию.
        Можно использовать оба способа одновременно.
    </p>

    <form class="rag-form" onsubmit={submit}>
        <label for="rag-query">
            Ваш вопрос
        </label>

        <textarea
            id="rag-query"
            bind:value={query}
            maxlength="2000"
            rows="4"
            disabled={loading}
            placeholder="Например: какие зимние куртки стоят до 3000 рублей?"
        ></textarea>

        <label for="rag-image">
            Фотография для поиска
        </label>

        <input
            id="rag-image"
            type="file"
            accept="image/*"
            bind:this={imageInput}
            onchange={selectImage}
            disabled={loading}
        />

        {#if imagePreview}
            <div class="rag-preview">
                <img
                    src={imagePreview}
                    alt="Загруженное изображение"
                />

                <button
                    class="button danger"
                    type="button"
                    onclick={clearImage}
                    disabled={loading}
                >
                    Удалить фотографию
                </button>
            </div>
        {/if}

        <div class="row">
            <button
                class="button"
                type="submit"
                disabled={
                    loading ||
                    (!query.trim() && !imageFile)
                }
            >
                {loading ? "Выполняется поиск..." : "Найти"}
            </button>
        </div>
    </form>

    {#if error}
        <p class="error" role="alert">
            {error}
        </p>
    {/if}

    {#if loading}
        <div class="rag-loading" role="status">
            Поиск объявлений и формирование ответа...
        </div>
    {/if}
</section>

{#if result}
    <section class="rag-panel">
        <h2>Ответ</h2>

        <div class="rag-answer">
            {result.answer}
        </div>

        <div class="rag-meta">
            <span>
                {modeNames[result.mode] || result.mode}
            </span>

            {#if result.model}
                <span>Модель: {result.model}</span>
            {/if}

            <span>
                Время: {(result.elapsedMs / 1000).toFixed(2)} сек.
            </span>

            <span>
                Источников: {result.sources?.length || 0}
            </span>
        </div>

        <RagSources sources={result.sources || []}/>

        {#if result.mode === "image" || result.mode === "hybrid"}
            <RagVisualMatches
                items={result.visualMatches || []}
            />
        {/if}
    </section>
{/if}