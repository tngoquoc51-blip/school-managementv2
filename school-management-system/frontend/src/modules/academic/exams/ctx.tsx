
'use client';

import { createContext, useContext } from 'react';
import type { Lookups, Me, Period } from './types';

export interface ExCtx {
    me: Me; lk: Lookups; yearId: number; setYearId: (id: number) => void; periods: Period[]; period: Period | null; setPeriodId: (id: number) => void;
    tick: number; reload: () => void; goTab: (tab: string) => void;
}
export const Ctx = createContext<ExCtx | null>(null);
export function useEx(): ExCtx {
    const c = useContext(Ctx);
    if (!c) throw new Error('useEx phải nằm trong ExamApp');
    return c;
}