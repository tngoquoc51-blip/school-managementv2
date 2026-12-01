export const num = (n: number | null | undefined, d = 2) => (n == null ? '—' : n.toFixed(d).replace('.', ','));
export const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((p) => p[0]).join('').toUpperCase();
export const fmtDateTime = (s: string | null | undefined) => {
    if (!s) return '—';
    const d = new Date(s.replace(' ', 'T'));
    if (isNaN(d.getTime())) return s;
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const ACTIONS: Record<string, string> = {
    decide: 'Quyết định', change: 'Đổi quyết định', auto: 'Áp dụng gợi ý', lock: 'Khóa sổ lớp', unlock: 'Mở khóa lớp',
    retake_score: 'Nhập điểm thi lại', retake_result: 'Kết quả thi lại',
};
export const FINAL: Record<string, string> = { promote: 'Lên lớp', retake: 'Thi lại / rèn luyện hè', retain: 'Ở lại lớp', locked: 'Đã khóa' };