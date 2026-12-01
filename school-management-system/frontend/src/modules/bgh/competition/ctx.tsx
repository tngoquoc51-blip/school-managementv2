'use client';

import { createContext, useContext } from 'react';
import type { Criterion, Lookups, Me, Period } from './types';

export interface EntryPrefill { class_ids?: number[]; criterion_id?: number }

export interface CpCtx {
    me: Me; lk: Lookups;
    periodId: number; period: Period | undefined;
    setPeriodId: (id: number) => void;
    tick: number;
    /** Tải lại dữ liệu của tab đang xem */
    reload: () => void;
    /** Tải lại danh mục (kỳ, tiêu chí) rồi tải lại tab */
    reloadAll: () => Promise<void>;
    goTab: (t: string) => void;
    openClass: (id: number) => void;
    newEntry: (prefill?: EntryPrefill) => void;
    editEntry: (e: { id: number; class_id: number; class_name: string; criterion_id: number; points: number; event_date: string; note: string | null }) => void;
    editPeriod: (p?: Period) => void;
    editCriterion: (k?: Criterion) => void;
    newAward: (class_id?: number) => void;
}
export const Ctx = createContext<CpCtx>(null as unknown as CpCtx);
export const useCp = () => useContext(Ctx);