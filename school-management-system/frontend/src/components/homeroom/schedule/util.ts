import type { CSSProperties } from 'react';
import type { AttStatus, TtRequest } from './types';

/** Tên màu trong sm_subjects.color -> [nền nhạt, màu nhấn]. */
const PALETTE: Record<string, [string, string]> = {
    blue: ['#e8f0ff', '#2f6fed'],
    sky: ['#e4f6fd', '#0ea5e9'],
    cyan: ['#e0f7fa', '#0891b2'],
    teal: ['#def7f1', '#0d9488'],
    emerald: ['#e1f8ec', '#10b981'],
    green: ['#e8f7e4', '#22a447'],
    lime: ['#f0f9dc', '#65a30d'],
    yellow: ['#fff7d6', '#ca9a04'],
    amber: ['#fff1d6', '#f59e0b'],
    orange: ['#ffe9d9', '#ea6a12'],
    red: ['#ffe4e4', '#dc3545'],
    rose: ['#ffe4ec', '#e11d63'],
    pink: ['#fde4f3', '#db2777'],
    fuchsia: ['#f8e4fd', '#c026d3'],
    purple: ['#f0e6ff', '#8b5cf6'],
    violet: ['#ece8ff', '#6d4aed'],
    indigo: ['#e6e9ff', '#4f46e5'],
    slate: ['#eaeef4', '#64748b'],
    stone: ['#efeeea', '#78716c'],
};

export function colorVars(name?: string | null): CSSProperties {
    const [bg, fg] = PALETTE[name || ''] || PALETTE.indigo;
    return { ['--c' as string]: bg, ['--cb' as string]: fg } as CSSProperties;
}

export const ATT_LABEL: Record<AttStatus, string> = {
    present: 'Có mặt',
    late: 'Đi muộn',
    excused: 'Vắng có phép',
    unexcused: 'Vắng không phép',
};

export const KIND_LABEL: Record<TtRequest['kind'], string> = {
    swap: 'Đổi tiết',
    makeup: 'Dạy bù',
    room: 'Đổi phòng',
    absent: 'Báo vắng',
};

export const STATUS_LABEL: Record<TtRequest['status'], string> = {
    pending: 'Chờ duyệt',
    approved: 'Đã duyệt',
    rejected: 'Từ chối',
    cancelled: 'Đã hủy',
};

export const OFFICER_LABEL: Record<string, string> = {
    monitor: 'Lớp trưởng',
    deputy_study: 'Lớp phó học tập',
    deputy_labor: 'Lớp phó lao động',
    deputy_culture: 'Lớp phó văn thể',
    secretary: 'Bí thư',
    treasurer: 'Thủ quỹ',
};

export const AUDIT_LABEL: Record<string, string> = {
    set: 'Xếp tiết', clear: 'Xóa tiết', move: 'Chuyển tiết', swap: 'Đổi tiết',
    autofill: 'Xếp tự động', lock: 'Khóa TKB', unlock: 'Mở khóa TKB', publish: 'Công bố', review: 'Duyệt yêu cầu',
};

export const WEEKDAY_SHORT: Record<number, string> = { 2: 'T2', 3: 'T3', 4: 'T4', 5: 'T5', 6: 'T6', 7: 'T7' };

/** 2026-12-04 -> 04/12 */
export const dm = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');
/** 2026-12-04 -> 04/12/2026 */
export const dmy = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

export function isoToday(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Thứ (2..7, 8 = CN) của một ngày ISO. */
export function weekdayOf(iso: string): number {
    const d = new Date(iso + 'T00:00:00');
    const w = d.getDay(); // 0 = CN
    return w === 0 ? 8 : w + 1;
}

export function initials(name: string): string {
    const parts = name.trim().split(/\s+/);
    return (parts[parts.length - 1]?.[0] || '?').toUpperCase();
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const blob = new Blob(['\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
}