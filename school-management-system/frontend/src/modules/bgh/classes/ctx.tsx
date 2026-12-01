'use client';
import { createContext, useContext } from 'react';
import type { ClassRow, Meta } from './types';

export type TabId = 'overview' | 'classes' | 'homeroom' | 'transfers' | 'notes' | 'settings' | 'logs';
export type DetailTab = 'overview' | 'students' | 'teaching' | 'academic' | 'conduct' | 'notes';
export interface Preset { nonce: number; filters: Record<string, string | boolean> }
export interface Scope { year_id: number; semester: number; days: number }

export interface BcCtx {
    meta: Meta;
    scope: Scope;
    classes: ClassRow[];            // toàn bộ lớp của năm học đang xem (kèm chỉ số)
    tick: number;
    refresh: () => void;
    openClass: (id: number, tab?: DetailTab) => void;
    go: (tab: TabId, filters?: Record<string, string | boolean>) => void;
    preset: Preset | null;
    isPrincipal: boolean;           // Hiệu trưởng / Quản trị: xóa lớp, đổi ngưỡng cảnh báo
    openCreate: () => void;
}

const Ctx = createContext<BcCtx | null>(null);
export const BcProvider = Ctx.Provider;
export function useBc(): BcCtx {
    const v = useContext(Ctx);
    if (!v) throw new Error('useBc phải nằm trong BcProvider');
    return v;
}