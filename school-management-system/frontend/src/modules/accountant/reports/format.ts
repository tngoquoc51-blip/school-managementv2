// Đặt tại: frontend/src/modules/accountant/reports/format.ts
export const vnd = (n: number | string | null | undefined) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0)) + 'đ';
export const num = (n: number | string | null | undefined) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0));
export function compact(n: number | string | null | undefined) {
    const v = Number(n) || 0, a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e9) return s + (a / 1e9).toFixed(2).replace(/\.?0+$/, '') + ' tỷ';
    if (a >= 1e6) return s + (a / 1e6).toFixed(1).replace(/\.0$/, '') + ' triệu';
    if (a >= 1e3) return s + Math.round(a / 1e3) + 'k';
    return s + a + 'đ';
}
export const pct = (n: number) => (Number(n) || 0).toFixed(1).replace(/\.0$/, '') + '%';
export const dmy = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
export const dmyHm = (s?: string | null) => (s ? `${dmy(s)} ${s.slice(11, 16)}` : '—');
export const monthLabel = (m: string) => `T${m.slice(5, 7)}/${m.slice(2, 4)}`;

export const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', momo: 'MoMo', vnpay: 'VNPay', wallet: 'Ví HS', other: 'Khác' };
export const CATEGORY: Record<string, string> = { tuition: 'Học phí', insurance: 'Bảo hiểm', fund: 'Quỹ', service: 'Dịch vụ', uniform: 'Đồng phục', other: 'Khác' };
export const TERM: Record<string, string> = { YEAR: 'Đầu năm', HK1: 'Học kỳ 1', HK2: 'Học kỳ 2' };
export const PAY_STATUS: Record<string, { l: string; c: string }> = {
    confirmed: { l: 'Đã xác nhận', c: 'ok' }, pending: { l: 'Chờ xác nhận', c: 'warn' }, rejected: { l: 'Từ chối', c: 'bad' },
};
export const STU_STATUS: Record<string, { l: string; c: string }> = {
    paid: { l: 'Đã nộp đủ', c: 'ok' }, partial: { l: 'Nộp một phần', c: 'warn' }, unpaid: { l: 'Chưa nộp', c: 'bad' }, none: { l: 'Chưa có HĐ', c: 'mute' },
};
export const PALETTE = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6', '#ec4899', '#64748b'];