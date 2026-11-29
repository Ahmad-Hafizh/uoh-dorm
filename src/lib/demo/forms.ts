import { randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import type { Store, User, FormRecord, FormResponse, Question } from './models.ts';
import { formCreate, formUpdate, responseCreate } from './models.ts';
import { roles, find, fail, base, sorted, recount, now, isFormClosed, validateQuestions, validateAnswers } from './helpers.ts';

function normalizeQuestions(questions: Question[]): Question[] {
    return questions.map((q, idx) => ({
        ...q,
        order_index: q.order_index ?? q.order ?? idx,
        order: q.order_index ?? q.order ?? idx,
    }));
}

function sortQuestions(questions: Question[]): Question[] {
    return [...(questions || [])]
        .map((q, idx) => ({ q, idx }))
        .sort((a, b) => (a.q.order_index ?? a.q.order ?? a.idx) - (b.q.order_index ?? b.q.order ?? b.idx))
        .map(({ q }) => q);
}

function buildStudentLookup(db: Store) {
    const byUserId = new Map(db.students.map(s => [s.user_id, s]));
    return byUserId;
}

async function exportToExcel(db: Store, form: FormRecord, rows: FormResponse[]): Promise<Response> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'UoH Dormitory Management';
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet('Responses', {
        views: [{ rightToLeft: false }],
    });

    const orderedQuestions = sortQuestions(form.questions);
    const studentByUserId = buildStudentLookup(db);

    const baseHeaders = [
        { header: 'Respondent', key: 'user_name', width: 25 },
        { header: 'University ID', key: 'university_id', width: 16 },
        { header: 'Room Number', key: 'room_number', width: 14 },
        { header: 'Phone', key: 'phone', width: 16 },
        { header: 'Submitted At', key: 'submitted_at', width: 22 },
        { header: 'Updated At', key: 'updated_at', width: 22 },
    ];

    const questionHeaders = orderedQuestions.map(q => ({
        header: q.label,
        key: `q_${q.id}`,
        width: Math.max(20, Math.min(q.label.length + 8, 50)),
    }));

    worksheet.columns = [...baseHeaders, ...questionHeaders];

    // Style Header Row
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF1E293B' }, // Slate-800
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 28;

    for (const row of rows) {
        const stu = studentByUserId.get(row.user_id);
        const rowData: Record<string, unknown> = {
            user_name: row.user_name,
            university_id: stu?.universityId ? String(stu.universityId) : '',
            room_number: stu?.room_number || '',
            phone: stu?.phone || '',
            submitted_at: row.submitted_at ? new Date(row.submitted_at).toLocaleString() : '',
            updated_at: row.updated_at ? new Date(row.updated_at).toLocaleString() : '',
        };
        for (const q of orderedQuestions) {
            const val = row.answers[q.id];
            rowData[`q_${q.id}`] = Array.isArray(val) ? val.join(', ') : (val ?? '');
        }
        const addedRow = worksheet.addRow(rowData);
        addedRow.alignment = { vertical: 'middle' };
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const safeTitle = form.title.replace(/[/\\?%*:|"<>]/g, '_') || 'responses';
    const encodedFilename = encodeURIComponent(safeTitle);

    return new Response(buffer, {
        headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': `attachment; filename="${encodedFilename}.xlsx"; filename*=UTF-8''${encodedFilename}.xlsx`,
            'Cache-Control': 'no-store',
        },
    });
}

export async function forms(db: Store, user: User, id: string | undefined, action: string | undefined, extra: string | undefined, method: string, input: unknown): Promise<unknown> {
    if (!id && method === 'GET')
        return sorted(db.forms.filter(form => user.role !== 'student' || form.is_active)).map(form => {
            const responseCount = db.responses.filter(row => row.form_id === form.id).length;
            return {
                ...form,
                questions: sortQuestions(form.questions),
                is_closed: isFormClosed(form, responseCount),
                response_count: responseCount,
                my_submitted: db.responses.some(row => row.form_id === form.id && row.user_id === user.id),
            };
        });
    if (!id && method === 'POST') {
        roles(user, 'admin', 'staff');
        const data = formCreate.parse(input);
        validateQuestions(data.questions);
        const normalizedQuestions = normalizeQuestions(data.questions);
        const form: FormRecord = {
            ...base(),
            ...data,
            questions: normalizedQuestions,
            max_responses: data.max_responses ?? null,
            auto_announce: data.auto_announce ?? true,
            announcement_category: data.announcement_category ?? 'GENERAL',
            created_by: user.id,
            author_name: user.name,
            response_count: 0,
        };
        db.forms.push(form);
        if (form.is_active && form.auto_announce !== false) {
            db.announcements.push({
                ...base(),
                title_en: `New form: ${form.title}`,
                title_ar: `نموذج جديد: ${form.title}`,
                body_en: form.description?.trim() || 'Please complete the new form.',
                body_ar: form.description?.trim() || 'يرجى تعبئة النموذج الجديد.',
                category: form.announcement_category || 'GENERAL',
                attachment_file_ids: [],
                pinned: false,
                author_name: user.name,
                form_id: form.id,
            });
        }
        return { ...form, is_closed: isFormClosed(form, 0) };
    }
    const form = find(db.forms, id, 'Form');
    if (!action) {
        if (method === 'GET') {
            if (user.role === 'student' && !form.is_active)
                fail(404, 'Form not found');
            const responseCount = db.responses.filter(row => row.form_id === form.id).length;
            return {
                ...form,
                questions: sortQuestions(form.questions),
                is_closed: isFormClosed(form, responseCount),
                response_count: responseCount,
            };
        }
        if (method === 'PATCH') {
            roles(user, 'admin', 'staff');
            const data = formUpdate.parse(input);
            if (!Object.keys(data).length)
                fail(400, 'No fields to update');
            if (data.questions) {
                validateQuestions(data.questions);
                data.questions = data.questions.map((q, idx) => ({
                    ...q,
                    order_index: idx,
                    order: idx,
                }));
            }
            Object.assign(form, data);
            const responseCount = db.responses.filter(row => row.form_id === form.id).length;
            return {
                ...form,
                questions: sortQuestions(form.questions),
                is_closed: isFormClosed(form, responseCount),
                response_count: responseCount,
            };
        }
        if (method === 'DELETE') {
            roles(user, 'admin');
            db.forms = db.forms.filter(row => row.id !== id);
            db.responses = db.responses.filter(row => row.form_id !== id);
            db.announcements = db.announcements.filter(row => row.form_id !== id);
            return { ok: true };
        }
    }
    if (action === 'clone' && method === 'POST') {
        roles(user, 'admin', 'staff');
        const cloned: FormRecord = {
            ...form,
            id: `form-${Date.now()}`,
            title: `${form.title} (Copy)`,
            is_active: false,
            closes_at: null,
            auto_announce: false,
            announcement_category: form.announcement_category || 'GENERAL',
            created_by: user.id,
            author_name: user.name,
            response_count: 0,
            created_at: now(),
            questions: sortQuestions(form.questions).map((q, idx) => ({
                ...q,
                id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                order_index: idx,
                order: idx,
            })),
        };
        db.forms.push(cloned);
        return cloned;
    }
    if ((action === 'export' || (action === 'responses' && extra === 'export')) && method === 'GET') {
        roles(user, 'admin', 'staff');
        const rows = db.responses.filter(row => row.form_id === id).sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
        return await exportToExcel(db, form, rows);
    }
    if (action === 'my-response' && method === 'GET') {
        roles(user, 'student');
        return db.responses.find(row => row.form_id === id && row.user_id === user.id) ?? fail(404, 'No response yet');
    }
    if (action === 'responses') {
        if (method === 'DELETE' && extra) {
            roles(user, 'admin', 'staff');
            const idx = db.responses.findIndex(row => row.form_id === id && row.id === extra);
            if (idx === -1)
                fail(404, 'Response not found');
            db.responses.splice(idx, 1);
            recount(db);
            return { ok: true, id: extra };
        }
        if (method === 'GET') {
            roles(user, 'admin', 'staff');
            if (extra)
                fail(404, 'Not found');
            const rows = db.responses
                .filter(row => row.form_id === id)
                .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
            const studentByUserId = buildStudentLookup(db);
            const respondedUserIds = new Set(rows.map(r => r.user_id));

            const enrichedResponses = rows.map(row => {
                const stu = studentByUserId.get(row.user_id);
                return {
                    ...row,
                    university_id: stu?.universityId ? String(stu.universityId) : null,
                    room_number: stu?.room_number || null,
                    phone: stu?.phone || null,
                    name_ar: stu?.arabicName || row.user_name,
                    name_en: stu?.englishName || stu?.full_name || row.user_name,
                };
            });

            const nonResponders = db.students
                .filter(s => (s.academicStatus || 'ACTIVE') === 'ACTIVE' && !respondedUserIds.has(s.user_id))
                .map(s => ({
                    id: s.id,
                    user_id: s.user_id,
                    name_ar: s.arabicName || s.full_name || '',
                    name_en: s.englishName || s.full_name || '',
                    university_id: s.universityId ? String(s.universityId) : '',
                    room_number: s.room_number || '',
                    phone: s.phone || '',
                }));

            return {
                responses: enrichedResponses,
                non_responders: nonResponders,
            };
        }
        if (method === 'POST' && !extra) {
            roles(user, 'student');
            const currentCount = db.responses.filter(row => row.form_id === form.id).length;
            const existing = db.responses.find(row => row.form_id === id && row.user_id === user.id);

            if (!form.is_active)
                fail(400, 'This form is closed');
            if (form.closes_at) {
                const deadline = new Date(form.closes_at).getTime();
                if (!Number.isNaN(deadline) && deadline < Date.now())
                    fail(400, 'This form is closed');
            }
            if (!existing && typeof form.max_responses === 'number' && form.max_responses > 0 && currentCount >= form.max_responses) {
                fail(400, 'This form has reached its maximum response quota');
            }

            const { answers } = responseCreate.parse(input);
            validateAnswers(form.questions, answers);
            const response: FormResponse = existing ?? { id: randomUUID(), form_id: form.id, user_id: user.id, user_name: user.name, submitted_at: now(), updated_at: null, answers };
            response.answers = answers;
            if (existing)
                response.updated_at = now();
            else
                db.responses.push(response);
            recount(db);
            return response;
        }
    }
    fail(405, 'Method not allowed');
}
