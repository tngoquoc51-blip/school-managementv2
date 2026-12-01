import type { ClassRow, Dist } from './types';

export const money = (n: number | null | undefined) => (Number(n) || 0).toLocaleString('vi-VN') + ' ₫';
export const moneyShort = (n: number) => {
    const v = Number(n) || 0;
    if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.?0+$/, '') + ' tỷ';
    if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + ' triệu';
    return v.toLocaleString('vi-VN') + ' ₫';
};
const toDate = (d: string) => new Date(d.length <= 10 ? d + 'T00:00:00' : d.replace(' ', 'T'));
export const fmtDate = (d?: string | null) => (d ? toDate(d).toLocaleDateString('vi-VN') : '—');
export const fmtDateTime = (d?: string | null) => (d ? toDate(d).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
export const fmtShort = (d: string) => { const x = toDate(d); return `${x.getDate()}/${x.getMonth() + 1}`; };
export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();
export const num = (n: number | null | undefined, d = 1) => (n === null || n === undefined ? '—' : n.toLocaleString('vi-VN', { maximumFractionDigits: d }));
export const daysAgo = (d?: string | null) => (d ? Math.floor((Date.now() - toDate(d).getTime()) / 86400000) : null);

export const RANK: Record<keyof Dist, string> = { gioi: 'Giỏi', kha: 'Khá', tb: 'Trung bình', yeu: 'Yếu', kem: 'Kém' };
export const RANK_TONE: Record<keyof Dist, string> = { gioi: 'ok', kha: 'sky', tb: 'warn', yeu: 'bad', kem: 'bad' };
export const LEVEL: Record<string, string> = { ok: 'Ổn định', warn: 'Cần lưu ý', bad: 'Báo động' };
export const CLASS_STATUS: Record<string, string> = { active: 'Đang hoạt động', closed: 'Đã đóng' };
export const NOTE_KIND: Record<string, string> = { directive: 'Chỉ đạo', note: 'Ghi chú', praise: 'Biểu dương' };
export const PRIORITY: Record<string, string> = { normal: 'Bình thường', high: 'Cao', urgent: 'Khẩn' };
export const FLAG_LEVEL: Record<number, string> = { 1: 'Lưu ý', 2: 'Theo dõi sát', 3: 'Khẩn' };
export const DISC_STATUS: Record<string, string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', resolved: 'Đã xử lý', rejected: 'Từ chối' };
export const WEEKDAY: Record<number, string> = { 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4', 5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7' };
export const BHYT_PART: Record<string, string> = { school: 'Đóng qua trường', other: 'Có thẻ nguồn khác', declined: 'Không tham gia', pending: 'Chưa quyết định' };
export const CONDUCT_TONE: Record<string, string> = { Tốt: 'ok', Khá: 'sky', Đạt: 'warn', 'Chưa đạt': 'bad' };

export const ACTION: Record<string, string> = {
    'class.create': 'Tạo lớp', 'class.update': 'Sửa thông tin lớp', 'class.status': 'Đổi trạng thái lớp', 'class.delete': 'Xóa lớp',
    'homeroom.set': 'Phân công chủ nhiệm', 'subject.teacher': 'Phân công giáo viên bộ môn', 'student.transfer': 'Chuyển lớp học sinh',
    'note.create': 'Thêm chỉ đạo/ghi chú', 'note.done': 'Hoàn thành chỉ đạo', 'note.open': 'Mở lại chỉ đạo', 'note.delete': 'Xóa chỉ đạo/ghi chú',
    'flag.set': 'Đặt cờ theo dõi', 'flag.clear': 'Gỡ cờ theo dõi', 'settings.update': 'Đổi ngưỡng cảnh báo',
};

/** Các chỉ số có thể tô màu trên “bản đồ lớp học”. tone: 0 (xấu) → 4 (tốt) */
export type MetricKey = 'score' | 'avg' | 'att' | 'disc' | 'fill' | 'debt';
export const METRICS: { key: MetricKey; label: string; hint: string }[] = [
    { key: 'score', label: 'Tổng hợp', hint: '40% học tập · 35% chuyên cần · 25% nề nếp' },
    { key: 'avg', label: 'Học lực', hint: 'Điểm trung bình môn của lớp' },
    { key: 'att', label: 'Chuyên cần', hint: '% buổi có mặt (kể cả đi muộn)' },
    { key: 'disc', label: 'Nề nếp', hint: 'Điểm vi phạm trong học kỳ (càng ít càng tốt)' },
    { key: 'fill', label: 'Sĩ số', hint: '% so với sĩ số tối đa' },
    { key: 'debt', label: 'Công nợ', hint: '% học sinh còn nợ phí' },
];

export function metricValue(c: ClassRow, k: MetricKey): number | null {
    switch (k) {
        case 'score': return c.score;
        case 'avg': return c.avg;
        case 'att': return c.att.rate;
        case 'disc': return c.disc.points;
        case 'fill': return c.fill;
        case 'debt': return c.debt.pct;
    }
}
export function metricText(c: ClassRow, k: MetricKey): string {
    const v = metricValue(c, k);
    if (v === null) return '—';
    if (k === 'att' || k === 'fill' || k === 'debt') return `${num(v, 1)}%`;
    if (k === 'disc') return `${v} đ`;
    return num(v, k === 'avg' ? 2 : 1);
}

/** 0..4 (0 = cần chú ý nhất). Chuyên cần và điểm dùng ngưỡng đã cấu hình; các chỉ số còn lại chia theo vị trí tương đối giữa các lớp. */
export function metricTone(c: ClassRow, k: MetricKey, all: ClassRow[], s: { att_warn: number; att_bad: number; avg_warn: number; avg_bad: number }): number | null {
    const v = metricValue(c, k);
    if (v === null) return null;
    if (k === 'att') return v < s.att_bad ? 0 : v < s.att_warn ? 1 : v < 97 ? 2 : v < 99 ? 3 : 4;
    if (k === 'avg') return v < s.avg_bad ? 0 : v < s.avg_warn ? 1 : v < 7.2 ? 2 : v < 8 ? 3 : 4;
    const vals = all.map((x) => metricValue(x, k)).filter((x): x is number => x !== null).sort((a, b) => a - b);
    if (vals.length < 2) return 2;
    const rank = vals.filter((x) => x < v).length / (vals.length - 1); // 0..1 (thấp → cao)
    const goodHigh = k === 'score';                                      // điểm tổng hợp: cao là tốt
    const t = Math.min(4, Math.floor(rank * 5));
    if (k === 'fill') return v > 100 ? 0 : 2;                            // sĩ số: chỉ cảnh báo khi vượt mức tối đa
    return goodHigh ? t : 4 - t;                                         // vi phạm / nợ: thấp là tốt
}

export function logSummary(detail: unknown): string {
    let d: any = detail;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return d; } }
    if (!d || typeof d !== 'object') return '';
    const parts: string[] = [];
    for (const [k, v] of Object.entries(d)) {
        if (v && typeof v === 'object' && 'from' in (v as object)) parts.push(`${k}: ${(v as any).from ?? '—'} → ${(v as any).to ?? '—'}`);
        else if (v !== null && typeof v !== 'object') parts.push(`${k}: ${v}`);
    }
    return parts.slice(0, 5).join(' · ');
}