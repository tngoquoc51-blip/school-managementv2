import type { Severity } from './types';

export const CATEGORY: Record<string, { label: string; color: string; bg: string }> = {
    payment: { label: 'Thu tiền', color: '#07518a', bg: '#dcecf9' },
    invoice: { label: 'Hóa đơn', color: '#0b6f78', bg: '#d9f2f3' },
    period: { label: 'Đợt thu', color: '#6a2fb8', bg: '#efe6fb' },
    fee: { label: 'Khoản thu', color: '#0a6f93', bg: '#d6eef8' },
    waiver: { label: 'Miễn giảm', color: '#7a5200', bg: '#fff1cf' },
    dispute: { label: 'Khiếu nại', color: '#a2431f', bg: '#fde8de' },
    recon: { label: 'Đối soát', color: '#34478a', bg: '#e4e9f8' },
    auth: { label: 'Đăng nhập', color: '#475569', bg: '#eceff3' },
    system: { label: 'Hệ thống', color: '#475569', bg: '#eceff3' },
    finance: { label: 'Tài chính', color: '#07518a', bg: '#dcecf9' },
    audit: { label: 'Giám sát', color: '#8a1f78', bg: '#f9e4f5' },
};
export const catOf = (c: string) => CATEGORY[c] ?? { label: c, color: '#475569', bg: '#eceff3' };

export const GROUP_COLORS = { payment: '#0b6bb0', ledger: '#14a3a8', dispute: '#e8743b', recon: '#7a5bd0', system: '#9aa9b8' } as const;
export const GROUP_LABELS = { payment: 'Thu tiền', ledger: 'Hóa đơn · Đợt thu · Miễn giảm', dispute: 'Khiếu nại', recon: 'Đối soát', system: 'Hệ thống · Đăng nhập' } as const;

export const SEV: Record<Severity, { label: string; tone: string }> = {
    info: { label: 'Thông tin', tone: 'mute' }, notice: { label: 'Lưu ý', tone: 'info' },
    warning: { label: 'Cảnh báo', tone: 'warn' }, critical: { label: 'Nghiêm trọng', tone: 'bad' },
};

const ACT: Record<string, string> = {
    'payment.confirm': 'Xác nhận thu tiền', 'payment.pending': 'Chờ xác nhận', 'payment.reject': 'Từ chối phiếu thu', 'payment.void': 'Hủy phiếu thu',
    'payment.collect': 'Thu tiền', 'invoice.cancel': 'Hủy hóa đơn', 'period.create': 'Tạo đợt thu', 'period.update': 'Sửa đợt thu', 'period.issue': 'Phát hành hóa đơn',
    'period.extend': 'Gia hạn đợt thu', 'period.close': 'Đóng đợt thu', 'waiver.grant': 'Cấp miễn giảm', 'dispute.open': 'Khiếu nại hóa đơn',
    'dispute.reply': 'Phản hồi khiếu nại', 'recon.done': 'Đối soát', 'audit.view': 'Xem chi tiết nhật ký', 'audit.export': 'Xuất nhật ký',
    'audit.mark': 'Đánh dấu rà soát', 'audit.unmark': 'Bỏ đánh dấu', 'audit.verify': 'Kiểm tra toàn vẹn', 'audit.settings': 'Đổi ngưỡng cảnh báo',
    'audit.ack': 'Xác nhận cảnh báo', 'audit.resolve': 'Đóng cảnh báo', login: 'Đăng nhập', login_failed: 'Đăng nhập thất bại', logout: 'Đăng xuất',
};
export const actionLabel = (a: string) => ACT[a] ?? a;

export const MARK = { reviewed: { label: 'Đã rà soát', tone: 'ok' }, flagged: { label: 'Cần theo dõi', tone: 'bad' } } as const;
export const RISK_LABEL = { low: 'Thấp', medium: 'Trung bình', high: 'Cao' } as const;
export const RISK_COLOR = { low: '#12935f', medium: '#e08a00', high: '#c42b45' } as const;

/** Đường dẫn sang các trang khác trong khu vực Kế toán — sửa cho khớp menu của bạn. */
export const ACC_LINKS: Record<string, { label: string; href: (code: string) => string }> = {
    payment: { label: 'Mở phiếu thu', href: (c) => `/accountant/payments?q=${encodeURIComponent(c)}` },
    invoice: { label: 'Mở hóa đơn', href: (c) => `/accountant/invoices?q=${encodeURIComponent(c)}` },
    period: { label: 'Mở đợt thu', href: (c) => `/accountant/periods?q=${encodeURIComponent(c)}` },
    waiver: { label: 'Mở miễn giảm', href: (c) => `/accountant/waivers?q=${encodeURIComponent(c)}` },
};

export const DAYS = [{ v: 7, l: '7 ngày' }, { v: 30, l: '30 ngày' }, { v: 90, l: '90 ngày' }, { v: 365, l: '1 năm' }, { v: 0, l: 'Tất cả' }];

export const fmtMoney = (n?: number | string | null) => (n == null || n === '' ? '—' : Number(n).toLocaleString('vi-VN') + 'đ');
export const fmtCompact = (n: number) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' tỷ' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' tr' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n));
const d = (s: string) => new Date(s.replace(' ', 'T'));
export const fmtDT = (s?: string | null) => (s ? d(s).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
export const fmtDate = (s?: string | null) => (s ? d(s).toLocaleDateString('vi-VN') : '—');
export const fmtTime = (s?: string | null) => (s ? d(s).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—');
export const ago = (s?: string | null) => {
    if (!s) return '—';
    const m = Math.round((Date.now() - d(s).getTime()) / 60000);
    if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`;
    const h = Math.round(m / 60); if (h < 24) return `${h} giờ trước`;
    const dd = Math.round(h / 24); return dd < 31 ? `${dd} ngày trước` : fmtDate(s);
};
export const todayStr = () => new Date().toISOString().slice(0, 10);