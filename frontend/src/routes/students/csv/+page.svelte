<script>
    import {page} from "$app/state";

    import CsvImport from "$lib/components/csv/CsvImport.svelte";
    import CsvExport from "$lib/components/csv/CsvExport.svelte";
    import ImportReport from "$lib/components/csv/ImportReport.svelte";

    import "./csv.css";

    let report = $state(null);
    let error = $state("");

    let isAdmin = $derived(
        page.data.user?.role === "ADMIN"
    );
</script>

<svelte:head>
    <title>Импорт и экспорт CSV</title>
</svelte:head>

<div class="toolbar">
    <h1>Импорт и экспорт CSV</h1>

    <a class="button" href="/students">
        К списку студентов
    </a>
</div>

{#if error}
    <p class="error" role="alert">
        {error}
    </p>
{/if}

<div class="csv-page-grid">

    {#if isAdmin}
        <CsvImport
            onReport={(value) => report = value}
            onError={(value) => error = value}
        />
    {/if}

    <CsvExport/>

</div>

{#if isAdmin}
    <ImportReport {report}/>
{/if}