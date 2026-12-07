<script>
    import {invalidate} from "$app/navigation";
    import {enhance} from "$app/forms";

    import "./audit.css";

    let {data, form} = $props();

    let refreshing = $state(false);

    const TITLES = {
        STUDENT_CREATED: "Создание",
        STUDENT_UPDATED: "Редактирование",
        STUDENT_DELETED: "Удаление",
        STUDENT_RESTORED: "Восстановление",
        STUDENT_BASELINED: "Начальная версия"
    };

    let totalPages = $derived(
        Math.max(1, Math.ceil(data.total / data.size))
    );

    function pageUrl(pageNumber) {

        const params = new URLSearchParams();

        params.set("page", String(pageNumber));

        if (data.filters.type) {
            params.set("type", data.filters.type);
        }

        if (data.filters.actor) {
            params.set("actor", data.filters.actor);
        }

        return `/audit?${params}`;
    }

    function formatDate(value) {
        return new Date(value).toLocaleString(
            "ru-RU",
            {timeZone: "UTC"}
        ) + " UTC";
    }

    async function refresh() {
        refreshing = true;

        try {
            await invalidate("app:audit");
        } finally {
            refreshing = false;
        }
    }
</script>

<svelte:head>
    <title>Журнал действий</title>
</svelte:head>

<div class="toolbar">
    <h1>Журнал действий</h1>

    <button
        class="button"
        type="button"
        disabled={refreshing}
        onclick={refresh}
    >
        {refreshing ? "Загрузка..." : "Обновить"}
    </button>
</div>

{#if form?.error}
    <p class="error" role="alert">
        {form.error}
    </p>
{/if}

<form
    class="filters audit-filters"
    method="GET"
    action="/audit"
>
    <select name="type" value={data.filters.type}>
        <option value="">Все действия</option>
        <option value="STUDENT_CREATED">Создание</option>
        <option value="STUDENT_UPDATED">Редактирование</option>
        <option value="STUDENT_DELETED">Удаление</option>
        <option value="STUDENT_RESTORED">Восстановление</option>
        <option value="STUDENT_BASELINED">Начальная версия</option>
    </select>

    <input
        name="actor"
        placeholder="Имя пользователя"
        value={data.filters.actor}
    />

    <button class="button" type="submit">
        Найти
    </button>

    <a class="button" href="/audit">
        Сбросить
    </a>
</form>

<p class="hint">
    Всего событий: {data.total}
</p>

{#if data.events.length === 0}

    <p class="hint">
        Записей в журнале нет.
    </p>

{:else}

    <div class="audit-table-wrap">

        <table class="audit-table">
            <thead>
                <tr>
                    <th>Дата и время</th>
                    <th>Действие</th>
                    <th>Студент</th>
                    <th>ИСУ</th>
                    <th>Автор</th>
                    <th>Действия</th>
                </tr>
            </thead>

            <tbody>
                {#each data.events as event (event.eventId)}
                    <tr>
                        <td>{formatDate(event.occurredAt)}</td>

                        <td>
                            <span class="audit-type {event.type}">
                                {TITLES[event.type] ?? event.type}
                            </span>
                        </td>

                        <td>
                            {event.student?.fullName ?? "—"}
                        </td>

                        <td>
                            {event.student?.isuId ?? "—"}
                        </td>

                        <td>
                            {event.actor}
                        </td>

                        <td>
                            {#if event.type === "STUDENT_DELETED"}

                                <form
                                    method="POST"
                                    action="?/restore"
                                    use:enhance={({cancel}) => {
                                        if (!confirm(
                                            "Восстановить студента?"
                                        )) {
                                            cancel();
                                        }
                                    }}
                                >
                                    <input
                                        type="hidden"
                                        name="studentId"
                                        value={event.student.id}
                                    />

                                    <button
                                        class="button"
                                        type="submit"
                                    >
                                        Восстановить
                                    </button>
                                </form>

                            {:else}
                                —
                            {/if}
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>

    </div>

{/if}

<div class="audit-pagination">

    {#if data.page > 0}
        <a
            class="button"
            href={pageUrl(data.page - 1)}
        >
            Назад
        </a>
    {/if}

    <span>
        Страница {data.page + 1} из {totalPages}
    </span>

    {#if data.page + 1 < totalPages}
        <a
            class="button"
            href={pageUrl(data.page + 1)}
        >
            Далее
        </a>
    {/if}

</div>