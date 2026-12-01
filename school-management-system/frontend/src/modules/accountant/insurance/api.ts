import api from '@/services/api';
import type {
    Campaign, ClassRow, Eligible, Enrollment, EnrollmentDetail, Group, ImportResult, LogRow, Meta, Paged, PaymentRow, Settings,
    Stats, StudentHit, Submission,
} from './types';

const B = '/insurance';
const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false));
const get = async <T,>(url: string, params?: Record<string, unknown>): Promise<T> => (await api.get(B + url, { params: params ? clean(params) : undefined })).data.data;
const send = async <T,>(method: 'post' | 'put' | 'patch' | 'delete', url: string, body?: object): Promise<T> =>
    (await api.request({ method, url: B + url, data: body })).data.data;

/** Lấy thông báo lỗi dễ đọc từ phản hồi của Laravel */
export function errMsg(e: any): string {
    const d = e?.response?.data;
    if (e?.response?.status === 403) return d?.message || 'Tài khoản của bạn chỉ có quyền xem, không được thực hiện thao tác này.';
    if (e?.response?.status === 401) return 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.';
    return d?.message || e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
}

async function download(url: string, params: Record<string, unknown>, filename: string) {
    const res = await api.get(B + url, { params: clean(params), responseType: 'blob' });
    const href = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = href; a.download = filename; a.click();
    URL.revokeObjectURL(href);
}

export const bApi = {
    meta: () => get<Meta>('/meta'),
    classes: (campaign_id: number) => get<ClassRow[]>('/classes', { campaign_id }),
    stats: (campaign_id: number) => get<Stats>('/stats', { campaign_id }),

    campaigns: () => get<Campaign[]>('/campaigns'),
    saveCampaign: (b: Record<string, unknown>, id?: number) => send<{ id: number; code?: string }>(id ? 'put' : 'post', id ? `/campaigns/${id}` : '/campaigns', b),
    setStatus: (id: number, status: string) => send<{ status: string }>('post', `/campaigns/${id}/status`, { status }),
    generate: (id: number) => send<{ created: number; withGroup: number; withInvoice: number }>('post', `/campaigns/${id}/generate`),
    recalc: (id: number) => send<{ changed: number }>('post', `/campaigns/${id}/recalc`),

    enrollments: (f: Record<string, unknown>) => get<Paged<Enrollment>>('/enrollments', f),
    enrollment: (id: number) => get<EnrollmentDetail>(`/enrollments/${id}`),
    updateEnrollment: (id: number, b: Record<string, unknown>) => send<{ id: number; premium: number }>('put', `/enrollments/${id}`, b),
    bulk: (ids: number[], action: 'set_participation' | 'set_group', value: string | number, reason?: string) =>
        send<{ updated: number; errors: string[] }>('post', '/enrollments/bulk', { ids, action, value, reason }),
    bulkHospital: (ids: number[], hospital_code: string, hospital_name: string) => send<{ updated: number }>('post', '/enrollments/bulk-hospital', { ids, hospital_code, hospital_name }),
    importInfo: (campaign_id: number, lines: Record<string, string>[]) => send<ImportResult>('post', '/enrollments/import-info', { campaign_id, lines }),
    history: (studentId: number) => get<unknown[]>(`/students/${studentId}/history`),

    searchStudents: (campaign_id: number, q: string) => get<StudentHit[]>('/students/search', { campaign_id, q }),
    payments: (f: Record<string, unknown>) => get<Paged<PaymentRow>>('/payments', f),
    collect: (b: Record<string, unknown>) => send<{ id: number; receipt_code: string; due_after: number; student: string }>('post', '/payments', b),
    cancelPayment: (id: number, reason: string) => send('post', `/payments/${id}/cancel`, { reason }),

    eligible: (campaign_id: number) => get<Eligible>('/submissions/eligible', { campaign_id }),
    submissions: (campaign_id: number) => get<Submission[]>('/submissions', { campaign_id }),
    submission: (id: number) => get<{ submission: Submission; items: Enrollment[] }>(`/submissions/${id}`),
    createSubmission: (b: Record<string, unknown>) => send<{ id: number; code: string; count: number; total: number }>('post', '/submissions', b),
    sendSubmission: (id: number, bhxh_ref?: string) => send('post', `/submissions/${id}/send`, { bhxh_ref }),
    confirmSubmission: (id: number, bhxh_ref: string) => send('post', `/submissions/${id}/confirm`, { bhxh_ref }),
    deleteSubmission: (id: number) => send('delete', `/submissions/${id}`),
    removeItem: (id: number, enrollmentId: number) => send('delete', `/submissions/${id}/items/${enrollmentId}`),

    cards: (f: Record<string, unknown>) => get<Paged<Enrollment>>('/cards', f),
    issueCards: (campaign_id: number, items: Record<string, unknown>[]) => send<ImportResult>('post', '/cards/issue', { campaign_id, items }),
    handover: (ids: number[]) => send<{ handed: number; skipped: number }>('post', '/cards/handover', { ids }),

    reminderPreview: (campaign_id: number, target: string) =>
        get<{ count: number; amount: number; sample: { full_name: string; class_name: string; due: number }[] }>('/reminders/preview', { campaign_id, target }),
    remind: (b: Record<string, unknown>) => send<{ batch_id: number; count: number }>('post', '/reminders', b),

    groups: () => get<Group[]>('/groups'),
    saveGroup: (b: Partial<Group>, id?: number) => send<{ id: number }>(id ? 'put' : 'post', id ? `/groups/${id}` : '/groups', b),
    toggleGroup: (id: number) => send<{ is_active: number }>('patch', `/groups/${id}/toggle`),
    saveSettings: (b: Partial<Settings>) => send<Settings>('put', '/settings', b),

    logs: (f: Record<string, unknown>) => get<Paged<LogRow>>('/logs', f),
    exportCsv: (what: 'enrollments' | 'payments' | 'submission', campaign_id: number, id?: number) =>
        download('/export', { what, campaign_id, id }, `bhyt-${what}.csv`),
};