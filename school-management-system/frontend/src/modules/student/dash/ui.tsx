'use client';

import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { errMsg, type Tone } from './format';

/* ===================== ICON ===================== */
const P: Record<string, ReactNode> = {
    box: <><path d="M21 8l-9-5-9 5v8l9 5 9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></>,
    chart: <><path d="M3 3v18h18" /><path d="M7 15l4-4 3 3 5-6" /></>,
    layers: <><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5M3 17.5l9 5 9-5" /></>,
    wrench: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.7 2.7-2.3-.7-.7-2.3z" />,
    trend: <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
    clipboard: <><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M9 13l2 2 4-4" /></>,
    cart: <><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h8.8a1 1 0 0 0 1-.8L20 8H6" /></>,
    tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.2" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    bell: <><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
    plus: <path d="M12 5v14M5 12h14" />, close: <path d="M6 6l12 12M18 6L6 18" />, search: <><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /><path d="M10 11v6M14 11v6" /></>,
    check: <path d="M5 12.5l4.5 4.5L19 7.5" />, download: <><path d="M12 3v12M7 11l5 5 5-5" /><path d="M4 21h16" /></>,
    swap: <><path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" /></>, undo: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
    alert: <><path d="M12 3L2 21h20L12 3z" /><path d="M12 10v5M12 18h.01" /></>, info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5h.01" /></>,
    refresh: <><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" /></>, eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
    send: <><path d="M22 2L11 13" /><path d="M22 2l-7 20-4-9-9-4z" /></>, building: <><rect x="4" y="3" width="16" height="18" rx="1" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>, filter: <path d="M3 5h18l-7 8v6l-4-2v-4z" />, file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>,
    phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />,
    flag: <><path d="M5 21V4" /><path d="M5 4h12l-2 4 2 4H5" /></>,
    users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="17.5" cy="9" r="2.5" /><path d="M17 14.2a5 5 0 0 1 4.5 5.3" /></>,
    book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M9 7h6M9 11h6" /></>,
    cake: <><path d="M4 20h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2z" /><path d="M4 15c2 1.5 4 1.5 8 0s6-1.5 8 0M12 11V7M12 4.5v.5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
    star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
    home: <><path d="M3 11l9-8 9 8" /><path d="M5 10v10h5v-6h4v6h5V10" /></>,
    rank: <><path d="M7 21V11M12 21V4M17 21v-7" /></>,
    note: <><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5M8 13h8M8 17h5" /></>,
    dot: <circle cx="12" cy="12" r="4" />, arrow: <path d="M5 12h14M13 6l6 6-6 6" />, lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
};
export type IconName = keyof typeof P;
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
    return (
        <svg className="sd-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {P[name]}
        </svg>
    );
}

/* ===================== TOAST + CONFIRM ===================== */
type ToastType = 'ok' | 'bad' | 'warn' | 'info';
interface ToastItem { id: number; type: ToastType; title: string; msg?: string }
interface ConfirmOpts { title: string; message?: ReactNode; confirmText?: string; danger?: boolean; input?: { label: string; placeholder?: string; required?: boolean } }
interface Ctx {
    toast: (type: ToastType, title: string, msg?: string) => void;
    error: (e: unknown) => void;
    confirm: (o: ConfirmOpts) => Promise<{ ok: boolean; text: string }>;
}
const UiCtx = createContext<Ctx | null>(null);
export const useUi = () => {
    const c = useContext(UiCtx);
    if (!c) throw new Error('UiProvider missing');
    return c;
};

