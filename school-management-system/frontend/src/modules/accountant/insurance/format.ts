export const money = (n: number | string | null | undefined) => (Number(n) || 0).toLocaleString('vi-VN') + ' ₫';

export const moneyShort = (n: number) => {
    const v = Number(n) || 0;
    if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.?0+$/, '') + ' tỷ';
    if (v >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + ' triệu';
    return v.toLocaleString('vi-VN') + ' ₫';
};

const toDate = (d: string) => new Date(d.length <= 10 ? d + 'T00:00:00' : d.replace(' ', 'T'));
export const fmtDate = (d?: string | null) => (d ? toDate(d).toLocaleDateString('vi-VN') : '—');
export const fmtDateTime = (d?: string | null) =>
    d ? toDate(d).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
export const fmtShortDay = (d: string) => { const x = toDate(d); return `${x.getDate()}/${x.getMonth() + 1}`; };
export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();
export const pct = (a: number, b: number) => (b ? Math.round((a * 1000) / b) / 10 : 0);

export const PART: Record<string, string> = {
    pending: 'Chưa quyết định', school: 'Đóng qua trường', other: 'Có thẻ nguồn khác', declined: 'Không tham gia',
};
export const PAY: Record<string, string> = {
    na: '—', paid: 'Đã đóng đủ', partial: 'Đóng một phần', unpaid: 'Chưa đóng', exempt: 'Ngân sách đóng',
};
export const CARD: Record<string, string> = {
    none: 'Chưa nộp danh sách', submitted: 'Chờ BHXH cấp thẻ', issued: 'Đã có thẻ', handed: 'Đã giao học sinh',
};
export const CAMPAIGN: Record<string, string> = { draft: 'Nháp', open: 'Đang thu', closed: 'Đã chốt' };
export const SUBMISSION: Record<string, string> = { draft: 'Nháp', submitted: 'Đã nộp BHXH', confirmed: 'BHXH đã xác nhận' };
export const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Quẹt thẻ', ewallet: 'Ví điện tử' };
export const MISSING: Record<string, string> = { citizen_id: 'Số định danh', hospital_code: 'Nơi khám chữa bệnh' };
export const CARD_STATE: Record<string, string> = { expiring: 'Sắp hết hạn', expired: 'Hết hạn' };
export const WAIVER_KINDS: Record<string, string> = {
    '': 'Không liên kết', poor_household: 'Miễn giảm: Hộ nghèo', near_poor: 'Miễn giảm: Hộ cận nghèo', policy_family: 'Miễn giảm: Con thương binh, liệt sĩ',
};

export const ACTION: Record<string, string> = {
    'campaign.create': 'Tạo đợt BHYT', 'campaign.update': 'Sửa đợt BHYT', 'campaign.status': 'Đổi trạng thái đợt', 'campaign.generate': 'Tạo hồ sơ hàng loạt',
    'campaign.recalc': 'Tính lại mức đóng', 'enrollment.update': 'Sửa hồ sơ học sinh', 'enrollment.bulk': 'Sửa hàng loạt', 'enrollment.hospital': 'Gán nơi KCB hàng loạt',
    'enrollment.import': 'Nhập thông tin hàng loạt', 'payment.create': 'Thu tiền BHYT', 'payment.cancel': 'Hủy phiếu thu', 'submission.create': 'Lập bảng kê',
    'submission.remove': 'Gỡ khỏi bảng kê', 'submission.send': 'Nộp danh sách BHXH', 'submission.confirm': 'BHXH xác nhận', 'submission.delete': 'Xóa bảng kê',
    'card.issue': 'Nhập số thẻ', 'card.handover': 'Bàn giao thẻ', 'reminder.create': 'Tạo nhắc phụ huynh', 'group.create': 'Thêm nhóm đối tượng',
    'group.update': 'Sửa nhóm đối tượng', 'group.toggle': 'Bật/tắt nhóm', 'settings.update': 'Đổi cấu hình mức đóng',
};

export const CHART = ['#0f766e', '#0ea5e9', '#f59e0b', '#e4572e', '#8b5cf6', '#64748b'];

/** Chuyển nội dung nhật ký (JSON) thành một dòng dễ đọc */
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