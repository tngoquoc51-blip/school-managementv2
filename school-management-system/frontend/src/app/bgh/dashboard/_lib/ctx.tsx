'use client';

import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

export type Toast = { id: number; kind: 'ok' | 'err' | 'info'; text: string };

type Ctx = {
    year: number | null; setYear: (y: number) => void;
    semester: number | null; setSemester: (s: number) => void;
    q: { year?: number; semester?: number };
    toast: (text: string, kind?: Toast['kind']) => void;
    toasts: Toast[];
    openStudent: (id: number | null) => void; studentId: number | null;
    openTeacher: (id: number | null) => void; teacherId: number | null;
    openSearch: () => void; searchOpen: boolean; closeSearch: () => void;
};

const C = createContext<Ctx | null>(null);
export const useDash = () => { const c = useContext(C); if (!c) throw new Error('DashProvider'); return c; };

export function DashProvider({ children }: { children: React.ReactNode }) {
    const [year, setYear] = useState<number | null>(null);
    const [semester, setSemester] = useState<number | null>(null);
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [studentId, openStudent] = useState<number | null>(null);
    const [teacherId, openTeacher] = useState<number | null>(null);
    const [searchOpen, setSearchOpen] = useState(false);
    const seq = useRef(0);

    const toast = useCallback((text: string, kind: Toast['kind'] = 'ok') => {
        const id = ++seq.current;
        setToasts((t) => [...t, { id, kind, text }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
    }, []);

    const value = useMemo<Ctx>(() => ({
        year, setYear, semester, setSemester,
        q: { ...(year ? { year } : {}), ...(semester ? { semester } : {}) },
        toast, toasts, openStudent, studentId, openTeacher, teacherId,
        openSearch: () => setSearchOpen(true), closeSearch: () => setSearchOpen(false), searchOpen,
    }), [year, semester, toasts, studentId, teacherId, searchOpen, toast]);

    return <C.Provider value={value}>{children}</C.Provider>;
}