'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

type Kind = 'success' | 'error' | 'info' | 'warn';
type Item = { id: number; kind: Kind; title: string; text?: string };

type Api = {
    success: (title: string, text?: string) => void;
    error: (title: string, text?: string) => void;
    info: (title: string, text?: string) => void;
    warn: (title: string, text?: string) => void;
};

const Ctx = createContext<Api | null>(null);

const ICON: Record<Kind, string> = { success: '✓', error: '✕', info: 'i', warn: '!' };

export function ToastProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<Item[]>([]);
    const seq = useRef(0);

    const remove = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);

    const push = useCallback(
        (kind: Kind, title: string, text?: string) => {
            const id = ++seq.current;
            setItems((l) => [...l.slice(-3), { id, kind, title, text }]);
            window.setTimeout(() => remove(id), kind === 'error' ? 7000 : 4200);
        },
        [remove],
    );

    const api = useMemo<Api>(
        () => ({
            success: (t, x) => push('success', t, x),
            error: (t, x) => push('error', t, x),
            info: (t, x) => push('info', t, x),
            warn: (t, x) => push('warn', t, x),
        }),
        [push],
    );

    return (
        <Ctx.Provider value={api}>
            {children}
            <div className="hrs-toasts" role="status" aria-live="polite">
                {items.map((t) => (
                    <div key={t.id} className={`hrs-toast hrs-toast--${t.kind}`}>
                        <span className="hrs-toast__icon">{ICON[t.kind]}</span>
                        <div className="hrs-toast__body">
                            <strong>{t.title}</strong>
                            {t.text && <p>{t.text}</p>}
                        </div>
                        <button className="hrs-toast__x" onClick={() => remove(t.id)} aria-label="Đóng">×</button>
                    </div>
                ))}
            </div>
        </Ctx.Provider>
    );
}

export function useToast(): Api {
    const v = useContext(Ctx);
    if (!v) throw new Error('useToast phải nằm trong <ToastProvider>');
    return v;
}

export function ConfirmModal({
                                 title, text, confirmLabel = 'Xác nhận', danger, busy, onConfirm, onCancel,
                             }: {
    title: string;
    text: string;
    confirmLabel?: string;
    danger?: boolean;
    busy?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}) {
    return (
        <div className="hrs-modal-bg" onClick={onCancel}>
            <div className="hrs-modal hrs-modal--sm" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <h3>{title}</h3>
                <p className="hrs-muted">{text}</p>
                <div className="hrs-modal__foot">
                    <button className="hrs-btn" onClick={onCancel} disabled={busy}>Hủy</button>
                    <button className={`hrs-btn ${danger ? 'hrs-btn--danger' : 'hrs-btn--primary'}`} onClick={onConfirm} disabled={busy}>
                        {busy ? 'Đang xử lý…' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}