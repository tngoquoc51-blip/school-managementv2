import axios, { type AxiosResponse } from 'axios';
import type { Envelope, Paged } from '@/modules/admin/categories/types';
import type {
    Account, AuditRow, BudgetRow, Category, CountRow, LedgerRow, LedgerSummary, Lookups, Overview, PendingPayment, Reconcile, Report, Shift, StudentLite, Voucher, VoucherInput,
} from './types';

/**
 * Máy khách riêng cho khu Kế toán. Token đăng nhập kế toán (kt/login) được tìm trong localStorage:
 * ưu tiên khóa đặt qua NEXT_PUBLIC_CASHBOOK_TOKEN_KEY, sau đó các khóa có tên kiểu kt/fee/acc/staff + token, cuối cùng là "token".
 */
export function findToken(): string | null {
    if (typeof window === 'undefined') return null;
    try {
        const explicit = process.env.NEXT_PUBLIC_CASHBOOK_TOKEN_KEY;
        if (explicit && localStorage.getItem(explicit)) return localStorage.getItem(explicit);
        const keys = Object.keys(localStorage);
        const rx = /(kt|fee|acc|accountant|staff).*token|token.*(kt|fee|acc|accountant|staff)/i;
        const hit = keys.find((k) => rx.test(k) && localStorage.getItem(k));
        if (hit) return localStorage.getItem(hit);
        return localStorage.getItem('token');
    } catch { return null; }
}

const api = axios.create({ baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1' });
api.interceptors.request.use((config) => {
    const t = findToken();
    if (t) config.headers.Authorization = `Bearer ${t.replace(/^"|"$/g, '')}`;
    return config;
});

const unwrap = <T,>(r: AxiosResponse<Envelope<T>>): T => r.data.data;
const clean = (p: Record<string, unknown>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== '' && v !== null && v !== false));
const B = '/cashbook';

async function download(url: string, params: Record<string, unknown>, fallback: string) {
    const res = await api.get(url, { params: clean(params), responseType: 'blob' });
    const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(String(res.headers['content-disposition'] ?? ''));
    const href = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = href; a.download = m ? decodeURIComponent(m[1]) : fallback;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(href);
}

export function errorMessage(e: unknown): string {
    const ax = e as { response?: { status?: number; data?: { message?: string; errors?: Record<string, string[]> } }; message?: string };
    if (ax.response?.status === 401) return 'Phiên đăng nhập kế toán không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại khu Kế toán.';
    if (ax.response?.status === 404) return 'Không tìm thấy API Sổ quỹ. Kiểm tra đã đăng ký route cashbook trong routes/api.php và chạy php artisan route:clear.';
    const first = ax.response?.data?.errors ? Object.values(ax.response.data.errors)[0]?.[0] : undefined;
    return ax.response?.data?.message ?? first ?? ax.message ?? 'Có lỗi xảy ra.';
}
export function fieldErrors(e: unknown): Record<string, string> {
    const er = (e as { response?: { data?: { errors?: Record<string, string[]> } } }).response?.data?.errors;
    return er ? Object.fromEntries(Object.entries(er).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])) : {};
}

export interface AccountInput { code?: string; name: string; type: string; bank_name?: string | null; account_no?: string | null; account_holder?: string | null; methods: string[]; opening_balance: number; opening_date: string; color?: string | null; note?: string | null; sort_order?: number; is_active?: boolean }

