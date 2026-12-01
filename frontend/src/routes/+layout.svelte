<script>
    import "../app.css";
    import "./layout.css";

    import Header from "$lib/components/Header.svelte";
    import Notifications from "$lib/components/Notifications.svelte";

    import {navigating} from "$app/state";

    import {
        startRealtimeConnection
    } from "$lib/realtime/webrtc.js";

    let {data, children} = $props();

    let loading = $derived(
        navigating.to !== null
    );

    let adminUsername = $derived(
        data.user?.role === "ADMIN"
            ? data.user.username
            : null
    );

    $effect(() => {

        if (!adminUsername) return;

        return startRealtimeConnection();
    });
</script>

{#if loading}
    <div
        class="loading-bar"
        role="progressbar"
        aria-label="Загрузка страницы"
    ></div>
{/if}

<Header user={data.user}/>

{#if adminUsername}
    <Notifications/>
{/if}

<main class="page">
    {@render children()}
</main>