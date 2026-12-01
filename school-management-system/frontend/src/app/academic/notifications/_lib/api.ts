import { call, download } from './http';
import type { Audience, HomeroomData, InboxCounts, InboxItem, Notice, NoticeMeta, Template } from './types';

type Q = Record<string, string | number | boolean | null | undefined>;

export const A = {
    /* --- Trung tâm thông báo --- */
    overview: () => call<any>('overview'),
    meta: () => call<NoticeMeta>('meta'),
    stats: (days = 30) => call<any>('stats', { query: { days } }),
    audience: (body: Record<string, unknown>) => call<Audience>('audience', { method: 'POST', body }),

    notices: (q: Q) => call<Notice[]>('notices', { query: q }),
    notice: (id: number) => call<any>(`notices/${id}`),
    save: (body: Record<string, unknown>, id?: number) => call<Notice>(id ? `notices/${id}` : 'notices', { method: id ? 'PUT' : 'POST', body }),
    act: (id: number, action: string, note?: string) => call<Notice>(`notices/${id}/action`, { method: 'POST', body: { action, note } }),
    remove: (id: number) => call<null>(`notices/${id}`, { method: 'DELETE' }),
    reads: (id: number, q: Q) => call<any[]>(`notices/${id}/reads`, { query: q }),
    unread: (id: number, q: Q) => call<{ code: string; name: string; class_name: string | null }[]>(`notices/${id}/unread`, { query: q }),
    exportReads: (id: number, code: string) => download(`notices/${id}/export`, `${code}-da-doc.csv`),

    templates: () => call<Template[]>('templates'),
    templateSave: (body: Record<string, unknown>, id?: number) => call<null>(id ? `templates/${id}` : 'templates', { method: id ? 'PUT' : 'POST', body }),
    templateDelete: (id: number) => call<null>(`templates/${id}`, { method: 'DELETE' }),
    templateUse: (id: number) => call<null>(`templates/${id}/use`, { method: 'POST' }),

    /* --- Hộp thư --- */
    inbox: (q: Q) => call<InboxItem[]>('inbox', { query: q }),
    inboxRead: (id: number) => call<null>(`inbox/${id}/read`, { method: 'POST' }),
    inboxUnread: (id: number) => call<null>(`inbox/${id}/unread`, { method: 'POST' }),
    inboxReadAll: () => call<{ marked: number }>('inbox/read-all', { method: 'POST' }),
    inboxStar: (id: number, starred: boolean) => call<null>(`inbox/${id}/star`, { method: 'POST', body: { starred } }),
    inboxArchive: (id: number, archived: boolean) => call<null>(`inbox/${id}/archive`, { method: 'POST', body: { archived } }),
    inboxDelete: (id: number) => call<null>(`inbox/${id}`, { method: 'DELETE' }),
    quickSend: (body: Record<string, unknown>) => call<{ id: number; recipients: number }>('inbox/send', { method: 'POST', body }),

    /* --- GVCN & lớp --- */
    homeroom: () => call<HomeroomData>('homeroom'),
    roster: (classId: number, noticeId?: number) => call<any>(`class/${classId}/roster`, { query: { notice_id: noticeId } }),
};
export type { InboxCounts };