export function UiProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);
    const [dlg, setDlg] = useState<(ConfirmOpts & { resolve: (v: { ok: boolean; text: string }) => void }) | null>(null);
    const [text, setText] = useState('');
    const seq = useRef(0);

    const toast = useCallback((type: ToastType, title: string, msg?: string) => {
        const id = ++seq.current;
        setItems((l) => [...l.slice(-3), { id, type, title, msg }]);
        setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), type === 'bad' ? 7000 : 4200);
    }, []);
    const error = useCallback((e: unknown) => toast('bad', 'Không thực hiện được', errMsg(e)), [toast]);
    const confirm = useCallback((o: ConfirmOpts) => new Promise<{ ok: boolean; text: string }>((resolve) => { setText(''); setDlg({ ...o, resolve }); }), []);
    const close = (ok: boolean) => { dlg?.resolve({ ok, text: text.trim() }); setDlg(null); };
    const value = useMemo(() => ({ toast, error, confirm }), [toast, error, confirm]);

    return (
        <UiCtx.Provider value={value}>
            {children}
            <div className="sd-toasts" aria-live="polite">
                {items.map((t) => (
                    <div key={t.id} className={`sd-toast sd-toast-${t.type}`} role="status">
                        <span className="sd-toast-ico"><Icon name={t.type === 'ok' ? 'check' : t.type === 'bad' ? 'alert' : 'info'} size={16} /></span>
                        <div><b>{t.title}</b>{t.msg && <p>{t.msg}</p>}</div>
                        <button onClick={() => setItems((l) => l.filter((x) => x.id !== t.id))} aria-label="Đóng"><Icon name="close" size={14} /></button>
                    </div>
                ))}
            </div>
            {dlg && (
                <Modal title={dlg.title} onClose={() => close(false)} small
                       footer={<>
                           <button className="sd-btn sd-btn-ghost" onClick={() => close(false)}>Hủy</button>
                           <button className={`sd-btn ${dlg.danger ? 'sd-btn-danger' : 'sd-btn-primary'}`} disabled={!!dlg.input?.required && !text.trim()} onClick={() => close(true)}>{dlg.confirmText || 'Xác nhận'}</button>
                       </>}>
                    {dlg.message && <div className="sd-confirm-msg">{dlg.message}</div>}
                    {dlg.input && (
                        <label className="sd-field"><span>{dlg.input.label}</span>
                            <textarea className="sd-input" rows={3} autoFocus value={text} placeholder={dlg.input.placeholder} onChange={(e) => setText(e.target.value)} /></label>
                    )}
                </Modal>
            )}
        </UiCtx.Provider>
    );
}

/* ===================== MODAL / DRAWER ===================== */
function useEsc(fn: () => void) {
    useEffect(() => {
        const h = (e: KeyboardEvent) => e.key === 'Escape' && fn();
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    }, [fn]);
}

export function Modal({ title, sub, onClose, children, footer, wide, small }: { title: string; sub?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; small?: boolean }) {
    useEsc(onClose);
    return (
        <div className="sd-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className={`sd-modal ${wide ? 'sd-modal-wide' : ''} ${small ? 'sd-modal-small' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
                <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div><button className="sd-x" onClick={onClose} aria-label="Đóng"><Icon name="close" /></button></header>
                <div className="sd-modal-body">{children}</div>
                {footer && <footer>{footer}</footer>}
            </div>
        </div>
    );
}

export function Drawer({ title, sub, onClose, children, actions }: { title: string; sub?: string; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
    useEsc(onClose);
    return (
        <div className="sd-overlay sd-overlay-right" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <aside className="sd-drawer" role="dialog" aria-modal="true" aria-label={title}>
                <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div><button className="sd-x" onClick={onClose} aria-label="Đóng"><Icon name="close" /></button></header>
                {actions && <div className="sd-drawer-actions">{actions}</div>}
                <div className="sd-drawer-body">{children}</div>
            </aside>
        </div>
    );
}

/* ===================== FORM ===================== */
export function Field({ label, children, hint, wide, req }: { label: string; children: ReactNode; hint?: string; wide?: boolean; req?: boolean }) {
    return (
        <label className={`sd-field ${wide ? 'sd-field-wide' : ''}`}>
            <span>{label}{req && <i> *</i>}</span>{children}{hint && <small>{hint}</small>}
        </label>
    );
}

export function MoneyInput({ value, onChange, placeholder, disabled }: { value: number | string; onChange: (n: number) => void; placeholder?: string; disabled?: boolean }) {
    const shown = value === '' || value === null || value === undefined ? '' : new Intl.NumberFormat('vi-VN').format(Number(value));
    return (
        <div className="sd-money">
            <input className="sd-input" inputMode="numeric" disabled={disabled} placeholder={placeholder || '0'} value={shown}
                   onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)} />
            <em>đ</em>
        </div>
    );
}

export function Select({ value, onChange, options, placeholder, disabled }: {
    value: string | number | null | undefined; onChange: (v: string) => void; options: { value: string | number; label: string }[]; placeholder?: string; disabled?: boolean;
}) {
    return (
        <select className="sd-input" value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((o) => <option key={String(o.value)} value={o.value}>{o.label}</option>)}
        </select>
    );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
    const [v, setV] = useState(value);
    useEffect(() => setV(value), [value]);
    useEffect(() => { const t = setTimeout(() => v !== value && onChange(v), 320); return () => clearTimeout(t); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <div className="sd-search"><Icon name="search" size={16} /><input value={v} placeholder={placeholder || 'Tìm kiếm…'} onChange={(e) => setV(e.target.value)} />
            {v && <button onClick={() => { setV(''); onChange(''); }} aria-label="Xóa"><Icon name="close" size={14} /></button>}</div>
    );
}

