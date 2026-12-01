'use client';

import type { Meta, RStatus } from '../types';

export const vnd = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${Math.round(n).toLocaleString('vi-VN')} đ`);
export const vndShort = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} tỷ` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} tr` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

export const STATUS_CLASS: Record<RStatus, string> = { draft: '', pending: 'gold', approved: 'info', paid: 'ok', rejected: 'bad', cancelled: '' };
export const STATUS_COLOR: Record<RStatus, string> = { draft: 'var(--ink-3)', pending: 'var(--gold)', approved: 'var(--info)', paid: 'var(--ok)', rejected: 'var(--danger)', cancelled: 'var(--ink-3)' };

export function StatusBadge({ meta, status }: { meta: Meta; status: RStatus }) {
    return <span className={`emu-badge ${STATUS_CLASS[status]}`}>{meta.statuses[status] ?? status}</span>;
}

export const ACTION_LABEL: Record<string, string> = { create: 'Lập phiếu', submit: 'Gửi duyệt', approve: 'Duyệt chi', reject: 'Từ chối', pay: 'Chi tiền', cancel: 'Hủy phiếu', edit: 'Chỉnh sửa' };