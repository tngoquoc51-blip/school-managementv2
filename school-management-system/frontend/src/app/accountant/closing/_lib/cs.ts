export { api, qs, vnd, vndShort, fmtDate, fmtDateTime, KtError } from '../../periods/_lib/api';

export type Phase = 'ongoing' | 'ready' | 'overdue' | 'closed' | 'waiting';
export const PHASE: Record<Phase, { label: string; tone: string; hint: string }> = {
    ongoing: { label: 'Đang diễn ra', tone: 'info', hint: 'Kỳ chưa hết, vẫn nhập liệu bình thường' },
    ready: { label: 'Sẵn sàng khóa', tone: 'ok', hint: 'Đã hết kỳ, có thể kiểm tra và khóa sổ' },
    overdue: { label: 'Quá hạn khóa sổ', tone: 'err', hint: 'Đã quá số ngày cho phép mà chưa khóa' },
    closed: { label: 'Đã khóa sổ', tone: 'mut', hint: 'Số liệu đã chốt, không thể sửa' },
    waiting: { label: 'Chờ khóa kỳ trước', tone: 'warn', hint: 'Phải khóa kỳ cũ hơn trước (khóa tuần tự)' },
};
export const SEV: Record<string, { label: string; tone: string }> = { block: { label: 'Chặn khóa sổ', tone: 'err' }, warn: { label: 'Cần xác nhận', tone: 'warn' }, info: { label: 'Thông tin', tone: 'info' } };
export const ACTION: Record<string, { label: string; tone: string }> = {
    close: { label: 'Khóa sổ', tone: 'ok' }, reopen: { label: 'Mở lại', tone: 'warn' }, verify: { label: 'Kiểm tra toàn vẹn', tone: 'info' }, adjust: { label: 'Bút toán điều chỉnh', tone: 'info' },
    void_adjust: { label: 'Hủy bút toán', tone: 'warn' }, settings: { label: 'Đổi cấu hình', tone: 'mut' }, close_blocked: { label: 'Khóa bị chặn', tone: 'err' },
};
export const ADJ_TYPE: Record<string, string> = { correction: 'Sửa sai', refund: 'Hoàn trả', write_off: 'Xóa nợ', other: 'Khác' };
export const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', ewallet: 'Ví điện tử' };
export const PAY_STATUS: Record<string, { label: string; tone: string }> = { confirmed: { label: 'Đã xác nhận', tone: 'ok' }, pending: { label: 'Chờ xác nhận', tone: 'warn' }, rejected: { label: 'Từ chối', tone: 'err' } };
export const TERM: Record<string, string> = { YEAR: 'Đầu năm học', HK1: 'Học kỳ 1', HK2: 'Học kỳ 2' };
export const ROLE_LABEL: Record<string, string> = { accountant: 'Kế toán', principal: 'Hiệu trưởng / Phó hiệu trưởng', vice_principal: 'Phó hiệu trưởng', super_admin: 'Quản trị hệ thống' };

export function downloadCsv(name: string, rows: Record<string, any>[]) {
    if (!rows.length) return;
    const cols = Object.keys(rows[0]); const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = [cols.map(esc).join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}
export const monthShort = (code: string) => `T${code.slice(5)}/${code.slice(2, 4)}`;
export const hoursAgo = (d?: string | null) => {
    if (!d) return '';
    const s = (Date.now() - +new Date(d.replace(' ', 'T'))) / 1000;
    if (s < 60) return 'vừa xong'; if (s < 3600) return `${Math.floor(s / 60)} phút trước`; if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`; if (s < 86400 * 30) return `${Math.floor(s / 86400)} ngày trước`;
    return d.slice(0, 10).split('-').reverse().join('/');
};