export const money = (n: number | null | undefined) => (n == null ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' đ');
export const signed = (n: number) => `${n >= 0 ? '+' : '−'}${new Intl.NumberFormat('vi-VN').format(Math.abs(Math.round(n)))} đ`;
export const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0).replace('.', ',')}tr` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
export const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);
const p2 = (n: number) => String(n).padStart(2, '0');
export const fmtDateTime = (s: string | null | undefined) => {
    if (!s) return '—';
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(d.getTime()) ? s : `${p2(d.getHours())}:${p2(d.getMinutes())} ${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const fmtDate = (s: string | null | undefined) => {
    if (!s) return '—';
    const d = new Date(s.slice(0, 10) + 'T00:00:00');
    return isNaN(d.getTime()) ? s : `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const monthLabel = (ym: string) => { const [y, m] = ym.split('-'); return `Tháng ${Number(m)}/${y}`; };
export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((p) => p[0]).join('').toUpperCase();
export const minutesLeft = (iso: string) => Math.max(0, Math.round((new Date(iso.replace(' ', 'T')).getTime() - Date.now()) / 60000));