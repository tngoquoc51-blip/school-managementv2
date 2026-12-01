// Đặt tại: frontend/src/modules/accountant/reports/api.ts
import api from '@/services/api';

const BASE = '/finreport';
export type Filters = { year?: number; term?: string; grade?: number | ''; class_id?: number | '' };
const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null && v !== false));
const data = <T,>(p: Promise<any>): Promise<T> => p.then((r) => (r?.data && 'data' in r.data ? r.data.data : r?.data) as T);

export const rp = {
    meta: (f: Filters) => data<any>(api.get(`${BASE}/meta`, { params: clean(f) })),
    overview: (f: Filters) => data<any>(api.get(`${BASE}/overview`, { params: clean(f) })),
    fees: (f: Filters) => data<any[]>(api.get(`${BASE}/fees`, { params: clean(f) })),
    classes: (f: Filters) => data<any[]>(api.get(`${BASE}/classes`, { params: clean(f) })),
    students: (p: Record<string, any>) => data<any>(api.get(`${BASE}/students`, { params: clean(p) })),
    student: (id: number, f: Filters) => data<any>(api.get(`${BASE}/students/${id}`, { params: clean(f) })),
    debt: (f: Filters) => data<any>(api.get(`${BASE}/debt`, { params: clean(f) })),
    cashflow: (p: Record<string, any>) => data<any>(api.get(`${BASE}/cashflow`, { params: clean(p) })),
    transactions: (p: Record<string, any>) => data<any>(api.get(`${BASE}/transactions`, { params: clean(p) })),
    saved: () => data<any[]>(api.get(`${BASE}/saved`)),
    save: (b: { name: string; type: string; params: any }) => data<any>(api.post(`${BASE}/saved`, b)),
    removeSaved: (id: number) => data<any>(api.delete(`${BASE}/saved/${id}`)),

    // Thao tác trên phiếu thu dùng lại API sẵn có của module Finance
    confirmPayment: (id: number) => data<any>(api.post(`/finance/student-finance/payments/${id}/confirm`)),
    rejectPayment: (id: number, reason: string) => data<any>(api.post(`/finance/student-finance/payments/${id}/reject`, { reason })),

    /** Tải CSV (gửi kèm token nên dùng blob). */
    exportCsv: async (type: string, p: Record<string, any>) => {
        const res: any = await api.get(`${BASE}/export/${type}`, { params: clean(p), responseType: 'blob' });
        const url = URL.createObjectURL(res?.data instanceof Blob ? res.data : res);
        const a = document.createElement('a');
        a.href = url; a.download = `bao-cao-${type}-${Date.now()}.csv`; a.click();
        URL.revokeObjectURL(url);
    },
};

export function errMsg(e: any): string {
    const d = e?.response?.data ?? e;
    if (d?.errors) return Object.values(d.errors as Record<string, string[]>).flat()[0] || 'Dữ liệu không hợp lệ';
    if (e?.response?.status === 404) return 'Chưa có API báo cáo. Kiểm tra đã đăng ký route finreport và chạy php artisan route:clear.';
    return d?.message || e?.message || 'Có lỗi xảy ra';
}