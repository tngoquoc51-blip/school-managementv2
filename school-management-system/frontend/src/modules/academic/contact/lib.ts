export const STATUS: Record<string, { label: string; tone: string }> = {
    new: { label: 'Mới', tone: 'blue' }, working: { label: 'Đang xử lý', tone: 'amber' },
    done: { label: 'Đã trả lời', tone: 'green' }, spam: { label: 'Spam', tone: 'gray' },
};
export const TOPICS = ['Tuyển sinh', 'Học phí', 'Học tập', 'Cổng thông tin', 'Khác'];
export const CHANNELS = ['Điện thoại', 'Email', 'Zalo', 'Gặp trực tiếp', 'Khác'];
export const KIND_LABEL: Record<string, string> = { reply: 'Trả lời', note: 'Ghi chú', status: 'Trạng thái', priority: 'Ưu tiên', assign: 'Phân công' };

export const errMsg = (e: any): string => e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
export const when = (d?: string | null) => {
    if (!d) return '—';
    const x = new Date(String(d).replace(' ', 'T'));
    return isNaN(+x) ? String(d) : x.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
export const ago = (d?: string | null) => {
    if (!d) return '—';
    const m = Math.round((Date.now() - new Date(String(d).replace(' ', 'T')).getTime()) / 60000);
    if (isNaN(m)) return '—';
    if (m < 1) return 'vừa xong';
    if (m < 60) return `${m} phút trước`;
    if (m < 1440) return `${Math.floor(m / 60)} giờ trước`;
    return `${Math.floor(m / 1440)} ngày trước`;
};
export const span = (min: number | null | undefined) => {
    if (min == null) return '—';
    if (min < 60) return `${min} phút`;
    if (min < 1440) return `${Math.floor(min / 60)} giờ ${min % 60} phút`;
    return `${Math.floor(min / 1440)} ngày ${Math.floor((min % 1440) / 60)} giờ`;
};
export const initials = (n?: string) => (n || '?').trim().split(/\s+/).slice(-2).map((w) => w[0]?.toUpperCase()).join('') || '?';
export const hue = (s?: string) => { let h = 0; for (const c of s || '') h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

export type CtTab = 'overview' | 'inbox' | 'templates' | 'report' | 'settings';
export interface CtCtx {
    staff: any[];
    directory: any[];
    tick: number;
    bump: () => void;
    /** Mở tab Hộp thư với bộ lọc có sẵn, hoặc mở thẳng một tin nhắn. */
    go: (tab: CtTab, o?: { filter?: Record<string, any>; open?: number }) => void;
    filter: Record<string, any> | null;
    openId: number | null;
}