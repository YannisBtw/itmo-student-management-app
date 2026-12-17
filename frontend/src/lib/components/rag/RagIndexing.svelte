<script>
    import {onMount} from "svelte";

    import {
        startIndexing,
        getIndexingJobs,
        getIndexingJob,
        retryIndexingJob
    } from "$lib/rag/api.js";

    import {
        connectRagProgress
    } from "$lib/rag/progress.js";

    let jobs = $state([]);
    let job = $state(null);

    let connection = $state("connecting");
    let loading = $state(false);
    let error = $state("");
    let force = $state(false);

    let active = $derived(
        ["queued", "running", "retrying"]
            .includes(job?.status)
    );

    let percent = $derived(
        job?.total > 0
            ? Math.min(
                100,
                Math.round(
                    job.processed / job.total * 100
                )
            )
            : 0
    );

    const statusNames = {
        queued: "В очереди",
        running: "Выполняется",
        retrying: "Повторная попытка",
        completed: "Завершено",
        failed: "Ошибка"
    };

    const connectionNames = {
        connecting: "Подключение",
        connected: "Подключено",
        disconnected: "Нет соединения"
    };

    async function refreshJobs() {
        try {
            const response = await getIndexingJobs();
            jobs = response.items || [];

            if (job?.jobId) {
                job = await getIndexingJob(job.jobId);
            } else if (jobs.length) {
                job = await getIndexingJob(jobs[0].jobId);
            }
        } catch (e) {
            error = e.message;
        }
    }

    async function selectJob(jobId) {
        try {
            error = "";
            job = await getIndexingJob(jobId);
        } catch (e) {
            error = e.message;
        }
    }

    function handleProgress(event) {
        if (job?.jobId === event.jobId) {
            job = {...job, ...event};
        }

        if (
            ["completed", "failed", "queued"]
                .includes(event.status)
        ) {
            refreshJobs();
        }
    }

    async function start() {
        if (loading || active) return;

        loading = true;
        error = "";

        try {
            const response = await startIndexing(force);

            job = await getIndexingJob(response.jobId);

            await refreshJobs();
        } catch (e) {
            error = e.message;
        } finally {
            loading = false;
        }
    }

    async function retry() {
        if (!job || loading) return;

        loading = true;
        error = "";

        try {
            await retryIndexingJob(job.jobId);
            await refreshJobs();
        } catch (e) {
            error = e.message;
        } finally {
            loading = false;
        }
    }

    onMount(() => {
        refreshJobs();

        const disconnect = connectRagProgress({
            onProgress: handleProgress,

            onStatus: status => {
                connection = status;
            },

            onConnected: refreshJobs
        });

        return disconnect;
    });
</script>

<section class="rag-panel">
    <h2>Управление индексацией</h2>

    <p class="rag-meta">
        WebSocket: {connectionNames[connection]}
    </p>

    <div class="row">
        <button
            class="button"
            type="button"
            onclick={start}
            disabled={loading || active}
        >
            Начать индексацию
        </button>

        <button
            class="button"
            type="button"
            onclick={refreshJobs}
        >
            Обновить
        </button>

        <label>
            <input
                type="checkbox"
                bind:checked={force}
                disabled={loading || active}
            />
            Пересчитать эмбеддинги
        </label>
    </div>

    {#if error}
        <p class="error" role="alert">{error}</p>
    {/if}

    {#if job}
        <div class="rag-job">
            <strong>
                {statusNames[job.status] || job.status}
            </strong>

            <progress
                value={percent}
                max="100"
                aria-label="Прогресс индексации"
            ></progress>

            <p>{percent}%</p>

            <dl>
                <dt>ID задачи</dt>
                <dd>{job.jobId}</dd>

                <dt>Этап</dt>
                <dd>{job.stage}</dd>

                <dt>Обработано</dt>
                <dd>{job.processed} / {job.total}</dd>

                <dt>Ошибки</dt>
                <dd>{job.errors}</dd>
            </dl>

            {#if job.errorMessage}
                <p class="error">
                    {job.errorMessage}
                </p>
            {/if}

            {#if job.status === "failed"}
                <button
                    class="button"
                    type="button"
                    onclick={retry}
                    disabled={loading}
                >
                    Повторить задачу
                </button>
            {/if}

            {#if job.report}
                <h2>Отчёт индексации</h2>

                <dl>
                    <dt>Сообщений</dt>
                    <dd>{job.report.sourceMessages}</dd>

                    <dt>После очистки</dt>
                    <dd>{job.report.messagesAfterCleaning}</dd>

                    <dt>Текстовых чанков</dt>
                    <dd>{job.report.textChunks}</dd>

                    <dt>Фотографий</dt>
                    <dd>{job.report.imageChunks}</dd>

                    <dt>Новых эмбеддингов</dt>
                    <dd>{job.report.embeddingsComputed}</dd>

                    <dt>Пропущено</dt>
                    <dd>{job.report.skippedAlreadyIndexed}</dd>

                    <dt>Модель</dt>
                    <dd>{job.report.model}</dd>

                    <dt>Размерность</dt>
                    <dd>{job.report.dim}</dd>

                    <dt>Устройство</dt>
                    <dd>{job.report.device}</dd>

                    <dt>Время</dt>
                    <dd>
                        {(job.report.durationMs / 1000).toFixed(2)} сек.
                    </dd>
                </dl>
            {/if}
        </div>
    {/if}

    {#if jobs.length}
        <h2>История задач</h2>

        <div class="rag-job-list">
            {#each jobs as item (item.jobId)}
                <button
                    class="button rag-job-button"
                    type="button"
                    onclick={() => selectJob(item.jobId)}
                >
                    <span>
                        {new Date(item.createdAt).toLocaleString("ru-RU")}
                    </span>

                    <span>
                        {statusNames[item.status] || item.status}
                    </span>

                    <span>
                        {item.processed} / {item.total}
                    </span>
                </button>
            {/each}
        </div>
    {/if}
</section>