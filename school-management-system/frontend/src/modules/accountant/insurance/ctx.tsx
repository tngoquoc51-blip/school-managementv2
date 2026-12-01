'use client';
import { createContext, useContext } from 'react';
import type { Campaign, ClassRow, Meta } from './types';

export type TabId = 'overview' | 'campaigns' | 'enrollments' | 'payments' | 'submissions' | 'cards' | 'settings' | 'logs';

export interface Preset { nonce: number; filters: Record<string, string | boolean> }

export interface BhCtx {
    meta: Meta;
    campaign: Campaign | null;       // đợt đang xem
    campaigns: Campaign[];
    classes: ClassRow[];
    tick: number;                     // đổi giá trị -> các tab tự tải lại
    refresh: () => void;
    reloadCampaigns: () => Promise<void>;
    reloadMeta: () => Promise<void>;
    selectCampaign: (id: number) => void;
    go: (tab: TabId, filters?: Record<string, string | boolean>) => void;
    preset: Preset | null;
    canWrite: boolean;
    openRemind: () => void;
}

const Ctx = createContext<BhCtx | null>(null);
export const BhProvider = Ctx.Provider;
export function useBh(): BhCtx {
    const v = useContext(Ctx);
    if (!v) throw new Error('useBh phải nằm trong BhProvider');
    return v;
}