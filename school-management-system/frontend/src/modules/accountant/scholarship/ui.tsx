'use client';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/* ------------------------------ icons ------------------------------ */
const P: Record<string, string> = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    alert: 'M12 3l10 18H2L12 3zM12 10v5M12 18h.01',
    star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z',
    scale: 'M12 3v18M5 7h14M5 7l-3 7a3 3 0 006 0L5 7zm14 0l-3 7a3 3 0 006 0l-3-7z',
    user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
    gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 .5-1.5-1L15 4h-4l-.5 2.5-1.5 1L7 7 5 11l2 1v2l-2 1 2 4 2-.5 1.5 1L11 20h4l.5-2.5 1.5-1 2 .5 2-4-2-1v-2z',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    bell: 'M6 9a6 6 0 1112 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 004 0',
    plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-10',
    search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5', back: 'M15 6l-6 6 6 6',
    download: 'M12 4v11m0 0l-4-4m4 4l4-4M4 20h16', inbox: 'M3 13l3-8h12l3 8v6H3v-6zm0 0h5l1 3h6l1-3h5',
    clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 8h.01',
    ok: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 12l3 3 5-6', err: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9 9l6 6M15 9l-6 6',
    file: 'M7 3h7l5 5v13H7V3zM14 3v5h5', edit: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z', chat: 'M4 5h16v11H9l-5 4V5z',
    bookmark: 'M6 3h12v18l-6-4-6 4V3z',
    ext: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
    filter: 'M3 5h18l-7 8v6l-4 2v-8L3 5z',
    flag: 'M5 21V4m0 0h11l-2 4 2 4H5',
    hash: 'M5 9h14M5 15h14M10 4L8 20M16 4l-2 16',
    lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
    pulse: 'M3 12h4l2-6 4 12 2-6h6',
    refresh: 'M20 11a8 8 0 10-2 6M20 4v7h-7',
    users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 4a4 4 0 010 7M22 21a7 7 0 00-4-6',
    wallet: 'M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM3 7l12-3v3M17 14h2',
};
export const Icon = ({ n, className = '' }: { n: keyof typeof P | string; className?: string }) => (
    <svg className={className} width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={P[n] ?? P.info} />
    </svg>
);

/* Render ra <body> để modal/drawer/toast phủ toàn màn hình, không bị layout cha cắt. */
export function Portal({ children }: { children: ReactNode }) {
    const [ok, setOk] = useState(false);
    useEffect(() => setOk(true), []);
    return ok ? createPortal(<div className="au-portal">{children}</div>, document.body) : null;
}

/* ------------------------- toast + confirm ------------------------- */
type ToastKind = 'success' | 'error' | 'warn' | 'info';
interface ToastItem { id: number; kind: ToastKind; title: string; text?: string; ms: number }
interface ConfirmOpts { title: string; text?: string; okLabel?: string; tone?: 'danger' | 'primary' | 'ok' }
interface Ctx {
    toast: (kind: ToastKind, title: string, text?: string) => void;
    confirm: (o: ConfirmOpts) => Promise<boolean>;
}
const UICtx = createContext<Ctx>({ toast: () => {}, confirm: async () => false });
export const useUI = () => useContext(UICtx);

export function UIProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);
    const [dlg, setDlg] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
    const seq = useRef(0);

    const toast = useCallback((kind: ToastKind, title: string, text?: string) => {
        const id = ++seq.current;
        const ms = kind === 'error' ? 6500 : 4000;
        setItems((s) => [...s.slice(-3), { id, kind, title, text, ms }]);
        setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), ms);
    }, []);
    const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setDlg({ ...o, resolve })), []);
    const icon = { success: 'ok', error: 'err', warn: 'alert', info: 'info' } as const;

    return (
        <UICtx.Provider value={{ toast, confirm }}>
            {children}
            <Portal><div className="au-toasts" role="status" aria-live="polite">
                {items.map((t) => (
                    <div key={t.id} className={`au-toast ${t.kind}`}>
                        <Icon n={icon[t.kind]} className="i" />
                        <div><b>{t.title}</b>{t.text && <p>{t.text}</p>}</div>
                        <i className="bar" style={{ animationDuration: `${t.ms}ms` }} />
                    </div>
                ))}
            </div></Portal>
            {dlg && (
                <Modal title={dlg.title} onClose={() => { dlg.resolve(false); setDlg(null); }}
                       footer={<>
                           <button className="au-btn" onClick={() => { dlg.resolve(false); setDlg(null); }}>Hủy</button>
                           <button className={`au-btn ${dlg.tone ?? 'primary'}`} onClick={() => { dlg.resolve(true); setDlg(null); }}>{dlg.okLabel ?? 'Xác nhận'}</button>
                       </>}>
                    {dlg.text && <p>{dlg.text}</p>}
                </Modal>
            )}
        </UICtx.Provider>
    );
}

