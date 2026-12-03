// Đặt tại: frontend/src/modules/student/subjects/format.ts
export const fmt = (n: number | null | undefined, d = 1) => (n === null || n === undefined ? '—' : n.toFixed(d));
export const dmy = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
export const dmyHm = (s?: string | null) => (s ? `${dmy(s)} ${s.slice(11, 16)}` : '—');
export const hm = (s?: string | null) => (s ? s.slice(0, 5) : '');

export const rankOf = (n: number | null | undefined) =>
    n === null || n === undefined ? null : n >= 8 ? 'Giỏi' : n >= 6.5 ? 'Khá' : n >= 5 ? 'Trung bình' : n >= 3.5 ? 'Yếu' : 'Kém';

/** màu theo điểm: hi / mid / lo / bad / none */
export const tone = (n: number | null | undefined) => (n === null || n === undefined ? 'none' : n >= 8 ? 'hi' : n >= 6.5 ? 'mid' : n >= 5 ? 'lo' : 'bad');

export const rankTone = (r?: string | null) => {
    const s = (r || '').toLowerCase();
    if (s === 'giỏi' || s === 'tốt') return 'hi';
    if (s === 'khá') return 'mid';
    if (s === 'trung bình' || s === 'đạt') return 'lo';
    if (s) return 'bad';
    return 'none';
};

export const SEM_LABEL: Record<number, string> = { 1: 'Học kỳ 1', 2: 'Học kỳ 2', 0: 'Cả năm' };
export const WEEKDAY: Record<number, string> = { 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4', 5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7' };
export const ATT_LABEL: Record<string, string> = { present: 'Có mặt', late: 'Đi muộn', excused: 'Nghỉ có phép', unexcused: 'Nghỉ không phép' };
export const REVIEW_STATUS: Record<string, { l: string; t: string }> = {
    pending: { l: 'Chờ giáo viên xử lý', t: 'lo' }, accepted: { l: 'Đã chấp nhận', t: 'hi' }, rejected: { l: 'Đã từ chối', t: 'bad' }, cancelled: { l: 'Đã hủy', t: 'none' },
};
export const HW_STATUS: Record<string, string> = { submitted: 'Đã nộp', graded: 'Đã chấm' };

const COLORS: Record<string, string> = {
    blue: '#2563eb', violet: '#7c3aed', sky: '#0284c7', amber: '#d97706', emerald: '#059669', green: '#16a34a', rose: '#e11d48',
    orange: '#ea580c', slate: '#475569', cyan: '#0891b2', indigo: '#4f46e5', lime: '#65a30d', teal: '#0d9488', pink: '#db2777',
};
export const subjColor = (c?: string | null) => (c && c.startsWith('#') ? c : COLORS[c ?? ''] ?? '#0284c7');

/** Tính điểm trung bình môn theo công thức TX×hệ số + GK + CK (chỉ tính các cột đã có điểm). */
export function calcTbm(tx: (number | null)[], gk: number | null, ck: number | null, w: { tx: number; gk: number; ck: number }): number | null {
    const t = tx.filter((v): v is number => typeof v === 'number');
    let sum = w.tx * t.reduce((a, b) => a + b, 0);
    let den = w.tx * t.length;
    if (gk !== null) { sum += w.gk * gk; den += w.gk; }
    if (ck !== null) { sum += w.ck * ck; den += w.ck; }
    return den ? Math.round((sum / den) * 10) / 10 : null;
}

/** Điểm cuối kỳ (hoặc giữa kỳ) cần đạt để TBM ≥ mục tiêu. Trả về null nếu không thể. */
export function needFor(target: number, tx: (number | null)[], gk: number | null, ck: number | null, w: { tx: number; gk: number; ck: number }, solve: 'gk' | 'ck'): number | null {
    const t = tx.filter((v): v is number => typeof v === 'number');
    let sum = w.tx * t.reduce((a, b) => a + b, 0);
    let den = w.tx * t.length;
    if (solve === 'ck') { if (gk !== null) { sum += w.gk * gk; den += w.gk; } den += w.ck; }
    else { if (ck !== null) { sum += w.ck * ck; den += w.ck; } den += w.gk; }
    const wv = solve === 'ck' ? w.ck : w.gk;
    // cần: (sum + wv*x) / den >= target  (làm tròn 0.1 nên trừ 0.05)
    const x = ((target - 0.05) * den - sum) / wv;
    return Math.max(0, Math.ceil(x * 10) / 10);
}