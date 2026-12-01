import { call, downloadFile } from './http';
import { Agenda, Attachment, BghMeta, BghOverview, Draft, ListMeta, Meta, NoteDetail, NoteRow, Overview, Template, Visibility } from './types';

type Q = Record<string, string | number | boolean | null | undefined>;
const post = <T,>(path: string, body?: unknown) => call<T>(path, { method: 'POST', body: body ?? {} });

export interface SaveResult { version: number; completeness: number; status: string; updated_at: string }
export interface PageOf<T> { rows: T[]; meta: ListMeta }

const page = async <T,>(path: string, query: Q): Promise<PageOf<T>> => {
    const r = await call<T[]>(path, { query });
    return { rows: r.data ?? [], meta: (r.meta as ListMeta) ?? { total: 0, page: 1, per_page: 12, last_page: 1 } };
};

export const api = {
    meta: () => call<Meta>('meta').then((r) => r.data),
    overview: () => call<Overview>('overview').then((r) => r.data),
    list: (q: Q) => page<NoteRow>('', q),
    library: (q: Q) => page<NoteRow>('library', q),
    templates: () => call<Template[]>('templates').then((r) => r.data),
    review: (filter: 'submitted' | 'decided') => call<NoteRow[]>('review', { query: { filter } }).then((r) => ({ rows: r.data ?? [], counts: (r.meta?.counts ?? { submitted: 0, decided: 0 }) as { submitted: number; decided: number } })),
    detail: (id: number) => call<NoteDetail>(String(id)).then((r) => r.data),
    create: (body: Record<string, unknown>) => post<NoteDetail>('', body),
    save: (id: number, body: Record<string, unknown>, autosave: boolean, changeNote?: string) =>
        call<SaveResult>(String(id), { method: 'PUT', body: { ...body, autosave, change_note: changeNote || undefined } }),
    remove: (id: number) => call(String(id), { method: 'DELETE' }),
    restore: (id: number) => post(`${id}/restore`),
    forceDelete: (id: number) => call(`${id}/force`, { method: 'DELETE' }),
    submit: (id: number) => post<NoteDetail>(`${id}/submit`),
    reopen: (id: number, note?: string) => post<NoteDetail>(`${id}/reopen`, { note }),
    clone: (id: number, week_no?: number) => post<NoteDetail>(`${id}/clone`, { week_no }),
    star: (id: number) => post<{ is_starred: boolean }>(`${id}/star`),
    taught: (id: number, taught: boolean, date?: string, reflection?: string) => post<NoteDetail>(`${id}/taught`, { taught, date, reflection }),
    visibility: (id: number, visibility: Visibility) => post<NoteDetail>(`${id}/visibility`, { visibility }),
    comment: (id: number, text: string) => post<NoteDetail>(`${id}/comment`, { text }),
    decide: (id: number, decision: 'approve' | 'return', note?: string) => post<NoteDetail>(`review/${id}/decide`, { decision, note }),
    version: (id: number, no: number) => call<{ version_no: number; snapshot: Record<string, any> }>(`${id}/versions/${no}`).then((r) => r.data),
    restoreVersion: (id: number, no: number) => post<NoteDetail>(`${id}/versions/${no}/restore`),
    saveTemplate: (id: number, name: string, description?: string) => post<{ id: number }>(`${id}/template`, { name, description }),
    deleteTemplate: (id: number) => call(`templates/${id}`, { method: 'DELETE' }),
    attachLink: (id: number, url: string, title?: string) => post<Attachment>(`${id}/attachments`, { url, title }),
    attachFile: (id: number, file: File, title?: string) => {
        const f = new FormData();
        f.append('file', file);
        if (title) f.append('title', title);
        return call<Attachment>(`${id}/attachments`, { method: 'POST', form: f, timeout: 180000 });
    },
    detach: (attId: number) => call(`attachments/${attId}`, { method: 'DELETE' }),
    download: (attId: number, name: string) => downloadFile(`attachments/${attId}/download`, name, 'teacher'),
    agenda: (q: Q) => call<Agenda>('agenda', { query: q }).then((r) => r.data),
    linkSlot: (id: number, class_id: number, date: string, period: number) => post<NoteDetail>(`${id}/slot`, { class_id, date, period }),
    unlinkSlot: (id: number, class_id: number) => call(`${id}/slot`, { method: 'DELETE', body: { class_id } }),
};

/** API dành cho Ban giám hiệu (/api/gv/ln). */
export const bghApi = {
    meta: () => call<BghMeta>('meta', { scope: 'bgh' }).then((r) => r.data),
    overview: () => call<BghOverview>('overview', { scope: 'bgh' }).then((r) => r.data),
    list: (q: Q) => call<NoteRow[]>('', { scope: 'bgh', query: q }).then((r) => ({ rows: r.data ?? [], meta: (r.meta as ListMeta) ?? { total: 0, page: 1, per_page: 15, last_page: 1 } })),
    detail: (id: number) => call<NoteDetail>(String(id), { scope: 'bgh' }).then((r) => r.data),
    decide: (id: number, decision: 'approve' | 'return', note?: string) => call<NoteDetail>(`${id}/decide`, { scope: 'bgh', method: 'POST', body: { decision, note } }),
    comment: (id: number, text: string) => call<NoteDetail>(`${id}/comment`, { scope: 'bgh', method: 'POST', body: { text } }),
    download: (attId: number, name: string) => downloadFile(`attachments/${attId}/download`, name, 'bgh'),
};

export const payload = (d: Draft): Record<string, unknown> => ({
    title: d.title.trim(), unit_name: d.unit_name, subject_id: d.subject_id, grade: d.grade, semester: d.semester, week_no: d.week_no,
    lesson_no: d.lesson_no.trim() === '' ? null : Number(d.lesson_no), periods: d.periods, planned_date: d.planned_date || null,
    obj_knowledge: d.obj_knowledge, obj_competence: d.obj_competence, obj_quality: d.obj_quality,
    equipment: d.equipment, assessment: d.assessment, homework: d.homework, reflection: d.reflection, tags: d.tags,
    activities: d.activities.map(({ uid: _u, ...a }) => a),
    classes: d.classes.map((c) => ({ class_id: c.class_id, taught_on: c.taught_on || null, period: c.period || null, remark: c.remark || null })),
});