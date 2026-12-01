import type { Tone } from './types';

export const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(n)));
export const pctOf = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);

/** 2026-12-14 → 14/12/2026 */
export function dmy(s?: string | null): string {
    if (!s) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}
export const dm = (s?: string | null) => { const x = dmy(s); return x.length >= 5 ? x.slice(0, 5) : x; };
export function fmtDT(s?: string | null): string {
    if (!s) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : s;
}
const WD: Record<string, string> = { 'Thứ Hai': 'T2', 'Thứ Ba': 'T3', 'Thứ Tư': 'T4', 'Thứ Năm': 'T5', 'Thứ Sáu': 'T6', 'Thứ Bảy': 'T7', 'Chủ nhật': 'CN' };
export const wdShort = (w: string) => WD[w] ?? w;

/** Số ngày từ hôm nay (today dạng YYYY-MM-DD) đến ngày d: dương = còn, âm = đã qua. */
export function daysTo(d: string, today: string): number {
    const a = new Date(d + 'T00:00:00').getTime(); const b = new Date(today + 'T00:00:00').getTime();
    return Math.round((a - b) / 86400000);
}

export const PERIOD_TONE: Record<string, Tone> = { draft: 'mute', published: 'ok', closed: 'info' };
export const SCHED_STATUS: Record<string, { label: string; tone: Tone }> = {
    done: { label: 'Đã thi', tone: 'mute' }, live: { label: 'Đang thi', tone: 'danger' }, today: { label: 'Hôm nay', tone: 'warn' }, upcoming: { label: 'Sắp tới', tone: 'info' },
};
export const DUTY: Record<string, string> = { chief: 'Giám thị 1', second: 'Giám thị 2' };
export const GRADE_COLORS: Record<number, string> = { 10: '#3b5bdb', 11: '#15aabf', 12: '#e8890c' };

export const ACTION_LABEL: Record<string, string> = {
    'period.create': 'Tạo kỳ thi', 'period.update': 'Sửa kỳ thi', 'period.delete': 'Xóa kỳ thi', 'period.clone': 'Nhân bản', 'period.status': 'Đổi trạng thái', 'period.notify': 'Gửi thông báo', 'period.shift': 'Dời lịch',
    'schedule.create': 'Thêm buổi thi', 'schedule.update': 'Sửa buổi thi', 'schedule.delete': 'Xóa buổi thi', 'schedule.auto': 'Tự xếp lịch',
    'room.create': 'Thêm phòng', 'room.update': 'Sửa phòng', 'room.delete': 'Xóa phòng', 'room.allocate': 'Xếp phòng', 'room.clear': 'Xóa danh sách', 'room.move': 'Chuyển phòng',
    'sup.assign': 'Phân công GT', 'sup.remove': 'Gỡ phân công', 'sup.auto': 'Tự phân công GT',
};