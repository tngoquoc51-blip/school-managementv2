import type { Tone } from './types';

export const vnd = (n: number | null | undefined) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(n)) + 'đ');
export const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(n)));
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${(Math.round(n * 10) / 10).toString().replace('.', ',')}%`);

/** Rút gọn tiền: 5,1 tỷ / 785 triệu / 35 nghìn */
export function short(n: number): string {
    const a = Math.abs(n);
    const f = (v: number, u: string) => `${(Math.round(v * 10) / 10).toString().replace('.', ',')} ${u}`;
    if (a >= 1e9) return f(n / 1e9, 'tỷ');
    if (a >= 1e6) return f(n / 1e6, 'triệu');
    if (a >= 1e3) return f(n / 1e3, 'nghìn');
    return String(Math.round(n));
}

export function fmtD(s?: string | null): string {
    if (!s) return '—';
    const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T'));
    if (isNaN(d.getTime())) return s;
    return d.toLocaleDateString('vi-VN');
}
export function fmtDT(s?: string | null): string {
    if (!s) return '—';
    const d = new Date(s.replace(' ', 'T'));
    if (isNaN(d.getTime())) return s;
    return d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}
export const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', ewallet: 'Ví điện tử' };
export const TERM: Record<string, string> = { YEAR: 'Đầu năm', HK1: 'Học kỳ 1', HK2: 'Học kỳ 2' };
export const CHANNEL: Record<string, string> = { app: 'Thông báo ứng dụng', sms: 'Tin nhắn SMS', call: 'Gọi điện', letter: 'Thư nhắc' };
export const KIND: Record<string, string> = { poor_household: 'Hộ nghèo', near_poor: 'Hộ cận nghèo', policy_family: 'Con thương binh, liệt sĩ', sibling: 'Anh chị em cùng trường', other: 'Diện khác' };
export const P_STATUS: Record<string, { label: string; tone: Tone }> = {
    confirmed: { label: 'Đã xác nhận', tone: 'ok' }, pending: { label: 'Chờ xác nhận', tone: 'warn' }, rejected: { label: 'Bị từ chối', tone: 'danger' }, cancelled: { label: 'Đã hủy', tone: 'mute' },
};
export const PERIOD_STATUS: Record<string, { label: string; tone: Tone }> = {
    draft: { label: 'Nháp', tone: 'mute' }, open: { label: 'Đang thu', tone: 'info' }, closed: { label: 'Đã đóng', tone: 'ok' }, cancelled: { label: 'Đã hủy', tone: 'mute' },
};
export const rateTone = (r: number, target: number): Tone => (r >= target ? 'ok' : r >= target - 10 ? 'warn' : 'danger');