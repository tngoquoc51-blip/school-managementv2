export const vnd = (n: number | null | undefined) => (n == null ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' ₫');
export const num = (n: number | null | undefined, d = 1) => (n == null ? '—' : n.toFixed(d).replace('.', ','));

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
export const monthOf = (s: string) => s.slice(0, 7);
export const shiftMonth = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };

export const fmtDate = (s: string | null | undefined) => {
    if (!s) return '—';
    const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T'));
    return isNaN(d.getTime()) ? s : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const fmtDateTime = (s: string | null | undefined) => {
    if (!s) return '—';
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d.getTime()) ? s : `${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const timeAgo = (s: string) => {
    const d = new Date(s.replace(' ', 'T')).getTime();
    if (isNaN(d)) return s;
    const m = Math.round((Date.now() - d) / 60000);
    if (m < 1) return 'Vừa xong';
    if (m < 60) return `${m} phút trước`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} giờ trước`;
    const dd = Math.round(h / 24);
    if (dd < 8) return `${dd} ngày trước`;
    return fmtDate(s);
};
export const weekdayName = (w: number) => (w === 7 ? 'Thứ bảy' : w === 8 ? 'Chủ nhật' : `Thứ ${w}`);
export const monthLabel = (m: string) => { const [y, mo] = m.split('-'); return `Tháng ${Number(mo)}/${y}`; };
export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((p) => p[0]).join('').toUpperCase();