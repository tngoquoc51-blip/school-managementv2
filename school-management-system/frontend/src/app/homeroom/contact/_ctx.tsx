'use client';
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

export type ModalReq = { kind: 'log' | 'appt' | 'msg'; student_id?: number; template?: string; topic?: string };
type Ctx = {
    classId: number | null; setClassId: (n: number | null) => void; q: { class_id?: number };
    toast: (t: string, k?: 'ok' | 'err') => void; toasts: { id: number; t: string; k: 'ok' | 'err' }[];
    studentId: number | null; openStudent: (id: number | null) => void;
    modal: ModalReq | null; openModal: (m: ModalReq | null) => void;
    version: number; bump: () => void;
};
const C = createContext<Ctx | null>(null);
export const useHc2 = () => { const c = useContext(C); if (!c) throw new Error('ContactProvider'); return c; };

export function ContactProvider({ children }: { children: React.ReactNode }) {
    const [classId, setClassId] = useState<number | null>(null);
    const [toasts, setToasts] = useState<Ctx['toasts']>([]); const seq = useRef(0);
    const [studentId, openStudent] = useState<number | null>(null);
    const [modal, openModal] = useState<ModalReq | null>(null);
    const [version, setVersion] = useState(0);
    const toast = useCallback((t: string, k: 'ok' | 'err' = 'ok') => { const id = ++seq.current; setToasts((x) => [...x, { id, t, k }]); setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 4200); }, []);
    const v = useMemo<Ctx>(() => ({ classId, setClassId, q: classId ? { class_id: classId } : {}, toast, toasts, studentId, openStudent, modal, openModal, version, bump: () => setVersion((n) => n + 1) }), [classId, toasts, studentId, modal, version, toast]);
    return <C.Provider value={v}>{children}</C.Provider>;
}