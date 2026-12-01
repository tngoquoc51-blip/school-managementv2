// Đặt tại: frontend/src/modules/accountant/studentFinance/service.ts
import api from '@/services/api';
import type { ListResult, Meta, Overview, StudentDetail } from './types';

const BASE = '/finance/student-finance';
// api của dự án có thể đã tự bóc response (trả thẳng body) hoặc trả response axios: xử lý cả hai
const unwrap = <T,>(p: Promise<any>): Promise<{ data: T; message?: string }> =>
    p.then((r) => (r && typeof r === 'object' && 'config' in r && 'data' in r ? r.data : r));

export type ListParams = {
    q?: string; year?: number; class_id?: number | ''; grade?: number | ''; status?: string;
    sort?: string; page?: number; per_page?: number;
};
const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null));

export const studentFinanceApi = {
    meta: (year?: number) => unwrap<Meta>(api.get(`${BASE}/meta`, { params: clean({ year }) })),
    overview: (p: ListParams) => unwrap<Overview>(api.get(`${BASE}/overview`, { params: clean(p) })),
    list: (p: ListParams) => unwrap<ListResult>(api.get(BASE, { params: clean(p) })),
    detail: (code: string, year?: number) => unwrap<StudentDetail>(api.get(`${BASE}/${encodeURIComponent(code)}`, { params: clean({ year }) })),

    addNote: (code: string, body: Record<string, any>) => unwrap<{ id: number }>(api.post(`${BASE}/${code}/notes`, body)),
    resolveNote: (id: number, status: 'kept' | 'broken' | 'cancelled') => unwrap<null>(api.patch(`${BASE}/notes/${id}`, { status })),
    addWaiver: (code: string, body: Record<string, any>) => unwrap<{ id: number }>(api.post(`${BASE}/${code}/waivers`, body)),
    deleteWaiver: (id: number) => unwrap<null>(api.delete(`${BASE}/waivers/${id}`)),
    addReminder: (code: string, body: Record<string, any>) => unwrap<{ id: number }>(api.post(`${BASE}/${code}/reminders`, body)),
    replyDispute: (id: number, reply: string) => unwrap<null>(api.post(`${BASE}/disputes/${id}/reply`, { reply })),

    /** Tải CSV (cần gửi kèm token nên dùng blob). */
    exportCsv: async (p: ListParams) => {
        const res = await api.get(`${BASE}/export`, { params: clean(p), responseType: 'blob' });
        const url = URL.createObjectURL(res instanceof Blob ? res : (res as any).data);
        const a = document.createElement('a');
        a.href = url; a.download = `ho-so-tai-chinh-hoc-sinh-${Date.now()}.csv`; a.click();
        URL.revokeObjectURL(url);
    },
};

/** Lấy thông báo lỗi dễ đọc từ phản hồi Laravel (kể cả lỗi validate 422). */
export function errMsg(e: any): string {
    const d = e?.response?.data ?? e;
    if (d?.errors) return Object.values(d.errors as Record<string, string[]>).flat()[0] || 'Dữ liệu không hợp lệ';
    return d?.message || (e?.response?.status === 401 ? 'Phiên đăng nhập đã hết hạn' : e?.message) || 'Có lỗi xảy ra';
}