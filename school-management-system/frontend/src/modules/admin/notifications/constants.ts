import type { Follow, Level, NoticeStatus, Priority, Risk } from './types';

export type Tone = 'neutral' | 'success' | 'info' | 'warning' | 'danger' | 'violet';

export const CATEGORY_META: Record<string, { label: string; color: string; icon: string }> = {
    general: { label: 'Thông báo chung', color: '#0b6aa2', icon: 'bell' },
    academic: { label: 'Học tập', color: '#7c3aed', icon: 'graduation' },
    exam: { label: 'Thi – kiểm tra', color: '#dc2626', icon: 'clipboard' },
    schedule: { label: 'Lịch & sự kiện', color: '#0d9488', icon: 'calendar' },
    conduct: { label: 'Nề nếp – khen thưởng', color: '#d97706', icon: 'award' },
    fee: { label: 'Học phí', color: '#059669', icon: 'wallet' },
    event: { label: 'Họp – hoạt động', color: '#2563eb', icon: 'users' },
    homeroom: { label: 'Công tác chủ nhiệm', color: '#db2777', icon: 'briefcase' },
    system: { label: 'Hệ thống', color: '#64748b', icon: 'shield' },
};
export const categoryOf = (k: string) => CATEGORY_META[k] ?? CATEGORY_META.general;

export const PRIORITY_META: Record<Priority, { label: string; tone: Tone }> = {
    low: { label: 'Thấp', tone: 'neutral' }, normal: { label: 'Bình thường', tone: 'info' }, high: { label: 'Quan trọng', tone: 'warning' }, urgent: { label: 'Khẩn', tone: 'danger' },
};
export const STATUS_META: Record<NoticeStatus, { label: string; tone: Tone }> = {
    draft: { label: 'Bản nháp', tone: 'neutral' }, scheduled: { label: 'Đã lên lịch', tone: 'violet' }, sent: { label: 'Đã gửi', tone: 'success' }, recalled: { label: 'Đã thu hồi', tone: 'danger' },
};

export const AUDIENCE_OPTIONS: { value: string; label: string; hint: string; icon: string }[] = [
    { value: 'all', label: 'Toàn trường', hint: 'Mọi học sinh đã xếp lớp và toàn bộ giáo viên', icon: 'globe' },
    { value: 'all_students', label: 'Tất cả học sinh', hint: 'Toàn bộ học sinh trong năm học', icon: 'users' },
    { value: 'all_teachers', label: 'Tất cả giáo viên', hint: 'Toàn bộ giáo viên của trường', icon: 'briefcase' },
    { value: 'homeroom_teachers', label: 'Giáo viên chủ nhiệm', hint: 'Các GVCN của năm học (có thể chọn theo lớp)', icon: 'award' },
    { value: 'grade', label: 'Theo khối', hint: 'Học sinh khối 10 / 11 / 12', icon: 'layers' },
    { value: 'class', label: 'Theo lớp', hint: 'Chọn một hoặc nhiều lớp', icon: 'building' },
    { value: 'students', label: 'Học sinh cụ thể', hint: 'Tìm và chọn từng học sinh', icon: 'search' },
    { value: 'at_risk', label: 'Học sinh cần hỗ trợ học tập', hint: 'Lấy từ dữ liệu theo dõi học lực', icon: 'target' },
];

export const LEVELS: Level[] = ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'];
export const LEVEL_COLOR: Record<Level, string> = { Tốt: '#059669', Khá: '#0b6aa2', Đạt: '#f59e0b', 'Chưa đạt': '#dc2626' };
export const LEVEL_TONE: Record<Level, Tone> = { Tốt: 'success', Khá: 'info', Đạt: 'warning', 'Chưa đạt': 'danger' };
export const RISK_META: Record<Risk, { label: string; tone: Tone }> = { none: { label: 'Bình thường', tone: 'success' }, watch: { label: 'Cần theo dõi', tone: 'warning' }, high: { label: 'Cần hỗ trợ ngay', tone: 'danger' } };
export const FOLLOW_META: Record<Follow, { label: string; tone: Tone }> = {
    none: { label: 'Chưa xử lý', tone: 'neutral' }, open: { label: 'Đang theo dõi', tone: 'warning' }, contacted: { label: 'Đã liên hệ', tone: 'info' }, resolved: { label: 'Đã ổn định', tone: 'success' },
};
export const SEMESTERS = [{ value: 1, label: 'Học kỳ 1' }, { value: 2, label: 'Học kỳ 2' }, { value: 3, label: 'Cả năm' }];

export const fmtScore = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toFixed(2));
export const scoreClass = (v: number | null | undefined) => (v === null || v === undefined ? '' : v < 5 ? 'low' : v >= 8 ? 'high' : '');
export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((p) => p[0]).join('').toUpperCase();
export const fmtDate = (v: string | null | undefined) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '—');
/** yyyy-MM-ddTHH:mm cho input datetime-local */
export const toLocalInput = (v: string | null | undefined) => (v ? v.replace(' ', 'T').slice(0, 16) : '');