export const ST: Record<string, { label: string; short: string; tone: string }> = {
    present: { label: 'Có mặt', short: 'CM', tone: 'green' },
    late: { label: 'Đi muộn', short: 'M', tone: 'amber' },
    excused: { label: 'Vắng có phép', short: 'P', tone: 'blue' },
    unexcused: { label: 'Vắng không phép', short: 'K', tone: 'red' },
};
export const LESSON_STATE: Record<string, { label: string; tone: string }> = {
    todo: { label: 'Chưa điểm danh', tone: 'slate' },
    draft: { label: 'Đang nhập', tone: 'amber' },
    ready: { label: 'Đủ, chưa nộp', tone: 'blue' },
    locked: { label: 'Đã nộp & khóa', tone: 'green' },
    reopened: { label: 'Đã mở khóa', tone: 'amber' },
};
export const LEAVE_STATUS: Record<string, { label: string; tone: string }> = {
    pending: { label: 'Chờ duyệt', tone: 'amber' },
    approved: { label: 'Đã duyệt', tone: 'green' },
    rejected: { label: 'Từ chối', tone: 'red' },
    cancelled: { label: 'Đã hủy', tone: 'gray' },
};
export const CASE_STATUS: Record<string, { label: string; tone: string }> = {
    open: { label: 'Đang theo dõi', tone: 'red' },
    contacted: { label: 'Đã liên hệ phụ huynh', tone: 'amber' },
    resolved: { label: 'Đã xử lý', tone: 'green' },
};
export const rateTone = (rate: number | null | undefined, good: number, warn: number) =>
    rate == null ? 'slate' : rate >= good ? 'green' : rate >= warn ? 'amber' : 'red';
export const pct = (v: number | null | undefined) => (v == null ? '—' : `${v}%`);