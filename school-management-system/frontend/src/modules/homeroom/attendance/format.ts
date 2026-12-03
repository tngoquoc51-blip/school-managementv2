import type { AttStatus } from './types';

export type Tone = 'ok' | 'info' | 'warn' | 'bad' | 'mut' | 'violet';

export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => new Date(s + 'T00:00:00');
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
export const dm = (s: string) => { const d = parse(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
export const dmy = (s?: string | null) => { if (!s) return '—'; const d = parse(s.slice(0, 10)); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const dt = (s?: string | null) => {
    if (!s) return '—';
    const d = new Date(s.replace(' ', 'T'));
    return Number.isNaN(d.getTime()) ? '—' : `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};
export const monthLabel = (m: string) => { const [y, mm] = m.split('-'); return `Tháng ${Number(mm)}/${y}`; };
export const addMonths = (m: string, n: number) => { const [y, mm] = m.split('-').map(Number); const d = new Date(y, mm - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export const initial = (name: string) => (name.trim().split(/\s+/).slice(-1)[0]?.[0] || '?').toUpperCase();
export const rate1 = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n}%`);
export const rateTone = (n: number | null | undefined): Tone => (n === null || n === undefined ? 'mut' : n >= 95 ? 'ok' : n >= 90 ? 'warn' : 'bad');

export const STATUS: Record<AttStatus, { label: string; short: string; tone: Tone; key: string }> = {
    present: { label: 'Có mặt', short: 'CM', tone: 'ok', key: '1' },
    late: { label: 'Đi muộn', short: 'M', tone: 'warn', key: '2' },
    excused: { label: 'Vắng có phép', short: 'P', tone: 'info', key: '3' },
    unexcused: { label: 'Vắng không phép', short: 'K', tone: 'bad', key: '4' },
};
export const STATUS_ORDER: AttStatus[] = ['present', 'late', 'excused', 'unexcused'];

export const LEAVE_TYPE: Record<string, string> = { sick: 'Nghỉ ốm', family: 'Việc gia đình', other: 'Lý do khác' };
export const LEAVE_STATUS: Record<string, { label: string; tone: Tone }> = {
    pending: { label: 'Chờ duyệt', tone: 'warn' }, approved: { label: 'Đã duyệt', tone: 'ok' },
    rejected: { label: 'Từ chối', tone: 'bad' }, cancelled: { label: 'Đã hủy', tone: 'mut' },
};
export const LEVEL: Record<string, { label: string; tone: Tone }> = {
    urgent: { label: 'Khẩn', tone: 'bad' }, high: { label: 'Cao', tone: 'warn' }, normal: { label: 'Thường', tone: 'info' },
};
export const CASE_STATUS: Record<string, { label: string; tone: Tone }> = {
    open: { label: 'Đang mở', tone: 'bad' }, monitoring: { label: 'Theo dõi', tone: 'warn' }, resolved: { label: 'Đã xử lý', tone: 'ok' },
};
export const REASONS: Record<string, string> = { absent: 'Vắng nhiều', late: 'Đi muộn nhiều', skip: 'Trốn tiết', health: 'Sức khỏe', other: 'Khác' };
export const CHANNELS: Record<string, string> = { call: 'Gọi điện', sms: 'Tin nhắn SMS', zalo: 'Zalo', meeting: 'Gặp trực tiếp', visit: 'Thăm gia đình', other: 'Khác' };
export const OUTCOMES: Record<string, string> = { reached: 'Liên lạc được', no_answer: 'Không nghe máy', promised: 'Phụ huynh hứa phối hợp', refused: 'Từ chối làm việc' };
export const CONTACT_WITH: Record<string, string> = { father: 'Bố', mother: 'Mẹ', guardian: 'Người giám hộ', student: 'Học sinh' };
export const RISK: Record<string, string> = { streak: 'Vắng liên tiếp', unexcused: 'Vắng không phép', late: 'Đi muộn nhiều', rate: 'Chuyên cần thấp' };
export const LOG_ACTION: Record<string, string> = { mark: 'Điểm danh', bulk: 'Điểm danh hàng loạt', lock: 'Chốt sổ', reopen: 'Mở khóa', case: 'Hồ sơ theo dõi', settings: 'Cài đặt', notify: 'Liên hệ phụ huynh' };