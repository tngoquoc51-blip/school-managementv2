export const TYPE_COLOR: Record<string, string> = {
    bgh: '#0369a1', giao_ban: '#0891b2', hdsp: '#7c3aed', to_cm: '#0d9488', phu_huynh: '#f59e0b', thi_dua: '#e11d48', chuyen_de: '#059669', cong_tac: '#475569', khac: '#94a3b8',
};
export const tc = (t: string) => TYPE_COLOR[t] || TYPE_COLOR.khac;
export const STATUS_TONE: Record<string, string> = { scheduled: 'sky', ongoing: 'live', completed: 'ok', postponed: 'warn', cancelled: 'mut' };
export const PRIO_TONE: Record<string, string> = { low: 'mut', normal: 'sky', high: 'warn', urgent: 'err' };
export const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export const WD_FULL = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

export const pad = (n: number) => String(n).padStart(2, '0');
export const P = (s: string | Date) => (s instanceof Date ? s : new Date(s));
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = (s: string | Date) => { const d = P(s); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dmy = (s: string | Date) => { const d = P(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
export const dm = (s: string | Date) => { const d = P(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
export const toInput = (d: Date) => `${ymd(d)}T${hm(d)}`;
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const addMonths = (d: Date, n: number) => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); return x; };
export const sod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const startOfWeek = (d: Date) => { const x = sod(d); const k = (x.getDay() + 6) % 7; return addDays(x, -k); };
export const same = (a: Date, b: Date) => ymd(a) === ymd(b);
export const monthGrid = (cur: Date) => { const f = new Date(cur.getFullYear(), cur.getMonth(), 1); const s = startOfWeek(f); return Array.from({ length: 42 }, (_, i) => addDays(s, i)); };
export const mins = (a: string, b: string) => Math.round((P(b).getTime() - P(a).getTime()) / 60000);
export const durText = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} giờ${m % 60 ? ` ${m % 60} phút` : ''}` : `${m} phút`);
export const initials = (n: string) => n.trim().split(/\s+/).slice(-2).map((w) => w[0]?.toUpperCase() ?? '').join('');
export const money = (n: number) => n.toLocaleString('vi-VN');

/** "Còn 2 giờ 15 phút" / "Đang diễn ra" / "Đã kết thúc" */
export function countdown(m: { starts_at: string; ends_at: string; status: string }, now = new Date()): { text: string; tone: string } {
    if (m.status === 'cancelled') return { text: 'Đã hủy', tone: 'mut' };
    if (m.status === 'completed') return { text: 'Đã họp xong', tone: 'ok' };
    const s = P(m.starts_at).getTime(), e = P(m.ends_at).getTime(), n = now.getTime();
    if (m.status === 'ongoing' || (n >= s && n <= e)) return { text: 'Đang diễn ra', tone: 'live' };
    if (n > e) return { text: 'Đã quá giờ', tone: 'warn' };
    const d = Math.round((s - n) / 60000);
    if (d < 60) return { text: `Còn ${d} phút`, tone: d <= 30 ? 'warn' : 'sky' };
    if (d < 1440) return { text: `Còn ${Math.floor(d / 60)} giờ${d % 60 ? ` ${d % 60} phút` : ''}`, tone: 'sky' };
    const days = Math.floor(d / 1440);
    return { text: `Còn ${days} ngày`, tone: 'sky' };
}

export const dayLabel = (d: Date) => {
    const t = sod(new Date());
    const diff = Math.round((sod(d).getTime() - t.getTime()) / 86400000);
    const base = `${WD_FULL[d.getDay()]}, ${dm(d)}`;
    return diff === 0 ? `Hôm nay · ${base}` : diff === 1 ? `Ngày mai · ${base}` : diff === -1 ? `Hôm qua · ${base}` : base;
};

export const where = (m: { room_name: string | null; location: string | null; online_url: string | null; mode: string }) =>
    m.room_name || m.location || (m.online_url ? 'Trực tuyến' : 'Chưa xác định');

/** Xếp các cuộc họp trùng giờ vào các "làn" cạnh nhau (dùng cho lịch tuần). */
export function lanes<T extends { starts_at: string; ends_at: string }>(items: T[]): { item: T; lane: number; of: number }[] {
    const sorted = [...items].sort((a, b) => +P(a.starts_at) - +P(b.starts_at));
    const out: { item: T; lane: number; of: number; end: number }[] = [];
    let group: typeof out = [];
    let gEnd = 0;
    const flush = () => { const of = Math.max(1, ...group.map((g) => g.lane + 1)); group.forEach((g) => (g.of = of)); out.push(...group); group = []; };
    for (const it of sorted) {
        const s = +P(it.starts_at), e = +P(it.ends_at);
        if (group.length && s >= gEnd) flush();
        let lane = 0;
        while (group.some((g) => g.lane === lane && g.end > s)) lane++;
        group.push({ item: it, lane, of: 1, end: e });
        gEnd = Math.max(gEnd, e);
    }
    if (group.length) flush();
    return out;
}