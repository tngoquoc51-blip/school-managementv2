import api from '@/services/api';
import type { Aud, AlertRow, InboxRow, ListQuery, ListResponse, MiniStudent, Notice, NoticeDetail, Overview, Template } from './types';

export { errStatus, errText } from '../students/api';

/** Thư mục API của module: /api/v1/teacher/homeroom/notices/... */
const B = '/teacher/homeroom/notices';

const body = <T,>(p: Promise<any>): Promise<T> => p.then((r) => r.data as T);

export interface NoticeInput {
    title: string;
    body: string;
    category: string;
    priority: string;
    audience: string;
    student_ids: number[];
    require_ack: boolean;
    deadline: string | null;
    scheduled_at?: string | null;
    action?: 'draft' | 'send' | 'schedule';
}

export interface TemplateInput {
    name: string;
    title: string;
    body: string;
    category: string;
    priority: string;
    require_ack: boolean;
}

type Msg = { message: string };

export const nApi = {
    overview: () => body<Overview>(api.get(`${B}/overview`)),
    alerts: () => body<{ data: AlertRow[] }>(api.get(`${B}/alerts`)),
    audience: (aud: Aud, ids: number[] = []) =>
        body<{ data: MiniStudent[]; total: number }>(api.get(`${B}/audience`, { params: { audience: aud, student_ids: ids } })),

    list: (q: ListQuery) => {
        const params: Record<string, string | number> = { page: q.page, per_page: q.per_page };
        if (q.q) params.q = q.q;
        if (q.status) params.status = q.status;
        if (q.category) params.category = q.category;
        if (q.priority) params.priority = q.priority;
        return body<ListResponse>(api.get(`${B}`, { params }));
    },
    show: (id: number) => body<NoticeDetail>(api.get(`${B}/${id}`)),
    create: (d: NoticeInput) => body<Msg & { id: number; notice: Notice }>(api.post(`${B}`, d)),
    update: (id: number, d: Partial<NoticeInput> & { pinned?: boolean; archived?: boolean }) =>
        body<Msg & { notice: Notice }>(api.put(`${B}/${id}`, d)),
    send: (id: number) => body<Msg>(api.post(`${B}/${id}/send`)),
    cancel: (id: number) => body<Msg>(api.post(`${B}/${id}/cancel`)),
    remove: (id: number) => body<Msg>(api.delete(`${B}/${id}`)),
    duplicate: (id: number) => body<Msg & { id: number }>(api.post(`${B}/${id}/duplicate`)),
    remind: (id: number, target: 'unread' | 'unacked' | 'selected', studentIds: number[] = []) =>
        body<Msg & { reminded: number; skipped: number }>(api.post(`${B}/${id}/remind`, { target, student_ids: studentIds })),
    mark: (id: number, studentId: number, action: 'read' | 'ack' | 'unack', note?: string) =>
        body<Msg>(api.post(`${B}/${id}/recipients/${studentId}`, { action, note })),

    templates: () => body<{ data: Template[] }>(api.get(`${B}/templates`)),
    saveTemplate: (d: TemplateInput) => body<Msg & { template: Template }>(api.post(`${B}/templates`, d)),
    updateTemplate: (id: number, d: TemplateInput) => body<Msg & { template: Template }>(api.put(`${B}/templates/${id}`, d)),
    deleteTemplate: (id: number) => body<Msg>(api.delete(`${B}/templates/${id}`)),

    inbox: () => body<{ data: InboxRow[]; unread: number }>(api.get(`${B}/inbox`)),
    inboxRead: (id: number) => body<Msg>(api.post(`${B}/inbox/${id}/read`)),
    inboxReadAll: () => body<Msg>(api.post(`${B}/inbox/read-all`)),
};