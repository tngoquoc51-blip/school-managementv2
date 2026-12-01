export const DAY: Record<number, string> = { 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4', 5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7' };
export const REQ_KIND: Record<string, string> = { swap: 'Đổi tiết', makeup: 'Dạy bù', absent: 'Báo vắng', room: 'Đổi phòng' };
export const REQ_STATUS: Record<string, { label: string; tone: string }> = {
    pending: { label: 'Chờ duyệt', tone: 'amber' }, approved: { label: 'Đã duyệt', tone: 'green' },
    rejected: { label: 'Từ chối', tone: 'red' }, cancelled: { label: 'Đã hủy', tone: 'gray' },
};

const HEX: Record<string, string> = {
    indigo: '#6366f1', sky: '#0ea5e9', emerald: '#10b981', amber: '#f59e0b', rose: '#f43f5e', violet: '#8b5cf6', teal: '#14b8a6', orange: '#f97316',
    cyan: '#06b6d4', blue: '#3b82f6', green: '#22c55e', red: '#ef4444', pink: '#ec4899', purple: '#a855f7', lime: '#84cc16', slate: '#64748b', fuchsia: '#d946ef', yellow: '#eab308',
};
export const subjColor = (c?: string | null) => HEX[c || ''] || '#6366f1';
/** Style cho ô tiết học theo màu môn (đọc tốt cả chế độ sáng / tối). */
export const cellStyle = (c?: string | null) => {
    const h = subjColor(c);
    return { background: `color-mix(in srgb, ${h} 16%, var(--ex-card, #fff))`, borderLeft: `4px solid ${h}` } as const;
};
export const key = (d: number, p: number) => `${d}-${p}`;