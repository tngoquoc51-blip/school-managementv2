import type { LevelKey } from './types';

export const LV: Record<LevelKey, { l: string; tone: string }> = {
    tot: { l: 'Tốt', tone: 'good' }, kha: { l: 'Khá', tone: 'info' }, dat: { l: 'Đạt', tone: 'warn' }, chua: { l: 'Chưa đạt', tone: 'bad' },
};
export const SEMS: { k: '1' | '2' | 'year'; l: string }[] = [{ k: '1', l: 'Học kỳ 1' }, { k: '2', l: 'Học kỳ 2' }, { k: 'year', l: 'Cả năm' }];
export const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
export const f1 = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? '—' : v.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const f2 = (v: number | null | undefined) => f1(v, 2);
export const signed = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const dmy = (d?: string | null) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '—');
export const age = (d?: string | null) => (d ? Math.floor((Date.now() - new Date(d).getTime()) / 31557600000) : null);

/** Màu ô điểm theo thang 10 */
export const scTone = (v: number | null | undefined) => (v === null || v === undefined ? '' : v < 3.5 ? 'bad' : v < 5 ? 'low' : v < 6.5 ? 'mid' : v < 8 ? 'ok' : 'good');

export const NOTE_KIND: Record<string, { l: string; tone: string; icon: string }> = {
    follow: { l: 'Theo dõi', tone: 'info', icon: 'flag' }, parent: { l: 'Liên hệ phụ huynh', tone: 'warn', icon: 'users' },
    praise: { l: 'Biểu dương', tone: 'good', icon: 'star' }, warn: { l: 'Cảnh báo', tone: 'bad', icon: 'alert' },
};
export const PLAN_ST: Record<string, { l: string; tone: string }> = { todo: { l: 'Chưa làm', tone: 'warn' }, doing: { l: 'Đang làm', tone: 'info' }, done: { l: 'Hoàn thành', tone: 'good' } };
export const SEV: Record<string, { l: string; tone: string }> = { high: { l: 'Cần can thiệp', tone: 'bad' }, mid: { l: 'Cần theo dõi', tone: 'warn' }, low: { l: 'Lưu ý', tone: 'info' } };

/** Xếp loại học lực theo Thông tư 22/2021 – CÙNG quy tắc với backend (TrackService::evaluate) */
export function evaluateLevel(subjects: { id: number; tbm: number | null; assessment: string | null }[], keyIds: number[]): { avg: number | null; level: LevelKey | null } {
    const nums = subjects.filter((s) => s.tbm !== null) as { id: number; tbm: number; assessment: string | null }[];
    const fail = subjects.filter((s) => s.tbm === null && s.assessment === 'Chưa đạt').length;
    if (!nums.length) return { avg: null, level: null };
    const cnt = (t: number) => nums.filter((s) => s.tbm >= t).length;
    const key = Math.max(-1, ...keyIds.map((id) => nums.find((s) => s.id === id)?.tbm ?? -1));
    const min = Math.min(...nums.map((s) => s.tbm));
    const avg = Math.round((nums.reduce((a, s) => a + s.tbm, 0) / nums.length) * 100) / 100;
    let level: LevelKey = 'chua';
    if (fail === 0 && cnt(8) >= 6 && key >= 8 && min >= 6.5) level = 'tot';
    else if (fail === 0 && cnt(6.5) >= 6 && key >= 6.5 && min >= 5) level = 'kha';
    else if (fail <= 1 && cnt(5) >= 6 && key >= 5 && min >= 3.5) level = 'dat';
    return { avg, level };
}

/** TBM môn học kỳ = (TX1..TX4 + 2×GK + 3×CK) / 9 */
export function calcTbm(tx: (number | null)[], gk: number | null, ck: number | null): number | null {
    if (gk === null || ck === null) return null;
    const t = tx.filter((x): x is number => x !== null);
    return Math.round(((t.reduce((a, b) => a + b, 0) + 2 * gk + 3 * ck) / (t.length + 5)) * 10) / 10;
}
/** CK cần đạt để TBM môn bằng mục tiêu (null nếu thiếu dữ liệu, >10 nghĩa là không thể) */
export function ckNeeded(tx: (number | null)[], gk: number | null, target: number): number | null {
    if (gk === null) return null;
    const t = tx.filter((x): x is number => x !== null);
    return Math.round(((target * (t.length + 5) - t.reduce((a, b) => a + b, 0) - 2 * gk) / 3) * 10) / 10;
}