import type { AppStatus, Method, ProgramKind } from './types';

export const APP_STATUS: Record<AppStatus, { label: string; tone: string; order: number }> = {
    submitted: { label: 'Chờ tiếp nhận', tone: 'info', order: 1 }, reviewing: { label: 'Đang thẩm định', tone: 'warn', order: 2 },
    need_info: { label: 'Cần bổ sung', tone: 'bad', order: 3 }, recommended: { label: 'Chờ BGH duyệt', tone: 'info', order: 4 },
    approved: { label: 'Đã duyệt', tone: 'ok', order: 5 }, rejected: { label: 'Từ chối', tone: 'mute', order: 6 }, withdrawn: { label: 'Đã rút', tone: 'mute', order: 7 },
};
export const KIND: Record<ProgramKind, { label: string; color: string; bg: string }> = {
    merit: { label: 'Khuyến học', color: '#07518a', bg: '#dcecf9' }, need: { label: 'Vượt khó / Hỗ trợ', color: '#0b6f78', bg: '#d9f2f3' },
    talent: { label: 'Năng khiếu', color: '#6a2fb8', bg: '#efe6fb' }, emergency: { label: 'Đột xuất', color: '#a2431f', bg: '#fde8de' },
    external: { label: 'Nhà tài trợ', color: '#7a5200', bg: '#fff1cf' },
};
export const KIND_COLOR: Record<string, string> = { merit: '#0b6bb0', need: '#0e9aa0', talent: '#7a5bd0', emergency: '#e8743b', external: '#e0a106' };
export const CYCLE: Record<string, string> = { semester: 'mỗi học kỳ', year: 'mỗi năm học', once: 'một lần' };
export const BASIS: Record<string, string> = { sem1: 'Học kỳ 1', sem2: 'Học kỳ 2', year: 'Cả năm' };
export const CONDUCTS = ['Chưa đạt', 'Đạt', 'Khá', 'Tốt'];
export const CONDUCT_TONE: Record<string, string> = { 'Tốt': 'ok', 'Khá': 'info', 'Đạt': 'warn', 'Chưa đạt': 'bad' };
export const AWARD_STATUS: Record<string, { label: string; tone: string }> = {
    active: { label: 'Đang cấp', tone: 'ok' }, suspended: { label: 'Tạm dừng', tone: 'warn' }, revoked: { label: 'Đã thu hồi', tone: 'bad' }, completed: { label: 'Hoàn thành', tone: 'info' },
};
export const PAY_STATUS: Record<string, { label: string; tone: string }> = {
    scheduled: { label: 'Chờ chi', tone: 'warn' }, paid: { label: 'Đã chi', tone: 'ok' }, cancelled: { label: 'Đã hủy', tone: 'mute' },
};
export const METHOD: Record<Method, string> = { wallet: 'Ví học sinh', bank: 'Chuyển khoản', cash: 'Tiền mặt' };
export const WAIVER_KIND: Record<string, { label: string; percent: number }> = {
    poor_household: { label: 'Hộ nghèo', percent: 100 }, near_poor: { label: 'Hộ cận nghèo', percent: 50 },
    policy_family: { label: 'Con thương binh, liệt sĩ', percent: 100 }, sibling: { label: 'Anh chị em cùng học tại trường', percent: 10 }, other: { label: 'Diện khác', percent: 0 },
};
export const needLabel = (k?: string | null) => (k ? WAIVER_KIND[k]?.label ?? k : null);
export const GRADES = [10, 11, 12];

export const fmtMoney = (n?: number | string | null) => (n == null || n === '' ? '—' : Number(n).toLocaleString('vi-VN') + 'đ');
export const fmtCompact = (n: number) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' tỷ' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' tr' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n));
const d = (s: string) => new Date(s.replace(' ', 'T'));
export const fmtDate = (s?: string | null) => (s ? d(s).toLocaleDateString('vi-VN') : '—');
export const fmtDT = (s?: string | null) => (s ? d(s).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
export const todayStr = () => new Date().toISOString().slice(0, 10);
export const addDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
export const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);