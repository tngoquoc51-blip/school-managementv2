'use client';
import React, { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CARD, PART, PAY, CAMPAIGN, SUBMISSION, CARD_STATE, initials } from './format';

/* ---------------------------------------------------------------- Icon (SVG inline, không cần thư viện) */
const P: Record<string, string> = {
    shield: 'M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3zM12 9v6M9 12h6',
    card: 'M3 6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6zM3 9h18M7 15h4',
    users: 'M17 20v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M10 11a4 4 0 100-8 4 4 0 000 8zM21 20v-1a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
    wallet: 'M3 7a2 2 0 012-2h14v4M3 7v10a2 2 0 002 2h16v-4M3 7h16a2 2 0 012 2v2h-4a2 2 0 000 4h4',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    upload: 'M12 15V3m0 0L8 7m4-4l4 4M4 21h16',
    download: 'M12 3v12m0 0l-4-4m4 4l4-4M4 21h16',
    check: 'M5 13l4 4L19 7', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14',
    alert: 'M12 9v4m0 4h.01M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
    info: 'M12 16v-4m0-4h.01M12 21a9 9 0 110-18 9 9 0 010 18z',
    search: 'M21 21l-4.3-4.3M10.5 18a7.5 7.5 0 110-15 7.5 7.5 0 010 15z',
    edit: 'M4 20h4L19 9l-4-4L4 16v4z', refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
    clock: 'M12 7v5l3 2M12 21a9 9 0 110-18 9 9 0 010 18z',
    file: 'M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5zM14 3v5h5',
    send: 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z',
    bell: 'M6 9a6 6 0 0112 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 004 0',
    settings: 'M4 6h8M16 6h4M4 12h2M10 12h10M4 18h10M18 18h2M14 6m-2 0a2 2 0 104 0 2 2 0 10-4 0M8 12m-2 0a2 2 0 104 0 2 2 0 10-4 0M16 18m-2 0a2 2 0 104 0 2 2 0 10-4 0',
    link: 'M10 14a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 10a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1',
    print: 'M6 9V3h12v6M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v7H6z',
    trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3',
    left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', chev: 'M6 9l6 6 6-6',
    hospital: 'M4 21V7l8-4 8 4v14M9 21v-5h6v5M12 8v4M10 10h4',
    undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
    pulse: 'M3 12h4l3-8 4 16 3-8h4',
    coin: 'M12 21a9 9 0 110-18 9 9 0 010 18zM9 10c0-1 1-2 3-2s3 1 3 2-1 2-3 2-3 1-3 2 1 2 3 2 3-1 3-2M12 6v2M12 16v2',
    book: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 21h15M9 8h6',
};
export const Icon = ({ n, size = 16 }: { n: string; size?: number }) => (
    <svg className="bh-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={P[n] || P.info} />
    </svg>
);

/* ---------------------------------------------------------------- Thông báo (toast) + hộp xác nhận */
type ToastKind = 'success' | 'error' | 'warning' | 'info';
interface ToastItem { id: number; kind: ToastKind; title: string; msg?: string }
interface ConfirmOpts { title: string; message?: string; okText?: string; danger?: boolean; reason?: { label: string; required?: boolean; placeholder?: string } }
interface Ctx {
    toast: (kind: ToastKind, title: string, msg?: string) => void;
    confirm: (o: ConfirmOpts) => Promise<{ ok: boolean; text: string }>;
}
const UICtx = createContext<Ctx>({ toast: () => {}, confirm: async () => ({ ok: false, text: '' }) });
export const useUI = () => useContext(UICtx);

const TOAST_ICON = { success: 'check', error: 'alert', warning: 'alert', info: 'info' } as const;

