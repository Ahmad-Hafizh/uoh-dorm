import { randomUUID } from 'node:crypto';
import type { Store, User, Role, Question, Answers, Announcement } from './models.ts';
export class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
}
export function fail(status: number, message: string): never { throw new ApiError(status, message); }
export const now = () => new Date().toISOString();
export const base = () => ({ id: randomUUID(), created_at: now() });
export const json = (value: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
export function roles(user: User, ...allowed: Role[]) { if (!allowed.includes(user.role))
    fail(403, 'Forbidden'); }
export function find<T extends {
    id: string;
}>(rows: T[], id: string | undefined, label = 'Record'): T { return rows.find(row => row.id === id) ?? fail(404, `${label} not found`); }
export function own<T extends {
    user_id: string;
}>(rows: T[], user: User) { return user.role === 'student' ? rows.filter(row => row.user_id === user.id) : rows; }
export function sorted<T extends {
    created_at: string;
}>(rows: T[]) { return [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at)); }
export function attachments(db: Store, ids: (string | null | undefined)[], owner: string) { for (const id of ids.filter(Boolean))
    if (!db.files.some(file => file.id === id && file.uploaded_by === owner && !file.is_deleted))
        fail(400, 'Invalid attachment'); }
export function assignProfileFiles(db: Store, ids: (string | null | undefined)[], actor: string, owner: string) { for (const id of ids.filter(Boolean)) {
    const file = find(db.files, id ?? undefined, 'File');
    if (file.is_deleted || ![actor, owner].includes(file.uploaded_by))
        fail(400, 'Invalid attachment');
} for (const id of ids.filter(Boolean))
    find(db.files, id ?? undefined).uploaded_by = owner; }
export function recount(db: Store) { for (const form of db.forms)
    form.response_count = db.responses.filter(row => row.form_id === form.id).length; }
export function days(date: string) { return Math.floor((Date.parse(date + 'T00:00:00Z') - Date.parse(now().slice(0, 10) + 'T00:00:00Z')) / 86400000); }
export function csv(value: unknown) { let text = Array.isArray(value) ? value.join(', ') : String(value ?? ''); if (/^\s*[=+@-]/.test(text))
    text = "'" + text; return '"' + text.replaceAll('"', '""') + '"'; }
export function isFormClosed(
    form: { closes_at?: string | null; is_active?: boolean; max_responses?: number | null; response_count?: number },
    responseCount?: number
): boolean {
    if (!form.is_active) return true;
    if (form.closes_at) {
        const deadline = new Date(form.closes_at).getTime();
        if (!Number.isNaN(deadline) && deadline < Date.now())
            return true;
    }
    const count = responseCount ?? form.response_count ?? 0;
    if (typeof form.max_responses === 'number' && form.max_responses > 0 && count >= form.max_responses) {
        return true;
    }
    return false;
}
export function enrichAnnouncement(item: Announcement, db: Store, user?: User): Announcement {
    const category = item.category || 'GENERAL';
    const attachment_file_ids = item.attachment_file_ids || [];
    const acknowledged_by = Array.isArray(item.acknowledged_by) ? item.acknowledged_by : [];
    const acknowledged_count = acknowledged_by.length;
    const has_acknowledged = Boolean(user && acknowledged_by.includes(user.id));
    let form_status = null;
    if (item.form_id) {
        const form = db.forms.find(f => f.id === item.form_id);
        if (form) {
            const formResponseCount = db.responses ? db.responses.filter(r => r.form_id === form.id).length : (form.response_count ?? 0);
            const closed = isFormClosed(form, formResponseCount);
            const hasResponded = user && db.responses ? db.responses.some(r => r.form_id === form.id && r.user_id === user.id) : false;
            form_status = {
                form_id: form.id,
                title: form.title,
                is_active: Boolean(form.is_active),
                is_closed: Boolean(closed),
                has_responded: Boolean(hasResponded),
                closes_at: form.closes_at || null,
                question_count: form.questions ? form.questions.length : 0,
            };
        }
    }
    return {
        ...item,
        category,
        attachment_file_ids,
        acknowledged_by,
        acknowledged_count,
        has_acknowledged,
        form_status,
    };
}
export function validateQuestions(questions: Question[]) { const ids = new Set<string>(); for (const question of questions) {
    if (ids.has(question.id))
        fail(422, 'Question IDs must be unique');
    ids.add(question.id);
    if (['single_choice', 'multi_choice', 'dropdown'].includes(question.type) && !question.options?.length)
        fail(422, 'Choice questions need options');
} }
export function validateAnswers(questions: Question[], answers: Answers) { for (const question of questions) {
    const answer = answers[question.id], empty = answer == null || answer === '' || Array.isArray(answer) && !answer.length;
    if (empty) {
        if (question.is_required || question.required)
            fail(422, `Required: ${question.label}`);
        continue;
    }
    if (question.type === 'multi_choice') {
        if (!Array.isArray(answer) || answer.some(value => !question.options?.includes(value)))
            fail(422, 'Invalid choice');
    }
    else {
        if (Array.isArray(answer))
            fail(422, 'Invalid answer');
        if (['single_choice', 'dropdown'].includes(question.type) && !question.options?.includes(String(answer)))
            fail(422, 'Invalid choice');
        if (question.type === 'number' && !Number.isFinite(Number(answer)))
            fail(422, 'Invalid number');
        if (question.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(String(answer)))
            fail(422, 'Invalid date');
    }
} }
