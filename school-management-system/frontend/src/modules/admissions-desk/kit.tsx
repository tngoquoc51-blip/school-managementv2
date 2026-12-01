'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AD_CSS } from './adCss';

/* ---------------- Icon ---------------- */
const P: Record<string, string> = {
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
    phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
    mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6',
    check: 'M20 6 9 17l-5-5',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
    alert: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    plus: 'M12 5v14M5 12h14',
    refresh: 'M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    x: 'M18 6 6 18M6 6l12 12',
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    trash: 'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
    star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
    chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    board: 'M3 3h7v18H3zM14 3h7v10h-7z',
    arrow: 'M5 12h14M12 5l7 7-7 7',
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
    send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
    calendar: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 2v4M8 2v4M3 10h18',
    school: 'M2 9l10-5 10 5-10 5zM6 11.5V17c0 1.5 3 3 6 3s6-1.5 6-3v-5.5',
    trend: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
    copy: 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
    link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
    flag: 'M4 22V4M4 4h13l-2 4 2 4H4',
    user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    doc: 'M9 12h6M9 16h6M9 8h2M7 3h7l5 5v13H7z',
};
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={name === 'star' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={P[name] || P.file} />
        </svg>
    );
}

/* ---------------- Toast ---------------- */
interface T { id: number; kind: 'success' | 'error' | 'info'; title: string; text?: string }
interface Api { success: (t: string, x?: string) => void; error: (t: string, x?: string) => void; info: (t: string, x?: string) => void }
const ToastCtx = createContext<Api | null>(null);
export function useToast(): Api {
    const c = useContext(ToastCtx);
    return (c as Api | null) || { success: () => {}, error: () => {}, info: () => {} };
}
function ToastProvider({ children }: { children: ReactNode }) {
    const [list, setList] = useState<T[]>([]);
    const n = useRef(0);
    const push = useCallback((kind: T['kind'], title: string, text?: string) => {
        const id = ++n.current;
        setList((l) => [...l.slice(-3), { id, kind, title, text }]);
        setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 4200);
    }, []);
    const api: Api = { success: (t, x) => push('success', t, x), error: (t, x) => push('error', t, x), info: (t, x) => push('info', t, x) };
    return (
        <ToastCtx.Provider value={api}>
            {children}
            {typeof document !== 'undefined' && createPortal(
                <div className="ad-root"><div className="ad-toasts">{list.map((t) => (
                    <div key={t.id} className={`ad-toast ${t.kind}`}><Icon name={t.kind === 'error' ? 'alert' : 'check'} /><div><b>{t.title}</b>{t.text && <span>{t.text}</span>}</div></div>
                ))}</div></div>, document.body)}
        </ToastCtx.Provider>
    );
}

/** Khung bọc trang tuyển sinh: nạp CSS riêng + hộp thông báo. */
export function AdFrame({ children }: { children: ReactNode }) {
    const [ready, setReady] = useState(false);
    useEffect(() => setReady(true), []);
    if (!ready) return null;
    return (
        <div className="ad-root">
            <style dangerouslySetInnerHTML={{ __html: AD_CSS }} />
            <ToastProvider><div className="ad-wrap">{children}</div></ToastProvider>
        </div>
    );
}

/* ---------------- UI nhỏ ---------------- */
export const Spinner = () => <span className="ad-spin" />;
export function Skeleton({ h = 18, w = '100%', style }: { h?: number; w?: number | string; style?: React.CSSProperties }) {
    return <div className="ad-skel" style={{ height: h, width: w, ...style }} />;
}
export function Empty({ icon = 'file', title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) {
    return (
        <div className="ad-empty"><Icon name={icon} size={40} /><div className="ad-strong" style={{ color: 'var(--text)', fontSize: 17 }}>{title}</div>{text && <div>{text}</div>}{action && <div style={{ marginTop: 10 }}>{action}</div>}</div>
    );
}
export function Field({ label, error, children, hint }: { label: string; error?: string; children: ReactNode; hint?: string }) {
    return <div className="ad-field"><label>{label}</label>{children}{hint && <span className="ad-muted ad-small">{hint}</span>}{error && <span className="err">{error}</span>}</div>;
}
export function Modal({ title, onClose, children, footer, size, drawer }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'lg' | 'xl'; drawer?: boolean }) {
    useEffect(() => {
        const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', h);
        return () => document.removeEventListener('keydown', h);
    }, [onClose]);
    return createPortal(
        <div className="ad-root"><div className={`ad-ov ${drawer ? 'drawer' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className={`ad-modal ${size || ''}`} role="dialog" aria-modal="true">
                <div className="ad-mh"><h3>{title}</h3><button className="ad-ibtn" onClick={onClose} aria-label="Đóng"><Icon name="x" /></button></div>
                <div className="ad-mb">{children}</div>
                {footer && <div className="ad-mf">{footer}</div>}
            </div>
        </div></div>, document.body);
}
export function StatusChip({ s, label }: { s: string; label: string }) { return <span className={`ad-chip ${s}`}>{label}</span>; }
export function Pager({ m, onPage }: { m: { total: number; page: number; per_page: number; last_page: number }; onPage: (p: number) => void }) {
    if (m.total <= 0) return null;
    return (
        <div className="ad-pager">
            <span>Hiển thị {(m.page - 1) * m.per_page + 1}–{Math.min(m.page * m.per_page, m.total)} / {m.total} hồ sơ</span>
            <div className="ad-pages">
                <button disabled={m.page <= 1} onClick={() => onPage(m.page - 1)}>‹</button><button className="on">{m.page} / {m.last_page}</button><button disabled={m.page >= m.last_page} onClick={() => onPage(m.page + 1)}>›</button>
            </div>
        </div>
    );
}