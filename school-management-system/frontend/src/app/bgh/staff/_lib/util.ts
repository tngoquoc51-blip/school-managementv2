export const pad = (n: number) => String(n).padStart(2, '0');
export const P = (s: string | Date) => (s instanceof Date ? s : new Date(s.length === 10 ? `${s}T00:00:00` : s.replace(' ', 'T')));
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dmy = (s: string | Date | null | undefined) => { if (!s) return '—'; const d = P(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const dm = (s: string | Date) => { const d = P(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
export const hm = (s: string | Date) => { const d = P(s); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const todayStr = () => ymd(new Date());
export const initials = (n: string) => n.trim().split(/\s+/).slice(-2).map((w) => w[0]?.toUpperCase() ?? '').join('');

export const CAT_COLOR: Record<string, string> = { bgh: '#0369a1', teacher: '#0891b2', office: '#7c3aed', support: '#d97706' };
export const STATUS_TONE: Record<string, string> = { working: 'ok', leave_long: 'warn', resigned: 'mut', retired: 'mut' };
export const LEAVE_TONE: Record<string, string> = { pending: 'warn', approved: 'ok', rejected: 'err', cancelled: 'mut' };
export const RATING_TONE: Record<string, string> = { excellent: 'ok', good: 'sky', fair: 'warn', poor: 'err' };
export const RATING_COLOR: Record<string, string> = { excellent: '#059669', good: '#0284c7', fair: '#f59e0b', poor: '#e11d48' };
export const CONTRACT_TONE: Record<string, string> = { active: 'ok', expired: 'warn', terminated: 'mut' };

export const daysLeftText = (d: number | null) => (d === null ? 'Không thời hạn' : d < 0 ? `Quá hạn ${-d} ngày` : d === 0 ? 'Hết hạn hôm nay' : `Còn ${d} ngày`);
export const daysTone = (d: number | null) => (d === null ? 'mut' : d < 0 ? 'err' : d <= 30 ? 'warn' : 'sky');

/** Xuất CSV (UTF-8 BOM để Excel đọc đúng tiếng Việt) */
export function downloadCsv(name: string, head: string[], rows: (string | number | null | undefined)[][]) {
    const esc = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\ufeff' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}