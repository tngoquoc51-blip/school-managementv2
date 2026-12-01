'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import s from './students.module.css';
import { Icon, type IconName } from './ui';

type Kind = 'success' | 'error' | 'info' | 'warn';

interface Toast {
    id: number;
    kind: Kind;
    title: string;
    text?: string;
}

interface ConfirmOpts {
    title: string;
    text?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
}

interface Api {
    success: (text: string, title?: string) => void;
    error: (text: string, title?: string) => void;
    info: (text: string, title?: string) => void;
    warn: (text: string, title?: string) => void;
    confirm: (o: ConfirmOpts) => Promise<boolean>;
}

const Ctx = createContext<Api | null>(null);

const ICON: Record<Kind, IconName> = { success: 'check', error: 'xmark', info: 'info', warn: 'alert' };
const TITLE: Record<Kind, string> = { success: 'Thành công', error: 'Có lỗi', info: 'Thông báo', warn: 'Lưu ý' };
const LIFE = 4800;

export function NotifyProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [ask, setAsk] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
    const seq = useRef(0);

    const drop = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

    const push = useCallback((kind: Kind, text: string, title?: string) => {
        const id = ++seq.current;
        setToasts((t) => [...t.slice(-3), { id, kind, title: title || TITLE[kind], text }]);
        window.setTimeout(() => drop(id), kind === 'error' ? LIFE + 2500 : LIFE);
    }, [drop]);

    const api = useMemo<Api>(() => ({
        success: (t, ti) => push('success', t, ti),
        error: (t, ti) => push('error', t, ti),
        info: (t, ti) => push('info', t, ti),
        warn: (t, ti) => push('warn', t, ti),
        confirm: (o) => new Promise<boolean>((resolve) => setAsk({ ...o, resolve })),
    }), [push]);

    const close = (v: boolean) => {
        ask?.resolve(v);
        setAsk(null);
    };

    useEffect(() => {
        if (!ask) return;
        const k = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { e.stopPropagation(); ask.resolve(false); setAsk(null); }
        };
        window.addEventListener('keydown', k, true);
        return () => window.removeEventListener('keydown', k, true);
    }, [ask]);

    return (
        <Ctx.Provider value={api}>
            {children}

            <div className={s.toasts} aria-live="polite">
                {toasts.map((t) => (
                    <div key={t.id} className={`${s.toast} ${s['k_' + t.kind]}`} role={t.kind === 'error' ? 'alert' : 'status'}>
                        <span className={s.toastIcon}><Icon name={ICON[t.kind]} size={18} /></span>
                        <div className={s.toastBody}>
                            <b>{t.title}</b>
                            {t.text && <p>{t.text}</p>}
                        </div>
                        <button type="button" className={s.toastX} onClick={() => drop(t.id)} aria-label="Đóng thông báo"><Icon name="close" size={14} /></button>
                        <i className={s.toastBar} style={{ animationDuration: `${t.kind === 'error' ? LIFE + 2500 : LIFE}ms` }} />
                    </div>
                ))}
            </div>

            {ask && (
                <div className={s.modalBg} onMouseDown={(e) => e.target === e.currentTarget && close(false)}>
                    <div className={`${s.modal} ${s.confirm}`} style={{ maxWidth: 420 }} role="alertdialog" aria-modal="true" aria-label={ask.title}>
                        <div className={`${s.confirmIcon} ${ask.danger ? s.confirmDanger : ''}`}><Icon name={ask.danger ? 'alert' : 'info'} size={26} /></div>
                        <h3>{ask.title}</h3>
                        {ask.text && <p>{ask.text}</p>}
                        <div className={s.confirmBtns}>
                            <button type="button" className={s.btnGhost} onClick={() => close(false)}>{ask.cancelLabel || 'Hủy'}</button>
                            <button type="button" className={ask.danger ? s.btnDanger : s.btnPrimary} onClick={() => close(true)} autoFocus>
                                {ask.confirmLabel || 'Đồng ý'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </Ctx.Provider>
    );
}

export function useNotify(): Api {
    const c = useContext(Ctx);
    if (!c) throw new Error('useNotify phải nằm trong <NotifyProvider>');
    return c;
}