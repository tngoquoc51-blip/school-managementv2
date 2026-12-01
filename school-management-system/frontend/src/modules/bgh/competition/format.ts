import type { EntryStatus, GroupKey, PeriodKind, PeriodStatus, Tier } from './types';

export const GROUP: Record<GroupKey, { label: string; color: string; icon: string }> = {
    study: { label: 'Học tập', color: '#6246ea', icon: 'list' },
    attendance: { label: 'Chuyên cần', color: '#0ea5e9', icon: 'clock' },
    discipline: { label: 'Nề nếp – kỷ luật', color: '#e11d48', icon: 'shield' },
    hygiene: { label: 'Vệ sinh', color: '#10b981', icon: 'check' },
    movement: { label: 'Phong trào', color: '#f59e0b', icon: 'users' },
    other: { label: 'Khác', color: '#64748b', icon: 'db' },
};
export const GROUP_KEYS = Object.keys(GROUP) as GroupKey[];

export const TIER: Record<Tier, { label: string; tone: string; color: string }> = {
    excellent: { label: 'Xuất sắc', tone: 'ok', color: '#10b981' },
    good: { label: 'Tốt', tone: 'info', color: '#0ea5e9' },
    pass: { label: 'Khá', tone: 'warn', color: '#f59e0b' },
    weak: { label: 'Cần cố gắng', tone: 'crit', color: '#f43f5e' },
};

export const P_STATUS: Record<PeriodStatus, { label: string; tone: string }> = {
    draft: { label: 'Bản nháp', tone: 'muted' }, open: { label: 'Đang ghi nhận', tone: 'info' },
    closed: { label: 'Đã chốt', tone: 'warn' }, published: { label: 'Đã công bố', tone: 'ok' },
};
export const E_STATUS: Record<EntryStatus, { label: string; tone: string }> = {
    pending: { label: 'Chờ duyệt', tone: 'warn' }, approved: { label: 'Đã duyệt', tone: 'ok' }, rejected: { label: 'Từ chối', tone: 'crit' },
};
export const KIND: Record<PeriodKind, string> = { week: 'Tuần', month: 'Tháng', semester: 'Học kỳ', year: 'Cả năm' };

export const AWARD_ICON: Record<string, string> = { first: '🥇', second: '🥈', third: '🥉', grade_first: '🏅', progress: '🚀', special: '🎖️' };

/** Số điểm có dấu: +2, −1,5, 0 */
export const pts = (v: number | string | null | undefined, d = 1) => {
    if (v === null || v === undefined || v === '') return '—';
    const n = Number(v);
    const s = Math.abs(n).toFixed(d).replace(/\.0+$/, '').replace('.', ',');
    return n > 0 ? `+${s}` : n < 0 ? `−${s}` : '0';
};
/** Số điểm không dấu (tổng điểm) */
export const num = (v: number | string | null | undefined, d = 1) => (v === null || v === undefined || v === '' ? '—' : Number(v).toFixed(d).replace(/\.0+$/, '').replace('.', ','));

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const clampDate = (d: string, from: string, to: string) => (d < from ? from : d > to ? to : d);
export const fmtD = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
export const fmtDT = (s?: string | null) => (s ? `${fmtD(s)} ${s.slice(11, 16)}` : '—');
export const range = (p: { start_date: string; end_date: string }) => `${fmtD(p.start_date)} – ${fmtD(p.end_date)}`;
export const medal = (rank: number) => (rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '');
export const moveText = (m: number | null | undefined) => (m === null || m === undefined ? '—' : m > 0 ? `▲ ${m}` : m < 0 ? `▼ ${-m}` : '＝');
export const moveTone = (m: number | null | undefined) => (m === null || m === undefined || m === 0 ? 'muted' : m > 0 ? 'ok' : 'crit');