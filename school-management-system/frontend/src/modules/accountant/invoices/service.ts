// Đặt tại: frontend/src/modules/accountant/invoices/service.ts
import api from '@/services/api';
import type { DisputeItem, InvDetail, InvList, InvMeta, InvOverview, LookupStudent, PeriodRow, VerifyResult } from './types';

const BASE = '/finance/einvoices';
// api của dự án có thể đã tự bóc response (trả thẳng body) hoặc trả response axios: xử lý cả hai
const unwrap = <T,>(p: Promise<any>): Promise<{ data: T; message?: string }> =>
    p.then((r) => (r && typeof r === 'object' && 'config' in r && 'data' in r ? r.data : r));
export const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null && v !== false));

export const invoiceApi = {
    meta: (year?: number) => unwrap<InvMeta>(api.get(`${BASE}/meta`, { params: clean({ year }) })),
    overview: (p: Record<string, any>) => unwrap<InvOverview>(api.get(`${BASE}/overview`, { params: clean(p) })),
    list: (p: Record<string, any>) => unwrap<InvList>(api.get(BASE, { params: clean(p) })),
    periods: (year?: number) => unwrap<PeriodRow[]>(api.get(`${BASE}/periods`, { params: clean({ year }) })),
    disputes: (p: Record<string, any>) => unwrap<{ items: DisputeItem[]; counts: Record<string, number> }>(api.get(`${BASE}/disputes`, { params: clean(p) })),
    lookup: (q: string, year?: number) => unwrap<LookupStudent[]>(api.get(`${BASE}/student-lookup`, { params: clean({ q, year }) })),
    detail: (code: string) => unwrap<InvDetail>(api.get(`${BASE}/${encodeURIComponent(code)}`)),
    create: (body: Record<string, any>) => unwrap<{ id: number; code: string; total: number }>(api.post(BASE, body)),
    logEvent: (body: { ids: number[]; type: 'send' | 'print'; channel?: string; note?: string }) => unwrap<{ count: number }>(api.post(`${BASE}/events`, body)),
    verify: (code: string, sig: string) => unwrap<VerifyResult>(api.get('/finance/public/invoice-verify', { params: { code, sig } })),
    exportCsv: async (p: Record<string, any>) => {
        const res = await api.get(`${BASE}/export`, { params: clean(p), responseType: 'blob' });
        const url = URL.createObjectURL(res instanceof Blob ? res : (res as any).data);
        const a = document.createElement('a'); a.href = url; a.download = `hoa-don-${Date.now()}.csv`; a.click(); URL.revokeObjectURL(url);
    },
};