export function UIProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const [dlg, setDlg] = useState<(ConfirmOpts & { resolve: (v: { ok: boolean; text: string }) => void }) | null>(null);
    const [text, setText] = useState('');
    const seq = useRef(0);

    const toast = useCallback((kind: ToastKind, title: string, msg?: string) => {
        const id = ++seq.current;
        setToasts((t) => [...t.slice(-3), { id, kind, title, msg }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 4500);
    }, []);

    const confirm = useCallback((o: ConfirmOpts) => new Promise<{ ok: boolean; text: string }>((resolve) => { setText(''); setDlg({ ...o, resolve }); }), []);
    const close = (ok: boolean) => { dlg?.resolve({ ok, text: text.trim() }); setDlg(null); };
    const blocked = !!dlg?.reason?.required && text.trim().length < 3;

    useEffect(() => {
        if (!dlg) return;
        const k = (e: KeyboardEvent) => e.key === 'Escape' && close(false);
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dlg]);

    return (
        <UICtx.Provider value={{ toast, confirm }}>
            {children}
            <div className="bh-toasts" role="status" aria-live="polite">
                {toasts.map((t) => (
                    <div key={t.id} className={`bh-toast ${t.kind}`}>
                        <span className="tic"><Icon n={TOAST_ICON[t.kind]} size={18} /></span>
                        <div><b>{t.title}</b>{t.msg && <span>{t.msg}</span>}</div>
                        <button className="tx" aria-label="Đóng" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><Icon n="x" size={14} /></button>
                    </div>
                ))}
            </div>
            {dlg && (
                <>
                    <div className="bh-ov" onClick={() => close(false)} />
                    <div className="bh-modal sm" role="alertdialog" aria-modal="true" aria-label={dlg.title}>
                        <h3>{dlg.title}</h3>
                        {dlg.message && <p className="bh-msg">{dlg.message}</p>}
                        {dlg.reason && (
                            <div className="bh-f">
                                <label>{dlg.reason.label}{dlg.reason.required && ' *'}</label>
                                <textarea className="bh-area" rows={3} autoFocus value={text} placeholder={dlg.reason.placeholder} onChange={(e) => setText(e.target.value)} />
                            </div>
                        )}
                        <div className="acts">
                            <button className="bh-btn" onClick={() => close(false)}>Hủy bỏ</button>
                            <button className={`bh-btn ${dlg.danger ? 'bad' : 'pri'}`} disabled={blocked} onClick={() => close(true)}>{dlg.okText || 'Xác nhận'}</button>
                        </div>
                    </div>
                </>
            )}
        </UICtx.Provider>
    );
}

/* ---------------------------------------------------------------- Khung phủ: ngăn kéo + hộp thoại */
function useEsc(onClose: () => void) {
    useEffect(() => {
        const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [onClose]);
}

export function Drawer({ title, sub, onClose, children, footer, wide }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
    useEsc(onClose);
    return (
        <>
            <div className="bh-ov" onClick={onClose} />
            <aside className={`bh-drawer${wide ? ' wide' : ''}`} role="dialog" aria-modal="true">
                <div className="bh-dh">
                    <div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
                    <button className="bh-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button>
                </div>
                <div className="bh-db">{children}</div>
                {footer && <div className="bh-df">{footer}</div>}
            </aside>
        </>
    );
}

export function Modal({ title, onClose, children, footer, size }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'lg' }) {
    useEsc(onClose);
    return (
        <>
            <div className="bh-ov" onClick={onClose} />
            <div className={`bh-modal ${size || ''}`} role="dialog" aria-modal="true">
                <div className="bh-mh"><h3>{title}</h3><button className="bh-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button></div>
                <div className="bh-mb">{children}</div>
                {footer && <div className="acts">{footer}</div>}
            </div>
        </>
    );
}

/* ---------------------------------------------------------------- Thành phần nhỏ */
export const Badge = ({ kind, children }: { kind: string; children: ReactNode }) => <span className={`bh-badge b-${kind}`}><i />{children}</span>;
export const PartBadge = ({ s }: { s: string }) => <Badge kind={`part-${s}`}>{PART[s] || s}</Badge>;
export const PayBadge = ({ s }: { s: string }) => (s === 'na' ? <span className="bh-dim">—</span> : <Badge kind={`pay-${s}`}>{PAY[s] || s}</Badge>);
export const CardBadge = ({ s }: { s: string }) => <Badge kind={`card-${s}`}>{CARD[s] || s}</Badge>;
export const CampaignBadge = ({ s }: { s: string }) => <Badge kind={`camp-${s}`}>{CAMPAIGN[s] || s}</Badge>;
export const SubBadge = ({ s }: { s: string }) => <Badge kind={`sub-${s}`}>{SUBMISSION[s] || s}</Badge>;
export const StateChip = ({ state, days }: { state: string; days: number | null }) =>
    state === 'expiring' || state === 'expired'
        ? <span className={`bh-chip ${state}`}>{CARD_STATE[state]}{days !== null && state === 'expiring' ? ` · còn ${days} ngày` : ''}</span>
        : null;

