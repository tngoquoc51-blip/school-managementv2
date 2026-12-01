'use client';

import { createContext, useContext } from 'react';
import type { Lookups, Me } from './types';

export interface AccCtx {
    me: Me; lk: Lookups; yearId: number; setYearId: (id: number) => void; tick: number; reload: () => void; reloadAll: () => Promise<void>;
    goTab: (tab: string, filter?: string) => void; tabFilter: { tab: string; value: string } | null;
    openStudent: (id: number) => void; openInvoice: (id: number) => void; collect: (invoiceId?: number) => void; remind: (ids: number[]) => void;
}
export const Ctx = createContext<AccCtx | null>(null);
export function useAcc(): AccCtx {
    const c = useContext(Ctx);
    if (!c) throw new Error('useAcc phải nằm trong AccApp');
    return c;
}