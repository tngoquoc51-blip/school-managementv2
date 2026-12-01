'use client';

import { createContext, useContext } from 'react';
import type { NoticeMeta, Prefill, TabKey } from '../_lib/types';

export interface Hub {
    meta: NoticeMeta;
    version: number;
    bump: () => void;
    goTab: (t: TabKey) => void;
    openNotice: (id: number) => void;
    openRoster: (classId: number, noticeId?: number) => void;
    /** Mở màn hình soạn (có thể điền sẵn hoặc sửa một thông báo đã có) */
    compose: (prefill?: Prefill, editId?: number) => void;
    /** Mở khung tin nhanh nội bộ */
    quick: (preset?: { audience?: string; title?: string; body?: string }) => void;
}
export const HubCtx = createContext<Hub | null>(null);
export const useHub = () => {
    const c = useContext(HubCtx);
    if (!c) throw new Error('HubCtx chưa được cung cấp');
    return c;
};