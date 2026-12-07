<script>
    import {onMount} from "svelte";
    import {studentEvents$} from "$lib/realtime/events.js";

    import "./notifications.css";

const TITLES = {
    STUDENT_CREATED: "Студент добавлен",
    STUDENT_UPDATED: "Студент изменён",
    STUDENT_DELETED: "Студент удалён",
    STUDENT_RESTORED: "Студент восстановлен"
};

    let notifications = $state([]);

    const timers = new Map();

    function removeNotification(id) {

        clearTimeout(timers.get(id));
        timers.delete(id);

        notifications = notifications.filter(
            notification => notification.eventId !== id
        );
    }

    function addNotification(event) {

        if (notifications.length >= 5) {
            removeNotification(
                notifications[0].eventId
            );
        }

        notifications = [
            ...notifications,
            event
        ];

        timers.set(
            event.eventId,
            setTimeout(() => {
                removeNotification(event.eventId);
            }, 5000)
        );
    }

    onMount(() => {

        const subscription =
            studentEvents$.subscribe(addNotification);

        return () => {

            subscription.unsubscribe();

            for (const timer of timers.values()) {
                clearTimeout(timer);
            }

            timers.clear();
        };
    });
</script>

<section
    class="notifications-container"
    aria-label="Уведомления"
    aria-live="polite"
>
    {#each notifications as notification (notification.eventId)}

        <article class="notification {notification.type}">

            <div class="notification-header">

                <strong>
                    {TITLES[notification.type]}
                </strong>

                <button
                    class="notification-close"
                    type="button"
                    aria-label="Закрыть уведомление"
                    onclick={() =>
                        removeNotification(notification.eventId)}
                >
                    ×
                </button>

            </div>

            <div class="notification-name">
                {notification.student?.fullName ?? "Студент"}
            </div>

            <div class="notification-details">
                ИСУ: {notification.student?.isuId ?? "—"}
            </div>

            <div class="notification-details">
                Автор: {notification.actor}
            </div>

        </article>

    {/each}
</section>