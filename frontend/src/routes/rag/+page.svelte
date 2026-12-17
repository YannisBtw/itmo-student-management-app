<script>
    import "./rag.css";

    import RagSearch
        from "$lib/components/rag/RagSearch.svelte";

    import RagIndexing
        from "$lib/components/rag/RagIndexing.svelte";

    let {data} = $props();
</script>

<svelte:head>
    <title>Барахолка — поиск объявлений</title>
</svelte:head>

<div class="toolbar">
    <h1>Вязьма Барахолка</h1>
</div>

<p class="hint">
    Интеллектуальный поиск по истории объявлений Telegram
    с использованием текста и изображений.
</p>

<div class="rag-page">
    <RagSearch/>

    {#if data.user?.role === "ADMIN"}
        <RagIndexing/>
    {/if}
</div>