export const Avatar = ({ name }: { name: string }) => <span className="bh-av" aria-hidden>{initials(name)}</span>;

export const Empty = ({ icon = 'file', title, hint, action }: { icon?: string; title: string; hint?: string; action?: ReactNode }) => (
    <div className="bh-empty"><div className="ic"><Icon n={icon} size={26} /></div><b>{title}</b>{hint && <span>{hint}</span>}{action}</div>
);

export const Skeleton = ({ rows = 6 }: { rows?: number }) => (
    <div style={{ display: 'grid', gap: 14, padding: 18 }}>{Array.from({ length: rows }).map((_, i) => <div key={i} className="bh-sk" style={{ width: `${96 - (i % 3) * 13}%` }} />)}</div>
);

export function Pager({ page, last, total, onPage, unit = 'bản ghi' }: { page: number; last: number; total: number; onPage: (p: number) => void; unit?: string }) {
    return (
        <div className="bh-pager">
            <span>Tổng <b>{total.toLocaleString('vi-VN')}</b> {unit} · Trang {page}/{last || 1}</span>
            <div>
                <button className="bh-btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><Icon n="left" /> Trước</button>
                <button className="bh-btn sm" disabled={page >= last} onClick={() => onPage(page + 1)}>Sau <Icon n="right" /></button>
            </div>
        </div>
    );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: string; count?: number }[]; onChange: (v: T) => void; label?: string }) {
    return (
        <div className="bh-seg" role="radiogroup" aria-label={label}>
            {options.map((o) => (
                <button key={o.v} type="button" role="radio" aria-checked={value === o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>
                    {o.label}{o.count !== undefined && <em>{o.count}</em>}
                </button>
            ))}
        </div>
    );
}

export const Field = ({ label, hint, children, full }: { label: string; hint?: string; children: ReactNode; full?: boolean }) => (
    <div className={`bh-f${full ? ' full' : ''}`}><label>{label}</label>{children}{hint && <small>{hint}</small>}</div>
);

export const Bar = ({ value, tone = 'pri' }: { value: number; tone?: string }) => (
    <div className="bh-bar" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}><i className={tone} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
);

export function Ring({ value, size = 150, stroke = 14, label, sub }: { value: number; size?: number; stroke?: number; label?: ReactNode; sub?: ReactNode }) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r;
    const [v, setV] = useState(0);
    useEffect(() => { const t = requestAnimationFrame(() => setV(value)); return () => cancelAnimationFrame(t); }, [value]);
    return (
        <div className="bh-ring" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${value}%`}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth={stroke} />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#5eead4" strokeWidth={stroke} strokeLinecap="round"
                        strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, v) / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`}
                        style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)' }} />
            </svg>
            <div className="mid"><b>{label}</b>{sub && <span>{sub}</span>}</div>
        </div>
    );
}

export function useDebounced<T>(value: T, ms = 300): T {
    const [v, setV] = useState(value);
    useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
    return v;
}

/** Hiển thị "thẻ BHYT" minh họa cho một học sinh (không phải mẫu thẻ chính thức). */
export function CardVisual({ name, dob, cardNo, from, to, state }: { name: string; dob: string; cardNo?: string | null; from?: string | null; to?: string | null; state: string }) {
    const fmt = (d?: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('vi-VN') : '—');
    return (
        <div className={`bh-cardv ${cardNo ? 'has' : 'no'} ${state}`}>
            <div className="top"><span className="cross"><Icon n="shield" size={22} /></span><b>THẺ BẢO HIỂM Y TẾ</b><em>{cardNo ? 'Đã có thẻ' : 'Chưa có thẻ'}</em></div>
            <div className="no-card">{cardNo ? cardNo.replace(/^(.{2})(.{1})(.{2})(.{10})$/, '$1 $2 $3 $4') : 'Số thẻ sẽ hiển thị sau khi BHXH cấp'}</div>
            <div className="row"><div><span>Họ và tên</span><b>{name}</b></div><div><span>Ngày sinh</span><b>{fmt(dob)}</b></div></div>
            <div className="row"><div><span>Có giá trị từ</span><b>{fmt(from)}</b></div><div><span>Đến hết</span><b>{fmt(to)}</b></div></div>
        </div>
    );
}