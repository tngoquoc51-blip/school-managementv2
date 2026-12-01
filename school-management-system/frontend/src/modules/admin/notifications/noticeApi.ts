import type { AxiosResponse } from 'axios';
import api from '@/services/api';
import type { Envelope, Paged } from '@/modules/admin/categories/types';
import type {
    Audience, AudiencePreview, ClassTracking, HomeroomCard, Integrity, LearningSummary, Lookups, Notice, NoticeDetail, Overview,
    Recipient, StudentLearning, SyncResult, Template, TrackRow,
} from './types';

const unwrap = <T,>(r: AxiosResponse<Envelope<T>>): T => r.data.data;
const clean = (p: Record<string, unknown>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== '' && v !== null));
const B = '/notice-center';

async function download(url: string, params: Record<string, unknown>, fallback: string) {
    const res = await api.get(url, { params: clean(params), responseType: 'blob' });
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(String(res.headers['content-disposition'] ?? ''));
    const href = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = m ? decodeURIComponent(m[1]) : fallback;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
}

export interface NoticeInput {
    title: string; body: string; category: string; priority: string; audience: Audience;
    expires_at?: string | null; scheduled_at?: string | null; is_pinned: boolean; require_ack: boolean;
    template_id?: number | null; school_year_id?: number; mode: 'draft' | 'send' | 'schedule';
}
export interface TemplateInput { name: string; category: string; priority: string; title_tpl: string; body_tpl: string; is_active: boolean }

export const noticeApi = {
    overview: async () => unwrap<Overview>(await api.get(`${B}/overview`)),
    lookups: async (year_id?: number) => unwrap<Lookups>(await api.get(`${B}/lookups`, { params: clean({ year_id }) })),
    preview: async (audience: Audience, school_year_id?: number) => unwrap<AudiencePreview>(await api.post(`${B}/audience/preview`, { audience, school_year_id })),

    notices: async (params: Record<string, unknown>) => unwrap<Paged<Notice>>(await api.get(`${B}/notices`, { params: clean(params) })),
    notice: async (id: number) => unwrap<NoticeDetail>(await api.get(`${B}/notices/${id}`)),
    create: async (b: NoticeInput) => unwrap<NoticeDetail>(await api.post(`${B}/notices`, b)),
    update: async (id: number, b: NoticeInput) => unwrap<NoticeDetail>(await api.put(`${B}/notices/${id}`, b)),
    remove: async (id: number) => unwrap<null>(await api.delete(`${B}/notices/${id}`)),
    send: async (id: number) => unwrap<NoticeDetail>(await api.post(`${B}/notices/${id}/send`)),
    unschedule: async (id: number) => unwrap<NoticeDetail>(await api.post(`${B}/notices/${id}/unschedule`)),
    recall: async (id: number) => unwrap<NoticeDetail>(await api.post(`${B}/notices/${id}/recall`)),
    duplicate: async (id: number) => unwrap<NoticeDetail>(await api.post(`${B}/notices/${id}/duplicate`)),
    pin: async (id: number) => unwrap<NoticeDetail>(await api.post(`${B}/notices/${id}/pin`)),
    remind: async (id: number) => unwrap<NoticeDetail>(await api.post(`${B}/notices/${id}/remind`)),
    recipients: async (id: number, params: Record<string, unknown>) => unwrap<Paged<Recipient>>(await api.get(`${B}/notices/${id}/recipients`, { params: clean(params) })),
    receipts: async (id: number, action: 'read' | 'ack', recipient_ids?: number[]) =>
        unwrap<{ updated: number; notice: NoticeDetail }>(await api.post(`${B}/notices/${id}/receipts`, { action, recipient_ids })),
    exportRecipients: (id: number, params: Record<string, unknown>) => download(`${B}/notices/${id}/recipients/export`, params, 'nguoi_nhan.csv'),

    templates: async () => unwrap<Template[]>(await api.get(`${B}/templates`)),
    createTemplate: async (b: TemplateInput) => unwrap<Template>(await api.post(`${B}/templates`, b)),
    updateTemplate: async (id: number, b: TemplateInput) => unwrap<Template>(await api.put(`${B}/templates/${id}`, b)),
    deleteTemplate: async (id: number) => unwrap<null>(await api.delete(`${B}/templates/${id}`)),

    learningSummary: async (year_id: number, semester: number) => unwrap<LearningSummary>(await api.get(`${B}/learning/summary`, { params: { year_id, semester } })),
    homerooms: async (year_id: number, semester: number) => unwrap<HomeroomCard[]>(await api.get(`${B}/learning/homerooms`, { params: { year_id, semester } })),
    learningStudents: async (params: Record<string, unknown>) => unwrap<Paged<TrackRow>>(await api.get(`${B}/learning/students`, { params: clean(params) })),
    learningClass: async (classId: number, semester: number) => unwrap<ClassTracking>(await api.get(`${B}/learning/classes/${classId}`, { params: { semester } })),
    learningStudent: async (studentId: number, year_id: number, semester: number) => unwrap<StudentLearning>(await api.get(`${B}/learning/students/${studentId}`, { params: { year_id, semester } })),
    syncLearning: async (year_id: number) => unwrap<SyncResult>(await api.post(`${B}/learning/sync`, null, { params: { year_id } })),
    integrity: async (year_id: number) => unwrap<Integrity>(await api.get(`${B}/learning/integrity`, { params: { year_id } })),
    follow: async (trackingId: number, status: string, note: string | null) => unwrap<{ follow_status: string }>(await api.put(`${B}/learning/tracking/${trackingId}/follow`, { status, note })),
    sendAlerts: async (year_id: number, semester: number, student_ids: number[], include_homeroom: boolean) =>
        unwrap<{ created: number; notice_ids: number[] }>(await api.post(`${B}/learning/alerts`, { student_ids, include_homeroom }, { params: { year_id, semester } })),
    sendDigest: async (year_id: number, semester: number, class_ids: number[]) =>
        unwrap<{ created: number }>(await api.post(`${B}/learning/digest`, { class_ids }, { params: { year_id, semester } })),
    exportLearning: (params: Record<string, unknown>) => download(`${B}/learning/export`, params, 'hoc_luc.csv'),
};