/* --------------------------- modal / drawer --------------------------- */
export function Modal({ title, children, footer, onClose, wide }: { title: string; children: ReactNode; footer?: ReactNode; onClose: () => void; wide?: boolean }) {
    useEffect(() => {
        const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [onClose]);
    return (
        <Portal><div className="au-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className={`au-modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">
                <div className="au-modal-h"><h3>{title}</h3><button className="au-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button></div>
                <div className="au-modal-b">{children}</div>
                {footer && <div className="au-modal-f">{footer}</div>}
            </div>
        </div></Portal>
    );
}

export function Drawer({ title, sub, children, footer, onClose }: { title: string; sub?: ReactNode; children: ReactNode; footer?: ReactNode; onClose: () => void }) {
    useEffect(() => {
        const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [onClose]);
    return (
        <Portal>
            <div className="au-drawer-ov" onClick={onClose} />
            <aside className="au-drawer" role="dialog" aria-modal="true">
                <div className="au-modal-h"><div style={{ marginRight: 'auto' }}><h3>{title}</h3>{sub}</div><button className="au-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button></div>
                <div className="au-drawer-b">{children}</div>
                {footer && <div className="au-drawer-f">{footer}</div>}
            </aside>
        </Portal>
    );
}

/* ----------------------------- small bits ----------------------------- */
export const Badge = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={`au-badge ${tone}`}>{children}</span>;
export const Avatar = ({ name }: { name: string }) => <span className="au-avatar">{name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase()}</span>;

export const Empty = ({ icon = 'inbox', text }: { icon?: string; text: string }) => (
    <div className="au-empty"><Icon n={icon} /><p>{text}</p></div>
);
export const Skel = ({ h = 16, w = '100%' }: { h?: number; w?: number | string }) => <div className="au-skel" style={{ height: h, width: w }} />;
export const SkelRows = ({ n = 6 }: { n?: number }) => (
    <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>{Array.from({ length: n }).map((_, i) => <Skel key={i} h={22} />)}</div>
);

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
    <div className="au-field"><label>{label}</label>{children}{hint && <span className="hint">{hint}</span>}</div>
);

export function Pager({ page, last, total, onPage }: { page: number; last: number; total: number; onPage: (p: number) => void }) {
    return (
        <div className="au-pager">
            <span>{total} kết quả · Trang {page}/{Math.max(1, last)}</span>
            <div>
                <button className="au-btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Trước</button>
                <button className="au-btn sm" disabled={page >= last} onClick={() => onPage(page + 1)}>Sau</button>
            </div>
        </div>
    );
}

/* ------------------------------- charts ------------------------------- */
export function HBars({ rows, color = 'var(--brand)' }: { rows: { label: string; value: number; color?: string }[]; color?: string }) {
    const max = Math.max(1, ...rows.map((r) => r.value));
    if (!rows.length) return <Empty text="Chưa có dữ liệu" />;
    return (
        <div className="au-bars">
            {rows.map((r) => (
                <div className="au-bar" key={r.label}>
                    <span title={r.label}>{r.label}</span>
                    <div className="t"><i style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? color }} /></div>
                    <b>{r.value}</b>
                </div>
            ))}
        </div>
    );
}

export function Donut({ parts, size = 150 }: { parts: { label: string; value: number; color: string }[]; size?: number }) {
    const total = parts.reduce((a, b) => a + b.value, 0);
    const r = size / 2 - 14, c = 2 * Math.PI * r;
    let acc = 0;
    return (
        <div className="au-donut">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Phân bố">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eaeff5" strokeWidth="18" />
                {total > 0 && parts.map((p) => {
                    const len = (p.value / total) * c;
                    const el = <circle key={p.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth="18"
                                       strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} transform={`rotate(-90 ${size / 2} ${size / 2})`} />;
                    acc += len; return el;
                })}
                <text x="50%" y="50%" textAnchor="middle" dy="0.1em" fontSize="22" fontWeight="700" fill="#15212e">{total}</text>
            </svg>
            <div className="au-legend" style={{ flexDirection: 'column', gap: 8, marginTop: 0 }}>
                {parts.map((p) => <span key={p.label}><i style={{ background: p.color }} />{p.label}: <b>{p.value}</b></span>)}
            </div>
        </div>
    );
}