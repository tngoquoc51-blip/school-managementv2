import api from '@/services/api';
import type { Meta, Overview, RefundDetail, RefundPage, Refundable, Report, Settings, StudentHit, Suggestion } from './types';

const BASE = '/kt/refunds';

async function get<T>(url: string, params: Record<string, unknown> = {}): Promise<T> {
    const r = await api.get(`${BASE}/${url}`, { params });
    return r.data.data as T;
}
async function send<T>(method: 'post' | 'put' | 'delete', url: string, body?: unknown): Promise<T> {
    const r = await api.request({ method, url: `${BASE}/${url}`, data: body });
    return r.data.data as T;
}

export function errMsg(e: any): string {
    const d = e?.response?.data;
    if (d?.errors && typeof d.errors === 'object') {
        const first = Object.values(d.errors as Record<string, string[]>)[0];
        if (first?.[0]) return first[0];
    }
    if (d?.message) return d.message;
    if (e?.code === 'ERR_NETWORK') return 'Không kết nối được máy chủ API. Hãy kiểm tra Laragon đang chạy.';
    return e?.message || 'Đã có lỗi xảy ra.';
}

export type Payload = {
    student_id: number; source: string; invoice_id: number | null; reason: string; amount: number; payout_method: string;
    bank_name?: string; bank_account_no?: string; bank_account_name?: string; offset_invoice_id: number | null; note?: string; evidence?: string; submit?: boolean;
};

export const refundApi = {
    meta: () => get<Meta>('meta'),
    overview: () => get<Overview>('overview'),
    report: (from: string, to: string) => get<Report>('report', { from, to }),
    suggestions: () => get<Suggestion[]>('suggestions'),
    searchStudents: (q: string) => get<StudentHit[]>('students/search', { q }),
    refundable: (id: number) => get<Refundable>(`students/${id}/refundable`),
    settings: () => get<Settings>('settings'),
    saveSettings: (b: Partial<Settings>) => send<Settings>('put', 'settings', b),

    list: (f: Record<string, unknown>) => get<RefundPage>('requests', f),
    show: (id: number) => get<RefundDetail>(`requests/${id}`),
    create: (b: Payload) => send<{ id: number }>('post', 'requests', b),
    update: (id: number, b: Omit<Payload, 'student_id' | 'submit'>) => send<null>('put', `requests/${id}`, b),
    submit: (id: number) => send<null>('post', `requests/${id}/submit`),
    approve: (id: number, note?: string) => send<null>('post', `requests/${id}/approve`, { note }),
    reject: (id: number, note: string) => send<null>('post', `requests/${id}/reject`, { note }),
    pay: (id: number, payout_ref?: string) => send<{ voucher_no: string }>('post', `requests/${id}/pay`, { payout_ref }),
    cancel: (id: number) => send<null>('post', `requests/${id}/cancel`),
    bulk: (action: 'approve' | 'reject', ids: number[], note?: string) =>
        send<{ ok: number; errors: { id: number; message: string }[] }>('post', 'requests/bulk', { action, ids, note }),
};