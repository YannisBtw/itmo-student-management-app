import {
    fromEvent,
    merge,
    timer,
    exhaustMap,
    defer,
    catchError,
    EMPTY
} from "rxjs";

import {invalidate} from "$app/navigation";

import {
    studentEvents$
} from "$lib/realtime/events.js";

export function createStudentLiveUpdates(
    intervalMs = 2000
) {

    const timer$ = timer(
        intervalMs,
        intervalMs
    );

    const focus$ = fromEvent(
        window,
        "focus"
    );

    return merge(
        timer$,
        focus$,
        studentEvents$
    ).pipe(

        exhaustMap(() =>
            defer(() =>
                invalidate("app:students")
            ).pipe(

                catchError(error => {

                    console.error(
                        "LIVE STUDENTS UPDATE ERROR:",
                        error
                    );

                    return EMPTY;
                })
            )
        )
    );
}