'use client';

import { createContext, useContext } from 'react';
import type { FlatItem, Overview } from './types';

export interface Ctx {
    ov: Overview;
    /** Đồng hồ theo giờ máy chủ (ms) — cập nhật mỗi giây. */
    nowMs: number;
    reload: () => Promise<void>;
    openItem: (i: FlatItem) => void;
    goTab: (t: string, periodId?: number) => void;
    focusPeriod: number | null;
    /** Đường dẫn trang Lịch học (cùng cấp) để liên kết nhanh. */
    scheduleHref: string;
}
const C = createContext<Ctx | null>(null);
export const Provider = C.Provider;
export function useCtx(): Ctx {
    const v = useContext(C);
    if (!v) throw new Error('Thiếu ngữ cảnh Lịch thi');
    return v;
}