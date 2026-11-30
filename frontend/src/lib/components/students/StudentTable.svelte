    <script>
        import StudentRow from "./StudentRow.svelte";
        import "./StudentTable.css";

        let {students = []} = $props();
    </script>


{#if students.length === 0}
    <p>Студенты не найдены.</p>
{:else}
    <div class="table-wrapper">
        <table>
            <thead>
            <tr>
                <th>ФИО</th>
                <th>ИСУ</th>
                <th>Группа</th>
                <th>Общежитие</th>
                <th>Комната</th>
                <th>Дата заселения</th>
                <th>Иностранец</th>
                <th>Действия</th>
            </tr>
            </thead>

            <tbody>
              {#each students as student (student.id)}
                    <StudentRow { student } />
                {/each}
            </tbody>
        </table>
    </div>
{/if}