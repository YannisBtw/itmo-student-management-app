import {createAuditRepository} from "./repository.js";
import {pool} from "../db.js";

export const auditRepository =
    createAuditRepository(pool);

export function listAuditEvents(filters) {
    return auditRepository.list(filters);
}