/* ===================== HIỂN THỊ ===================== */
export const Badge = ({ tone = 'mute', children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) => (
    <span className={`sd-badge sd-t-${tone}`}>{dot && <i />}{children}</span>
);

export function Kpi({ label, value, sub, tone = 'brand', icon, onClick }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone; icon: IconName; onClick?: () => void }) {
    const Tag: any = onClick ? 'button' : 'div';
    return (
        <Tag className={`sd-kpi sd-k-${tone} ${onClick ? 'sd-kpi-link' : ''}`} onClick={onClick}>
            <span className="sd-kpi-ico"><Icon name={icon} size={20} /></span>
            <div><small>{label}</small><b>{value}</b>{sub && <em>{sub}</em>}</div>
        </Tag>
    );
}

export const Empty = ({ icon = 'box', title, children }: { icon?: IconName; title: string; children?: ReactNode }) => (
    <div className="sd-empty"><span><Icon name={icon} size={30} /></span><b>{title}</b>{children && <p>{children}</p>}</div>
);
export const Loading = ({ rows = 5 }: { rows?: number }) => (
    <div className="sd-skel">{Array.from({ length: rows }).map((_, i) => <div key={i} style={{ width: `${96 - i * 7}%` }} />)}</div>
);

export function Pager({ page, per, total, onPage }: { page: number; per: number; total: number; onPage: (p: number) => void }) {
    const pages = Math.max(1, Math.ceil(total / per));
    if (total <= per) return <div className="sd-pager"><span>{total} bản ghi</span></div>;
    const from = (page - 1) * per + 1, to = Math.min(total, page * per);
    return (
        <div className="sd-pager">
            <span>{from}–{to} / {total}</span>
            <div>
                <button disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Trước</button>
                <b>{page} / {pages}</b>
                <button disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau ›</button>
            </div>
        </div>
    );
}

export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
    return (
        <div className="sd-seg" role="tablist">
            {options.map((o) => (
                <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
                    {o.label}{o.count !== undefined && <i>{o.count}</i>}
                </button>
            ))}
        </div>
    );
}

export function Progress({ value, tone = 'brand' }: { value: number; tone?: Tone }) {
    return <div className="sd-prog"><div className={`sd-t-${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}

/* ===================== BIỂU ĐỒ SVG NHẸ ===================== */
export function Donut({ data, center, sub }: { data: { label: string; value: number; color: string }[]; center: ReactNode; sub?: string }) {
    const total = data.reduce((s, d) => s + d.value, 0) || 1;
    let acc = 0;
    const R = 52, C = 2 * Math.PI * R;
    return (
        <div className="sd-donut">
            <svg viewBox="0 0 140 140" role="img" aria-label="Biểu đồ cơ cấu">
                <circle cx="70" cy="70" r={R} fill="none" stroke="var(--sd-line)" strokeWidth="16" />
                {data.filter((d) => d.value > 0).map((d) => {
                    const len = (d.value / total) * C;
                    const el = <circle key={d.label} cx="70" cy="70" r={R} fill="none" stroke={d.color} strokeWidth="16" strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)" />;
                    acc += len;
                    return el;
                })}
                <text x="70" y="68" textAnchor="middle" className="sd-d-main">{center}</text>
                {sub && <text x="70" y="86" textAnchor="middle" className="sd-d-sub">{sub}</text>}
            </svg>
        </div>
    );
}

export function Bars({ data, fmt }: { data: { label: string; value: number }[]; fmt: (n: number) => string }) {
    const max = Math.max(1, ...data.map((d) => d.value));
    return (
        <div className="sd-bars">
            {data.map((d) => (
                <div key={d.label} className="sd-bar" title={`${d.label}: ${fmt(d.value)}`}>
                    <em>{d.value ? fmt(d.value) : ''}</em>
                    <div><span style={{ height: `${(d.value / max) * 100}%` }} /></div>
                    <small>{d.label}</small>
                </div>
            ))}
        </div>
    );
}

/* ===================== HOOK TẢI DỮ LIỆU ===================== */
export function useFetch<T>(loader: () => Promise<T>, deps: unknown[]) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const seq = useRef(0);
    const run = useCallback(() => {
        const my = ++seq.current;
        setLoading(true);
        loader().then((d) => { if (my === seq.current) { setData(d); setErr(null); } })
            .catch((e) => { if (my === seq.current) setErr(errMsg(e)); })
            .finally(() => { if (my === seq.current) setLoading(false); });
    }, deps); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { run(); }, [run]);
    return { data, loading, err, reload: run, setData };
}

export function ErrorBox({ msg, retry }: { msg: string; retry: () => void }) {
    return (
        <div className="sd-errbox"><Icon name="alert" size={22} /><div><b>Không tải được dữ liệu</b><p>{msg}</p></div><button className="sd-btn sd-btn-ghost" onClick={retry}><Icon name="refresh" size={15} />Thử lại</button></div>
    );
}