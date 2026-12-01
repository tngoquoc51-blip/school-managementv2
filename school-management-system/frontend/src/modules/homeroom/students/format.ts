import type { Gender, Level, Rank, StudentRow } from './types';

export type Tone = 'ok' | 'info' | 'warn' | 'bad' | 'mut' | 'violet';

/** "2026-05-29" hoặc "2026-05-29 08:30:00" → Date */
export function toDate(s?: string | null): Date | null {
    if (!s) return null;
    const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T'));
    return Number.isNaN(d.getTime()) ? null : d;
}

export function dvn(s?: string | null): string {
    const d = toDate(s);
    return d ? d.toLocaleDateString('vi-VN') : '—';
}

export function dtvn(s?: string | null): string {
    const d = toDate(s);
    if (!d) return '—';
    return `${d.toLocaleDateString('vi-VN')} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
}

export function ago(s?: string | null): string {
    const d = toDate(s);
    if (!d) return '—';
    const sec = Math.round((Date.now() - d.getTime()) / 1000);
    if (sec < 60) return 'vừa xong';
    const m = Math.round(sec / 60);
    if (m < 60) return `${m} phút trước`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} giờ trước`;
    const day = Math.round(h / 24);
    if (day < 30) return `${day} ngày trước`;
    const mo = Math.round(day / 30);
    return mo < 12 ? `${mo} tháng trước` : dvn(s);
}

export function ageOf(s?: string | null): number | null {
    const d = toDate(s);
    if (!d) return null;
    const n = new Date();
    let a = n.getFullYear() - d.getFullYear();
    if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a--;
    return a;
}

export function weekday(s?: string | null): string {
    const d = toDate(s);
    return d ? ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][d.getDay()] : '';
}

export function monthLabel(m: string): string {
    const [y, mo] = m.split('-');
    return `T${Number(mo)}/${String(y).slice(2)}`;
}

export const initial = (name: string) => (name.trim().split(/\s+/).slice(-1)[0]?.[0] || '?').toUpperCase();

export const genderLabel = (g: Gender) => (g === 'male' ? 'Nam' : g === 'female' ? 'Nữ' : '—');

export const RANK_META: Record<Rank, { label: string; tone: Tone }> = {
    gioi: { label: 'Giỏi', tone: 'ok' },
    kha: { label: 'Khá', tone: 'info' },
    tb: { label: 'Trung bình', tone: 'warn' },
    yeu: { label: 'Yếu', tone: 'bad' },
};

export const LEVEL_META: Record<Level, { label: string; hint: string; tone: Tone }> = {
    watch: { label: 'Theo dõi', hint: 'Cần để ý thêm, chưa nghiêm trọng', tone: 'info' },
    warning: { label: 'Cảnh báo', hint: 'Có dấu hiệu đáng lo, cần trao đổi với phụ huynh', tone: 'warn' },
    urgent: { label: 'Khẩn', hint: 'Cần xử lý ngay, báo Ban Giám hiệu nếu cần', tone: 'bad' },
};

export const NOTE_CATS: Record<string, { label: string; tone: Tone }> = {
    academic: { label: 'Học tập', tone: 'info' },
    conduct: { label: 'Nề nếp, hạnh kiểm', tone: 'warn' },
    attendance: { label: 'Chuyên cần', tone: 'bad' },
    family: { label: 'Gia đình', tone: 'violet' },
    praise: { label: 'Khen ngợi', tone: 'ok' },
    other: { label: 'Khác', tone: 'mut' },
};

export const CHANNELS: Record<string, string> = {
    call: 'Gọi điện',
    sms: 'Tin nhắn SMS',
    zalo: 'Zalo',
    meeting: 'Gặp trực tiếp tại trường',
    visit: 'Thăm gia đình',
    other: 'Khác',
};

export const OUTCOMES: Record<string, { label: string; tone: Tone }> = {
    reached: { label: 'Đã trao đổi', tone: 'ok' },
    promised: { label: 'Phụ huynh hứa phối hợp', tone: 'info' },
    no_answer: { label: 'Không liên lạc được', tone: 'warn' },
    refused: { label: 'Phụ huynh từ chối', tone: 'bad' },
};

