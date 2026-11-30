    <script>
        import "./Pagination.css";

        let {
            page,
            pageSize,
            hasNext,
            onprev,
            onnext,
            onpagesizechange
        } = $props();
    </script>


<div class="pagination">
    <button
            type="button"
        onclick={ onprev }
            disabled={ page === 0 }
    >
        ← Назад
    </button>

    <span>
        Страница { page + 1 }
    </span>

    <button
            type="button"
        onclick={ onnext }
            disabled={ !hasNext }
    >
        Вперёд →
    </button>

    <label>
        На странице:

        <select
                value={ pageSize }
            onchange={ (event) =>
                onpagesizechange(
                    Number(event.currentTarget.value)
                ) }
        >
            <option value="5">5</option>
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="50">50</option>
        </select>
    </label>
</div>