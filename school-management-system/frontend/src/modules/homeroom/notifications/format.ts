import type { Tone } from '../students/format';
import type { IconName } from '../students/ui';
import type { Aud, Cat, Draft, Notice, Prio, Recipient, Status } from './types';

export { ago, dtvn, dvn } from '../students/format';

export const CATS: Record<Cat, { label: string; icon: IconName; tone: Tone }> = {
    general: { label: 'Chung', icon: 'megaphone', tone: 'info' },
    study: { label: 'Học tập', icon: 'book', tone: 'violet' },
    attendance: { label: 'Chuyên cần', icon: 'calendar', tone: 'warn' },
    exam: { label: 'Kiểm tra, thi', icon: 'note', tone: 'bad' },
    event: { label: 'Sự kiện, họp', icon: 'users', tone: 'ok' },
    fee: { label: 'Các khoản thu', icon: 'list', tone: 'mut' },
    discipline: { label: 'Nề nếp', icon: 'flag', tone: 'bad' },
    health: { label: 'Sức khỏe', icon: 'info', tone: 'ok' },
};

export const PRIOS: Record<Prio, { label: string; tone: Tone; hint: string }> = {
    normal: { label: 'Bình thường', tone: 'info', hint: 'Thông tin thường kỳ' },
    important: { label: 'Quan trọng', tone: 'warn', hint: 'Cần đọc và thực hiện' },
    urgent: { label: 'Khẩn', tone: 'bad', hint: 'Cần xử lý ngay' },
};

export const AUDS: Record<Aud, { label: string; hint: string; icon: IconName }> = {
    class: { label: 'Cả lớp', hint: 'Tất cả học sinh của lớp', icon: 'users' },
    selected: { label: 'Chọn học sinh', hint: 'Tự chọn từng em', icon: 'user' },
    flagged: { label: 'Đang theo dõi', hint: 'Học sinh đã gắn cờ', icon: 'flag' },
    low_att: { label: 'Chuyên cần thấp', hint: 'Dưới 90% số buổi', icon: 'calendar' },
    weak: { label: 'Học lực yếu', hint: 'Điểm trung bình dưới 5,0', icon: 'trend' },
};

export const STATUS: Record<Status, { label: string; tone: Tone }> = {
    draft: { label: 'Bản nháp', tone: 'mut' },
    scheduled: { label: 'Hẹn giờ', tone: 'violet' },
    sent: { label: 'Đã gửi', tone: 'ok' },
    cancelled: { label: 'Đã hủy hẹn', tone: 'warn' },
};

export const STATUS_FILTERS: { key: string; label: string; count: 'all' | 'draft' | 'scheduled' | 'sent' | 'ack' | 'archived' }[] = [
    { key: '', label: 'Tất cả', count: 'all' },
    { key: 'sent', label: 'Đã gửi', count: 'sent' },
    { key: 'ack', label: 'Cần xác nhận', count: 'ack' },
    { key: 'scheduled', label: 'Hẹn giờ', count: 'scheduled' },
    { key: 'draft', label: 'Bản nháp', count: 'draft' },
    { key: 'archived', label: 'Đã lưu trữ', count: 'archived' },
];

export const VARS: { key: string; label: string }[] = [
    { key: '{ten_lop}', label: 'Tên lớp' },
    { key: '{ngay}', label: 'Ngày gửi' },
    { key: '{gvcn}', label: 'Tên GVCN' },
];

/** Thay biến mẫu để xem trước, giống cách máy chủ làm khi gửi */
export function applyVars(text: string, o: { cls: string; teacher: string }): string {
    return text
        .split('{ten_lop}').join(o.cls || 'lớp')
        .split('{ngay}').join(new Date().toLocaleDateString('vi-VN'))
        .split('{gvcn}').join(o.teacher || 'GVCN');
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Date → giá trị cho <input type="datetime-local"> */
export function toLocalInput(d: Date): string {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function tomorrowMorning(): string {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(7, 0, 0, 0);
    return toLocalInput(d);
}

export function emptyDraft(): Draft {
    return {
        title: '', body: '', category: 'general', priority: 'normal', audience: 'class', student_ids: [],
        require_ack: false, deadline: '', schedule: false, scheduled_at: tomorrowMorning(),
    };
}

export function draftFromNotice(n: Notice, ids: number[]): Draft {
    return {
        id: n.id, title: n.title, body: n.body, category: n.category, priority: n.priority, audience: n.audience,
        student_ids: ids, require_ack: n.require_ack, deadline: n.deadline ? n.deadline.slice(0, 10) : '',
        schedule: n.status === 'scheduled', scheduled_at: n.scheduled_at ? n.scheduled_at.replace(' ', 'T').slice(0, 16) : tomorrowMorning(),
    };
}

export const pct = (a: number, b: number): number => (b > 0 ? Math.round((100 * a) / b) : 0);

/** Xuất CSV danh sách người nhận (có BOM để Excel đọc đúng tiếng Việt) */
export function downloadRecipients(filename: string, rows: Recipient[]): void {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const by = (b: Recipient['ack_by']) => (b === 'teacher' ? 'GVCN ghi nhận' : b === 'parent' ? 'Phụ huynh' : b === 'student' ? 'Học sinh' : '');
    const head = ['STT', 'Mã học sinh', 'Họ và tên', 'Đã đọc lúc', 'Xác nhận lúc', 'Xác nhận bởi', 'Ghi chú', 'Số lần nhắc'];
    const lines = rows.map((r, i) => [i + 1, r.code, r.full_name, r.read_at ?? '', r.ack_at ?? '', by(r.ack_by), r.ack_note ?? '', r.remind_count].map(esc).join(','));
    const blob = new Blob(['﻿' + [head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}