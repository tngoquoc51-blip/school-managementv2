export const num = (n: number | null | undefined) => new Intl.NumberFormat('vi-VN').format(Math.round(n || 0));
const p2 = (n: number) => String(n).padStart(2, '0');
function parse(d?: string | null): Date | null {
    if (!d) return null;
    const x = new Date(d.replace(' ', 'T'));
    return isNaN(+x) ? null : x;
}
export function fdate(d?: string | null): string { const x = parse(d); return x ? `${p2(x.getDate())}/${p2(x.getMonth() + 1)}/${x.getFullYear()}` : '—'; }
export function ftime(d?: string | null): string { const x = parse(d); return x ? `${p2(x.getHours())}:${p2(x.getMinutes())}` : ''; }
export function fdt(d?: string | null): string { const x = parse(d); return x ? `${ftime(d)} ${fdate(d)}` : '—'; }
export function inputDt(d?: string | null): string { const x = parse(d); return x ? `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}T${p2(x.getHours())}:${p2(x.getMinutes())}` : ''; }
export function ago(d?: string | null): string {
    const x = parse(d); if (!x) return '—';
    const s = Math.max(0, (Date.now() - +x) / 1000);
    if (s < 60) return 'vừa xong';
    if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
    if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} ngày trước`;
    return fdate(d);
}
export function until(d?: string | null): string {
    const x = parse(d); if (!x) return '';
    const diff = +x - Date.now(); const abs = Math.abs(diff) / 1000;
    const t = abs < 3600 ? `${Math.max(1, Math.floor(abs / 60))} phút` : abs < 86400 ? `${Math.floor(abs / 3600)} giờ` : `${Math.floor(abs / 86400)} ngày`;
    return diff < 0 ? `quá hạn ${t}` : `còn ${t}`;
}
export function age(dob?: string | null): string {
    const d = parse(dob); if (!d) return '';
    const n = new Date(); let a = n.getFullYear() - d.getFullYear();
    if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
    return `${a} tuổi`;
}
export function initials(name: string): string {
    const w = name.trim().split(/\s+/); return ((w[w.length - 2]?.[0] || '') + (w[w.length - 1]?.[0] || '')).toUpperCase();
}
export const telUrl = (p: string) => `tel:${p}`;
export function fill(tpl: string, a: { full_name: string }) { return tpl.replace(/\{ten\}/g, a.full_name); }