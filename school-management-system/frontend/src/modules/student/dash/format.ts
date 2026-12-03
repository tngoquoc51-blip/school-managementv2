export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'mute' | 'brand' | 'violet';
type L = Record<string, { label: string; tone: Tone }>;

export const errMsg = (e: any): string => (e?.message ? String(e.message) : 'Đã có lỗi xảy ra.');

export const num = (n: number | string | null | undefined, d = 1) =>
    n === null || n === undefined || n === '' ? '—' : new Intl.NumberFormat('vi-VN', { maximumFractionDigits: d }).format(Number(n));
export const pct = (n: number | string | null | undefined) => (n === null || n === undefined ? '—' : `${num(n, 1)}%`);
export const vnd = (n: number | string | null | undefined) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(Number(n))) + ' đ');
export const vndShort = (n: number) => (Math.abs(n) >= 1e6 ? `${num(n / 1e6, 2)} tr` : Math.abs(n) >= 1e3 ? `${num(n / 1e3, 0)} nghìn` : `${n} đ`);
export const dmy = (s?: string | null) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'; };
export const dm = (s?: string | null) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}` : '—'; };
export const dmyHm = (s?: string | null) => { const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : dmy(s); };
export const hm = (t?: string | null) => (t ? String(t).slice(0, 5) : '');
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const daysUntil = (s?: string | null) => (s ? Math.round((new Date(s.slice(0, 10) + 'T00:00:00').getTime() - new Date(todayStr() + 'T00:00:00').getTime()) / 86400000) : null);
export const minutesOf = (t?: string | null) => { const m = /^(\d{2}):(\d{2})/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const greeting = (h: number) => (h < 11 ? 'Chào buổi sáng' : h < 13 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối');
export const WEEKDAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
export const wd = (s: string) => WEEKDAY[new Date(s.slice(0, 10) + 'T00:00:00').getDay()];
export const initial = (n: string) => (n.trim().split(/\s+/).slice(-1)[0] || n).charAt(0).toUpperCase();

export const gradeColor = (v: number | null | undefined) => (v === null || v === undefined ? '#94a3b8' : v >= 8 ? '#15803d' : v >= 6.5 ? '#0369a1' : v >= 5 ? '#d97706' : '#c0222f');
export const rateColor = (v: number | null | undefined) => (v === null || v === undefined ? '#94a3b8' : v >= 95 ? '#15803d' : v >= 90 ? '#0369a1' : v >= 85 ? '#d97706' : '#c0222f');
export const RANK_TONE: Record<string, Tone> = { 'Giỏi': 'ok', 'Khá': 'info', 'Trung bình': 'warn', 'Yếu': 'bad', 'Kém': 'bad' };
export const CONDUCT_TONE: Record<string, Tone> = { 'Tốt': 'ok', 'Khá': 'info', 'Đạt': 'warn', 'Chưa đạt': 'bad' };
export const ATT: L = { present: { label: 'Có mặt', tone: 'ok' }, late: { label: 'Đi muộn', tone: 'warn' }, excused: { label: 'Vắng có phép', tone: 'info' }, unexcused: { label: 'Vắng không phép', tone: 'bad' } };
export const LEAVE_TYPE: Record<string, string> = { sick: 'Nghỉ ốm', family: 'Việc gia đình', other: 'Lý do khác' };
export const LEAVE_STATUS: L = { pending: { label: 'Chờ duyệt', tone: 'warn' }, approved: { label: 'Đã duyệt', tone: 'ok' }, rejected: { label: 'Bị từ chối', tone: 'bad' }, cancelled: { label: 'Đã hủy', tone: 'mute' } };
export const PRIORITY: L = { high: { label: 'Quan trọng', tone: 'bad' }, normal: { label: 'Thường', tone: 'info' }, low: { label: 'Thấp', tone: 'mute' } };
export const HW_TYPE: Record<string, string> = { exercise: 'Bài tập', essay: 'Bài luận', quiz: 'Trắc nghiệm' };
export const KIND: Record<string, string> = { giay_khen: 'Giấy khen', hoat_dong: 'Hoạt động', hoc_tap: 'Học tập' };
export const INSIGHT: Record<string, { tone: Tone; icon: string }> = { danger: { tone: 'bad', icon: 'alert' }, warn: { tone: 'warn', icon: 'clock' }, info: { tone: 'info', icon: 'info' }, good: { tone: 'ok', icon: 'star' } };
export const SEM: Record<number, string> = { 0: 'Cả năm', 1: 'Học kỳ 1', 2: 'Học kỳ 2' };