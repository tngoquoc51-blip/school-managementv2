'use client';

import { createContext, useContext } from 'react';
import type { Lookups, Me } from './types';

export interface PayCtx {
    me: Me; lk: Lookups; month: string; setMonth: (m: string) => void; yearId: number; setYearId: (id: number) => void; tick: number; reload: () => void; reloadAll: () => Promise<void>;
    goTab: (tab: string, filter?: string) => void; tabFilter: { tab: string; value: string } | null; openSlip: (id: number) => void; openStaff: (teacherId: number) => void;
}
export const Ctx = createContext<PayCtx | null>(null);
export function usePay(): PayCtx {
    const c = useContext(Ctx);
    if (!c) throw new Error('usePay phải nằm trong PayApp');
    return c;
}