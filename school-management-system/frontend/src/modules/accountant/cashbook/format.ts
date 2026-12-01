export const vnd = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Math.round(v).toLocaleString('vi-VN')} ₫`);
export const vndShort = (v: number) => {
    const a = Math.abs(v);
    const s = a >= 1e9 ? `${(a / 1e9).toFixed(a >= 1e10 ? 1 : 2).replace(/\.?0+$/, '')} tỷ` : a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '')} tr` : a >= 1e3 ? `${Math.round(a / 1e3)}k` : String(Math.round(a));
    return (v < 0 ? '-' : '') + s;
};
export const signed = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v).toLocaleString('vi-VN')} ₫`;
export const fmtDate = (v: string | null | undefined) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '—');
export const fmtDateTime = (v: string | null | undefined) => (v ? `${v.slice(11, 16)} ${fmtDate(v)}` : '—');
export const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const monthStart = () => today().slice(0, 8) + '01';
export const nowLocalInput = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const toInput = (v: string | null | undefined) => (v ? v.replace(' ', 'T').slice(0, 16) : '');
export const addDays = (d: string, n: number) => { const t = new Date(d + 'T00:00:00'); t.setDate(t.getDate() + n); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const pctChange = (cur: number, prev: number) => (prev === 0 ? (cur === 0 ? 0 : 100) : Math.round(((cur - prev) / prev) * 100));
export const digits = (s: string) => s.replace(/[^\d]/g, '');
export const moneyInput = (s: string) => { const d = digits(s); return d ? Number(d).toLocaleString('vi-VN') : ''; };
export const parseMoney = (s: string) => Number(digits(s) || 0);