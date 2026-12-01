export const STATUS: Record<string, { label: string; tone: string }> = {
    draft: { label: 'Bản nháp', tone: 'slate' },
    published: { label: 'Đã công bố', tone: 'blue' },
    ongoing: { label: 'Đang diễn ra', tone: 'green' },
    closed: { label: 'Đã kết thúc', tone: 'gray' },
};
export const TEST_STATUS: Record<string, { label: string; tone: string }> = {
    draft: { label: 'Nháp', tone: 'slate' },
    scheduled: { label: 'Đã lên lịch', tone: 'blue' },
    grading: { label: 'Đang chấm', tone: 'amber' },
    done: { label: 'Hoàn tất', tone: 'green' },
};
export const KIND: Record<string, string> = { tx15: 'KT 15 phút', tx45: 'KT 1 tiết', gk: 'Giữa kỳ', ck: 'Cuối kỳ' };
export const WEEKDAY = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

export const errMsg = (e: any): string => {
    const d = e?.response?.data;
    if (d?.errors) {
        const first = Object.values(d.errors as Record<string, string[]>)[0];
        if (first?.[0]) return first[0];
    }
    return d?.message || e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
};

export const hm = (t?: string | null) => (t ? t.slice(0, 5) : '—');
export const dmy = (d?: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');
export const dm = (d?: string | null) => (d ? d.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '—');
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const weekday = (d: string) => WEEKDAY[new Date(d.slice(0, 10) + 'T00:00:00').getDay()];
export const addMin = (t: string, m: number) => {
    const [h, mi] = t.slice(0, 5).split(':').map(Number);
    const x = h * 60 + mi + m;
    return `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};

/** Tải file CSV (có BOM để Excel đọc đúng tiếng Việt). */
export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
}