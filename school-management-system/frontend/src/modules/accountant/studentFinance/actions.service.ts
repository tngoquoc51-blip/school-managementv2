// Đặt tại: frontend/src/modules/accountant/studentFinance/actions.service.ts
import api from '@/services/api';
import type { Batch, CandidateResult, PaymentList, ReceiptData } from './actions.types';

const BASE = '/finance/student-finance';
// api của dự án có thể đã tự bóc response (trả thẳng body) hoặc trả response axios: xử lý cả hai
const unwrap = <T,>(p: Promise<any>): Promise<{ data: T; message?: string }> =>
    p.then((r) => (r && typeof r === 'object' && 'config' in r && 'data' in r ? r.data : r));
const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null && v !== false));

export const actionsApi = {
    payments: (p: Record<string, any>) => unwrap<PaymentList>(api.get(`${BASE}/payments`, { params: clean(p) })),
    collect: (code: string, body: Record<string, any>) => unwrap<{ id: number; receipt_code: string }>(api.post(`${BASE}/${code}/payments`, body)),
    confirm: (id: number) => unwrap<null>(api.post(`${BASE}/payments/${id}/confirm`)),
    reject: (id: number, reason: string) => unwrap<null>(api.post(`${BASE}/payments/${id}/reject`, { reason })),
    void: (id: number, reason: string) => unwrap<null>(api.post(`${BASE}/payments/${id}/void`, { reason })),
    receipt: (id: number) => unwrap<ReceiptData>(api.get(`${BASE}/payments/${id}/receipt`)),
    school: () => unwrap<Record<string, string>>(api.get(`${BASE}/print/school`)),

    cancelInvoice: (id: number, reason: string) => unwrap<null>(api.post(`${BASE}/invoices/${id}/cancel`, { reason })),
    adjustInvoice: (id: number, body: { discount: number; due_date: string; note: string }) => unwrap<any>(api.post(`${BASE}/invoices/${id}/adjust`, body)),

    candidates: (p: Record<string, any>) => unwrap<CandidateResult>(api.get(`${BASE}/reminders/candidates`, { params: clean(p) })),
    previewReminder: (body: Record<string, any>) => unwrap<{ subject: string; body: string }>(api.post(`${BASE}/reminders/preview`, body)),
    bulkReminders: (body: Record<string, any>) => unwrap<{ batch_id: number; created: number; skipped: number }>(api.post(`${BASE}/reminders/bulk`, body)),
    batches: () => unwrap<Batch[]>(api.get(`${BASE}/reminders/batches`)),
    sendBatch: (id: number) => unwrap<{ sent: number }>(api.post(`${BASE}/reminders/batches/${id}/send`)),
    cancelBatch: (id: number) => unwrap<{ cancelled: number }>(api.post(`${BASE}/reminders/batches/${id}/cancel`)),
};