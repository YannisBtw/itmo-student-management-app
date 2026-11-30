    <script>
        import "../app.css";
        import "./layout.css";

        import Header from "$lib/components/Header.svelte";

        import {navigating} from "$app/state";


        let {data, children} = $props();

        let loading = $derived(navigating.to !== null);
    </script>


{#if loading}
    <div
            class="loading-bar"
            role="progressbar"
            aria-label="Загрузка страницы"
    ></div>
{/if}


<Header user={ data.user } />


<main class="page">
      {@render children()}
    </main>