export const cashApi = {
    overview: async (from?: string, to?: string) => unwrap<Overview>(await api.get(`${B}/overview`, { params: clean({ from, to }) })),
    lookups: async () => unwrap<Lookups>(await api.get(`${B}/lookups`)),
    students: async (q: string) => unwrap<StudentLite[]>(await api.get(`${B}/students`, { params: { q } })),

    ledger: async (p: Record<string, unknown>) => unwrap<Paged<LedgerRow> & { summary: LedgerSummary }>(await api.get(`${B}/ledger`, { params: clean(p) })),
    exportLedger: (p: Record<string, unknown>) => download(`${B}/ledger/export`, p, 'so_quy.csv'),

    report: async (p: Record<string, unknown>) => unwrap<Report>(await api.get(`${B}/reports`, { params: clean(p) })),
    exportReport: (p: Record<string, unknown>) => download(`${B}/reports/export`, p, 'bao_cao_quy.csv'),
    budgets: async (month: string) => unwrap<{ month: string; items: BudgetRow[] }>(await api.get(`${B}/budgets`, { params: { month } })),
    saveBudgets: async (month: string, items: { category_id: number; limit: number }[]) => unwrap<{ month: string; items: BudgetRow[] }>(await api.put(`${B}/budgets`, { month, items })),
    audit: async (p: Record<string, unknown>) => unwrap<Paged<AuditRow>>(await api.get(`${B}/audit`, { params: clean(p) })),

    accounts: async () => unwrap<Account[]>(await api.get(`${B}/accounts`)),
    createAccount: async (b: AccountInput) => unwrap<Account>(await api.post(`${B}/accounts`, b)),
    updateAccount: async (id: number, b: AccountInput) => unwrap<Account>(await api.put(`${B}/accounts/${id}`, b)),
    toggleAccount: async (id: number) => unwrap<Account>(await api.post(`${B}/accounts/${id}/toggle`)),
    categories: async () => unwrap<Category[]>(await api.get(`${B}/categories`)),
    createCategory: async (b: { name: string; direction: 'in' | 'out'; color?: string | null; is_active?: boolean }) => unwrap<Category>(await api.post(`${B}/categories`, b)),
    updateCategory: async (id: number, b: { name: string; color?: string | null; is_active?: boolean }) => unwrap<Category>(await api.put(`${B}/categories/${id}`, b)),
    deleteCategory: async (id: number) => unwrap<null>(await api.delete(`${B}/categories/${id}`)),

    vouchers: async (p: Record<string, unknown>) => unwrap<Paged<Voucher> & { counts: Record<string, number> }>(await api.get(`${B}/vouchers`, { params: clean(p) })),
    voucher: async (id: number) => unwrap<Voucher>(await api.get(`${B}/vouchers/${id}`)),
    createVoucher: async (b: VoucherInput) => unwrap<{ voucher: Voucher; warnings: string[] }>(await api.post(`${B}/vouchers`, b)),
    updateVoucher: async (id: number, b: VoucherInput) => unwrap<{ voucher: Voucher; warnings: string[] }>(await api.put(`${B}/vouchers/${id}`, b)),
    deleteVoucher: async (id: number) => unwrap<null>(await api.delete(`${B}/vouchers/${id}`)),
    submitVoucher: async (id: number) => unwrap<Voucher>(await api.post(`${B}/vouchers/${id}/submit`)),
    approveVoucher: async (id: number) => unwrap<Voucher>(await api.post(`${B}/vouchers/${id}/approve`)),
    rejectVoucher: async (id: number, reason: string) => unwrap<Voucher>(await api.post(`${B}/vouchers/${id}/reject`, { reason })),
    voidVoucher: async (id: number, reason: string) => unwrap<Voucher>(await api.post(`${B}/vouchers/${id}/void`, { reason })),
    duplicateVoucher: async (id: number) => unwrap<{ voucher: Voucher }>(await api.post(`${B}/vouchers/${id}/duplicate`)),
    exportVouchers: (p: Record<string, unknown>) => download(`${B}/vouchers/export`, p, 'phieu_thu_chi.csv'),

    shifts: async (p: Record<string, unknown>) => unwrap<Paged<Shift> & { current: Shift[] }>(await api.get(`${B}/shifts`, { params: clean(p) })),
    openShift: async (account_id: number, note?: string) => unwrap<Shift>(await api.post(`${B}/shifts/open`, { account_id, note })),
    closeShift: async (id: number, b: { counted_amount: number; denominations?: Record<string, number>; note?: string }) => unwrap<Shift>(await api.post(`${B}/shifts/${id}/close`, b)),
    counts: async (p: Record<string, unknown>) => unwrap<Paged<CountRow>>(await api.get(`${B}/counts`, { params: clean(p) })),
    createCount: async (b: { account_id: number; counted_amount: number; denominations?: Record<string, number>; note?: string }) => unwrap<{ id: number; system_balance: number; counted_amount: number; diff_amount: number }>(await api.post(`${B}/counts`, b)),
    adjustCount: async (id: number) => unwrap<{ voucher: Voucher }>(await api.post(`${B}/counts/${id}/adjust`)),
    reconcile: async (from: string, to: string, account_id?: number) => unwrap<Reconcile>(await api.get(`${B}/reconcile`, { params: clean({ from, to, account_id }) })),

    pendingPayments: async (p: Record<string, unknown>) => unwrap<Paged<PendingPayment>>(await api.get(`${B}/payments/pending`, { params: clean(p) })),
    confirmPayment: async (id: number) => unwrap<{ id: number }>(await api.post(`${B}/payments/${id}/confirm`)),
    confirmPayments: async (ids: number[]) => unwrap<{ confirmed: number; failed: { id: number; message: string }[] }>(await api.post(`${B}/payments/confirm`, { ids })),
    rejectPayment: async (id: number, reason: string) => unwrap<{ id: number }>(await api.post(`${B}/payments/${id}/reject`, { reason })),
};