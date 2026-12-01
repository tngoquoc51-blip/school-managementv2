const nf = new Intl.NumberFormat('vi-VN');
const nf1 = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fInt = (v?: number | null) => (v == null ? '—' : nf.format(v));
export const fPct = (v?: number | null) => (v == null ? '—' : `${nf1.format(v)}%`);
export const fNum = (v?: number | null, d = 2) => (v == null ? '—' : d === 2 ? nf2.format(v) : nf1.format(v));
export const fMoney = (v?: number | null) => {
    if (v == null) return '—';
    const a = Math.abs(v);
    if (a >= 1e9) return `${nf1.format(v / 1e9)} tỷ`;
    if (a >= 1e6) return `${nf1.format(v / 1e6)} tr`;
    return `${nf.format(v)} đ`;
};
export const fMoneyFull = (v?: number | null) => (v == null ? '—' : `${nf.format(v)} đ`);

export const fDate = (s?: string | null) => {
    if (!s) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
};
export const fDateTime = (s?: string | null) => {
    if (!s) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : fDate(s);
};
export const fShortDate = (s?: string | null) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
    return m ? `${m[3]}/${m[2]}` : s || '';
};
export const fMonth = (s: string) => {
    const m = /^(\d{4})-(\d{2})/.exec(s);
    return m ? `T${Number(m[2])}/${m[1].slice(2)}` : s;
};

export const PALETTE = ['#0ea5e9', '#6366f1', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#14b8a6', '#64748b'];
export const LEVEL_COLOR: Record<string, string> = {
    'Giỏi': '#10b981', 'Khá': '#0ea5e9', 'Trung bình': '#f59e0b', 'Yếu': '#f97316', 'Kém': '#e11d48',
    'Tốt': '#10b981', 'Đạt': '#f59e0b', 'Chưa đạt': '#e11d48',
};
export const STATE_COLOR = { ok: '#059669', warn: '#d97706', bad: '#e11d48', none: '#94a3b8' } as const;
export const RISK_LABEL: Record<string, string> = { urgent: 'Khẩn cấp', warn: 'Cảnh báo', watch: 'Theo dõi', ok: 'Ổn định' };
export const RISK_COLOR: Record<string, string> = { urgent: '#e11d48', warn: '#f59e0b', watch: '#0ea5e9', ok: '#10b981' };
export const WATCH_STATUS: Record<string, string> = { open: 'Mới', following: 'Đang theo dõi', resolved: 'Đã xử lý' };
export const DISC_STATUS: Record<string, string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', resolved: 'Đã xử lý', rejected: 'Từ chối', cancelled: 'Đã hủy' };
export const ATT_STATUS: Record<string, string> = { present: 'Có mặt', late: 'Đi muộn', absent_excused: 'Vắng có phép', absent_unexcused: 'Vắng không phép' };
export const LEAVE_STATUS: Record<string, string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' };
export const TERM_LABEL: Record<string, string> = { YEAR: 'Đầu năm học', HK1: 'Học kỳ 1', HK2: 'Học kỳ 2' };
export const SEVERITY: Record<number, string> = { 1: 'Nhẹ', 2: 'Trung bình', 3: 'Nặng', 4: 'Rất nặng' };
export const DOW: Record<number, string> = { 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4', 5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7' };

export const initials = (name: string) => {
    const p = name.trim().split(/\s+/);
    return ((p[p.length - 2]?.[0] || '') + (p[p.length - 1]?.[0] || '')).toUpperCase() || '?';
};

/** Tải file CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt). */
export function downloadCsv(filename: string, columns: { key: string; label: string }[], rows: Record<string, any>[]) {
    const esc = (v: unknown) => {
        const s = v == null ? '' : String(v);
        return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const head = columns.map((c) => esc(c.label)).join(',');
    const body = rows.map((r) => columns.map((c) => esc(r[c.key])).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + head + '\r\n' + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* ===== Bổ sung cho Trung tâm thông báo Giáo vụ ===== */
export const STATUS_LABEL: Record<string, string> = { draft: 'Bản nháp', pending: 'Chờ duyệt', scheduled: 'Hẹn giờ', sent: 'Đã gửi', rejected: 'Bị từ chối', archived: 'Đã thu hồi' };
export const STATUS_TONE: Record<string, string> = { draft: 'mute', pending: 'warn', scheduled: 'violet', sent: 'ok', rejected: 'bad', archived: 'mute' };
export const PRIORITY_LABEL: Record<string, string> = { normal: 'Bình thường', high: 'Quan trọng', urgent: 'Khẩn' };
export const PRIORITY_TONE: Record<string, string> = { normal: 'mute', high: 'warn', urgent: 'bad' };
export const CAT_ICON: Record<string, string> = { general: 'bell', study: 'book', exam: 'file', meeting: 'users', fee: 'wallet', holiday: 'cal', discipline: 'shield', policy: 'note' };
export const CAT_COLOR: Record<string, string> = { general: '#0284c7', study: '#059669', exam: '#d97706', meeting: '#7c3aed', fee: '#db2777', holiday: '#0d9488', discipline: '#e11d48', policy: '#6366f1' };
export const ACTION_LABEL: Record<string, string> = { create: 'Tạo', edit: 'Chỉnh sửa', submit: 'Gửi duyệt', schedule: 'Hẹn giờ', sent: 'Đã gửi', approve: 'Duyệt', reject: 'Từ chối', unschedule: 'Hủy hẹn giờ', archive: 'Thu hồi', restore: 'Khôi phục', pin: 'Ghim', unpin: 'Bỏ ghim', remind: 'Nhắc lại' };
export const USER_TYPE: Record<string, string> = { student: 'Học sinh', parent: 'Phụ huynh', teacher: 'Giáo viên', staff: 'Nhân viên' };

/** "x phút / giờ / ngày trước" */
export const ago = (s?: string | null) => {
    if (!s) return '';
    const t = new Date(s.replace(' ', 'T')).getTime();
    if (Number.isNaN(t)) return '';
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'vừa xong';
    if (m < 60) return `${m} phút trước`;
    if (m < 60 * 24) return `${Math.round(m / 60)} giờ trước`;
    if (m < 60 * 24 * 30) return `${Math.round(m / 1440)} ngày trước`;
    return fDate(s);
};
/** Còn bao lâu tới thời điểm s (giờ máy chủ) */
export const until = (s?: string | null) => {
    if (!s) return '';
    const t = new Date(s.replace(' ', 'T')).getTime();
    if (Number.isNaN(t)) return '';
    const m = Math.round((t - Date.now()) / 60000);
    if (m <= 0) return 'sắp tới';
    if (m < 60) return `sau ${m} phút`;
    if (m < 1440) return `sau ${Math.round(m / 60)} giờ`;
    return `sau ${Math.round(m / 1440)} ngày`;
};
export const rate = (a?: number | null, b?: number | null) => (b && b > 0 ? Math.min(100, Math.round(((a || 0) / b) * 1000) / 10) : null);