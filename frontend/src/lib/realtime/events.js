import {Subject} from "rxjs";

const studentEvents = new Subject();

export const studentEvents$ = studentEvents.asObservable();

export function publishStudentEvent(event) {
    studentEvents.next(event);
}