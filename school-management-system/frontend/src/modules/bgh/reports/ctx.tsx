'use client';

import { createContext, useContext } from 'react';
import type { Lookups, Me } from './types';
import type { Scope } from './api';

export interface BghCtx {
    me: Me; lk: Lookups; yearId: number; semester: number; scope: Scope; setYearId: (id: number) => void; setSemester: (s: number) => void;
    tick: number; reload: () => void; goTab: (tab: string) => void;
    openStudent: (id: number) => void; openClass: (id: number) => void; openTeacher: (id: number) => void;
    openWatch: (studentId: number, presetCat?: string) => void; openNotify: (classId: number, preset?: { title?: string; message?: string }) => void;
}
export const Ctx = createContext<BghCtx | null>(null);
export function useBgh(): BghCtx {
    const c = useContext(Ctx);
    if (!c) throw new Error('useBgh phải nằm trong BghReportsApp');
    return c;
}