export const CONTACT_WITH: Record<string, string> = {
    father: 'Cha',
    mother: 'Mẹ',
    guardian: 'Người giám hộ',
    student: 'Học sinh',
};

export const LEAVE_TYPE: Record<string, string> = { sick: 'Nghỉ ốm', family: 'Việc gia đình', other: 'Lý do khác' };

export const LEAVE_STATUS: Record<string, { label: string; tone: Tone }> = {
    pending: { label: 'Chờ duyệt', tone: 'warn' },
    approved: { label: 'Đã duyệt', tone: 'ok' },
    rejected: { label: 'Từ chối', tone: 'bad' },
    cancelled: { label: 'Đã hủy', tone: 'mut' },
};

export const ATT_STATUS: Record<string, { label: string; tone: Tone }> = {
    present: { label: 'Có mặt', tone: 'ok' },
    late: { label: 'Đi muộn', tone: 'warn' },
    excused: { label: 'Vắng có phép', tone: 'info' },
    unexcused: { label: 'Vắng không phép', tone: 'bad' },
};

export const rateTone = (n: number | null): Tone => (n === null ? 'mut' : n >= 95 ? 'ok' : n >= 90 ? 'warn' : 'bad');
export const avgTone = (n: number | null): Tone => (n === null ? 'mut' : n >= 8 ? 'ok' : n >= 6.5 ? 'info' : n >= 5 ? 'warn' : 'bad');

export const conductTone = (c: string | null): Tone => {
    const v = (c || '').toLowerCase();
    if (!v) return 'mut';
    if (v.includes('tốt') || v.includes('tot')) return 'ok';
    if (v.includes('khá') || v.includes('kha')) return 'info';
    if (v.includes('đạt') || v.includes('dat')) return 'warn';
    return 'bad';
};

/** Lọc nhanh dạng chip */
export const QUICK_FILTERS: { key: string; label: string }[] = [
    { key: '', label: 'Tất cả' },
    { key: 'attention', label: 'Cần chú ý' },
    { key: 'flagged', label: 'Đang theo dõi' },
    { key: 'leave', label: 'Có đơn chờ duyệt' },
    { key: 'low_att', label: 'Chuyên cần thấp' },
    { key: 'weak', label: 'Học lực yếu' },
    { key: 'good', label: 'Học lực giỏi' },
    { key: 'no_contact', label: 'Chưa liên hệ phụ huynh' },
];

export const SORTS: { key: string; label: string }[] = [
    { key: 'name', label: 'Theo tên (A → Z)' },
    { key: 'code', label: 'Theo mã học sinh' },
    { key: 'attention', label: 'Cần chú ý nhất' },
    { key: 'rate_asc', label: 'Chuyên cần thấp nhất' },
    { key: 'rate_desc', label: 'Chuyên cần cao nhất' },
    { key: 'avg_asc', label: 'ĐTB thấp nhất' },
    { key: 'avg_desc', label: 'ĐTB cao nhất' },
];

/** Xuất CSV (có BOM để Excel đọc đúng tiếng Việt) */
export function downloadCsv(filename: string, rows: StudentRow[]): void {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['STT', 'Mã học sinh', 'Họ và tên', 'Giới tính', 'Ngày sinh', 'Chuyên cần (%)', 'Vắng không phép', 'ĐTB', 'Học lực', 'Hạnh kiểm', 'Theo dõi', 'Lý do cần chú ý'];
    const lines = rows.map((r, i) => [
        i + 1, r.code, r.full_name, genderLabel(r.gender), dvn(r.birth_date), r.att.rate ?? '', r.att.unexcused, r.avg ?? '',
        r.rank ? RANK_META[r.rank].label : '', r.conduct ?? '', r.flag ? LEVEL_META[r.flag.level].label + ': ' + r.flag.reason : '', r.reasons.join('; '),
    ].map(esc).join(','));
    const blob = new Blob(['﻿' + [head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}