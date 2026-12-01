export const vnd = (n: number | string | null | undefined) =>
    n === null || n === undefined || n === '' ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(Number(n))) + ' đ';

/** 1.250.000.000 → "1,25 tỷ", 12.500.000 → "12,5 tr" (cho thẻ số liệu). */
export const vndShort = (n: number | string | null | undefined) => {
    const v = Number(n || 0);
    const f = (x: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(x);
    if (Math.abs(v) >= 1e9) return f(v / 1e9) + ' tỷ';
    if (Math.abs(v) >= 1e6) return f(v / 1e6) + ' tr';
    if (Math.abs(v) >= 1e3) return f(v / 1e3) + ' nghìn';
    return f(v) + ' đ';
};

export const num = (n: number | string | null | undefined) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(Number(n || 0));

export const dmy = (s?: string | null) => {
    if (!s) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
};
export const dmyHm = (s?: string | null) => {
    if (!s) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : dmy(s);
};
export const today = () => new Date().toISOString().slice(0, 10);
export const thisMonth = () => new Date().toISOString().slice(0, 7);
export const daysFrom = (s?: string | null) => (s ? Math.ceil((new Date(s).getTime() - Date.now()) / 86400000) : null);

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'mute' | 'brand' | 'violet';
type L = Record<string, { label: string; tone: Tone }>;

export const ASSET_STATUS: L = {
    in_stock: { label: 'Trong kho', tone: 'info' }, in_use: { label: 'Đang sử dụng', tone: 'ok' }, repair: { label: 'Đang sửa chữa', tone: 'warn' },
    broken: { label: 'Hỏng', tone: 'bad' }, lost: { label: 'Mất / thất lạc', tone: 'bad' }, liquidated: { label: 'Đã thanh lý', tone: 'mute' },
};
export const CONDITION: L = { new: { label: 'Mới', tone: 'ok' }, good: { label: 'Tốt', tone: 'ok' }, fair: { label: 'Trung bình', tone: 'warn' }, poor: { label: 'Kém', tone: 'bad' } };
export const FUNDING: Record<string, string> = { budget: 'Ngân sách nhà nước', fee: 'Nguồn thu học phí / xã hội hóa', donation: 'Tài trợ, biếu tặng', other: 'Nguồn khác' };
export const KIND: Record<string, string> = { fixed: 'Tài sản cố định', tool: 'Công cụ dụng cụ', supply: 'Vật tư tiêu hao' };
export const MOVE_KIND: L = {
    purchase: { label: 'Ghi tăng', tone: 'brand' }, assign: { label: 'Cấp phát', tone: 'ok' }, transfer: { label: 'Điều chuyển', tone: 'info' },
    return: { label: 'Thu hồi', tone: 'mute' }, status: { label: 'Đổi trạng thái', tone: 'warn' }, repair: { label: 'Sửa chữa', tone: 'warn' }, liquidate: { label: 'Thanh lý', tone: 'bad' },
};
export const MT_KIND: L = { repair: { label: 'Sửa chữa', tone: 'bad' }, maintenance: { label: 'Bảo trì định kỳ', tone: 'info' }, inspection: { label: 'Kiểm định', tone: 'violet' } };
export const MT_STATUS: L = { open: { label: 'Mới tạo', tone: 'info' }, in_progress: { label: 'Đang thực hiện', tone: 'warn' }, done: { label: 'Hoàn tất', tone: 'ok' }, cancelled: { label: 'Đã hủy', tone: 'mute' } };
export const PRIORITY: L = { low: { label: 'Thấp', tone: 'mute' }, normal: { label: 'Bình thường', tone: 'info' }, high: { label: 'Cao', tone: 'warn' }, urgent: { label: 'Khẩn', tone: 'bad' } };
export const DOC_KIND: L = { in: { label: 'Phiếu nhập', tone: 'ok' }, out: { label: 'Phiếu xuất', tone: 'warn' }, adjust: { label: 'Điều chỉnh tồn', tone: 'violet' } };
export const DOC_STATUS: L = { draft: { label: 'Nháp', tone: 'mute' }, posted: { label: 'Đã ghi sổ', tone: 'ok' }, cancelled: { label: 'Đã hủy', tone: 'bad' } };
export const REQ_STATUS: L = {
    draft: { label: 'Nháp', tone: 'mute' }, submitted: { label: 'Chờ BGH duyệt', tone: 'warn' }, approved: { label: 'Đã duyệt', tone: 'ok' },
    rejected: { label: 'Bị từ chối', tone: 'bad' }, purchased: { label: 'Đã mua sắm', tone: 'brand' }, cancelled: { label: 'Đã hủy', tone: 'mute' },
};
export const DISP_STATUS: L = {
    proposed: { label: 'Chờ BGH duyệt', tone: 'warn' }, approved: { label: 'Đã duyệt - chờ ghi giảm', tone: 'ok' }, done: { label: 'Đã thanh lý', tone: 'brand' },
    rejected: { label: 'Bị từ chối', tone: 'bad' }, cancelled: { label: 'Đã hủy', tone: 'mute' },
};
export const CHECK_RESULT: L = {
    pending: { label: 'Chưa kiểm', tone: 'mute' }, found: { label: 'Đủ, đúng vị trí', tone: 'ok' }, missing: { label: 'Không tìm thấy', tone: 'bad' },
    misplaced: { label: 'Sai vị trí', tone: 'warn' }, damaged: { label: 'Hỏng', tone: 'bad' },
};
export const DEP_STATE: L = { posted: { label: 'Đã trích', tone: 'ok' }, pending: { label: 'Chờ trích', tone: 'warn' }, done: { label: 'Đã khấu hao hết', tone: 'mute' } };
export const ACTION_LABEL = (a: string) => ({
    'asset.create': 'Ghi tăng tài sản', 'asset.update': 'Sửa hồ sơ tài sản', 'asset.delete': 'Xóa tài sản', 'asset.assign': 'Cấp phát', 'asset.transfer': 'Điều chuyển',
    'asset.return': 'Thu hồi', 'asset.status': 'Đổi trạng thái', 'maintenance.create': 'Tạo phiếu bảo trì', 'maintenance.start': 'Bắt đầu bảo trì',
    'maintenance.complete': 'Hoàn tất bảo trì', 'maintenance.cancel': 'Hủy phiếu bảo trì', 'maintenance.update': 'Sửa phiếu bảo trì', 'stockdoc.create': 'Lập phiếu kho',
    'stockdoc.post': 'Ghi sổ phiếu kho', 'stockdoc.cancel': 'Hủy phiếu kho', 'stockdoc.update': 'Sửa phiếu kho', 'stockdoc.delete': 'Xóa phiếu kho',
    'depreciation.run': 'Trích khấu hao', 'depreciation.undo': 'Hoàn tác khấu hao', 'stocktake.create': 'Lập đợt kiểm kê', 'stocktake.close': 'Chốt kiểm kê',
    'request.create': 'Lập đề xuất mua sắm', 'request.submit': 'Trình BGH', 'request.cancel': 'Hủy đề xuất', 'request.purchased': 'Ghi nhận đã mua',
    'disposal.create': 'Lập hồ sơ thanh lý', 'disposal.execute': 'Ghi giảm tài sản', 'disposal.cancel': 'Hủy thanh lý',
} as Record<string, string>)[a] || a;