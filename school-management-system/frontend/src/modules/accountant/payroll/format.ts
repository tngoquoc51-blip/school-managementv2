import type { PStatus, Tone } from './types';

export { fmtD, fmtDT, num, pct, short, vnd } from '@/modules/accountant/dashboard/format';

/** "2026-11" → "11/2026" */
export const monthLabel = (ym: string) => (ym && ym.length === 7 ? `${ym.slice(5, 7)}/${ym.slice(0, 4)}` : ym);
export const curMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

export const PSTATUS: Record<PStatus, { label: string; tone: Tone; step: number }> = {
    draft: { label: 'Nháp', tone: 'mute', step: 0 }, calculated: { label: 'Đã tính', tone: 'info', step: 1 }, approved: { label: 'Đã duyệt', tone: 'warn', step: 2 }, paid: { label: 'Đã chi', tone: 'ok', step: 3 },
};
export const STEPS = ['Tạo kỳ lương', 'Tính lương', 'Hiệu trưởng duyệt', 'Chi lương'];
export const KIND_LABEL: Record<string, string> = { fixed: 'Số tiền cố định (đồng)', coef: 'Hệ số × lương cơ sở', percent: '% của lương + chức vụ' };
export const METHOD: Record<string, string> = { bank_transfer: 'Chuyển khoản', cash: 'Tiền mặt' };
export const BANKS = ['Vietcombank', 'VietinBank', 'BIDV', 'Agribank', 'Techcombank', 'MB Bank', 'ACB', 'VPBank', 'Sacombank', 'TPBank', 'SHB', 'HDBank'];
export const ROLE_LABEL: Record<string, string> = { accountant: 'Kế toán', principal: 'Hiệu trưởng', vice_principal: 'Phó hiệu trưởng', super_admin: 'Quản trị hệ thống' };