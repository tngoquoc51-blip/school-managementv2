'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { hue, initials } from './lib';

export type Notify = (kind: 'ok' | 'err' | 'info' | 'warn', title: string, text?: string) => void;
const Ctx = createContext<Notify>(() => {});
export const useNotify = () => useContext(Ctx);

export function NotifyProvider({ children }: { children: ReactNode }) {
    const [list, setList] = useState<{ id: number; kind: string; title: string; text?: string }[]>([]);
    const push = useCallback<Notify>((kind, title, text) => {
        const id = Date.now() + Math.random();
        setList((l) => [...l, { id, kind, title, text }]);
        setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 5200);
    }, []);
    return (
        <Ctx.Provider value={push}>
            {children}
            <div className="ct-toasts" aria-live="polite">{list.map((t) => <div key={t.id} className={`ct-toast ${t.kind}`}><b>{t.title}</b>{t.text && <span>{t.text}</span>}</div>)}</div>
        </Ctx.Provider>
    );
}

function useEsc(open: boolean, onClose: () => void) {
    useEffect(() => {
        if (!open) return;
        const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', f);
        return () => window.removeEventListener('keydown', f);
    }, [open, onClose]);
}

export function CtModal({ open, onClose, title, subtitle, footer, children }: { open: boolean; onClose: () => void; title: string; subtitle?: string; footer?: ReactNode; children: ReactNode }) {
    useEsc(open, onClose);
    if (!open) return null;
    return (
        <div className="ct-ov" onMouseDown={onClose}>
            <div className="ct-modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
                <div className="ct-mh"><div><h3>{title}</h3>{subtitle && <small>{subtitle}</small>}</div><button className="ex-ibtn" onClick={onClose} aria-label="Đóng">✕</button></div>
                <div className="ct-mb">{children}</div>
                {footer && <div className="ct-mf">{footer}</div>}
            </div>
        </div>
    );
}

/** Ngăn kéo chi tiết bên phải (toàn chiều cao). */
export function Drawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
    useEsc(open, onClose);
    if (!open) return null;
    return <div className="ct-ov drawer" onMouseDown={onClose}><aside className="ct-drawer" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>{children}</aside></div>;
}

export const Av = ({ name, size = 40 }: { name?: string; size?: number }) => (
    <span className="ct-av" style={{ width: size, height: size, background: `hsl(${hue(name)} 62% 46%)`, fontSize: size * 0.38 }}>{initials(name)}</span>
);