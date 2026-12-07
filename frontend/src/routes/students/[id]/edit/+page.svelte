<script>
    import StudentForm from
        "$lib/components/StudentForm.svelte";

    let {data, form} = $props();
</script>

<section class="card">

    <h1>Редактирование студента</h1>

    {#if form?.versionConflict}

        <p class="hint">
            Для продолжения необходимо загрузить
            актуальные данные студента.
        </p>

        <a
            href={`/students/${data.student.id}/edit`}
            class="button"
            data-sveltekit-reload
        >
            Загрузить актуальные данные
        </a>

    {/if}

    <StudentForm
        student={form?.values ?? data.student}
        error={form?.error}
        fieldErrors={form?.fieldErrors ?? {}}
        submitLabel="Сохранить"
        cancelHref={`/students/${data.student.id}`}
    />

</section>