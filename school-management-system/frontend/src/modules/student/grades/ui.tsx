'use client';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export const fmt = (v: any, d = 1) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? '—' : Number(v).toFixed(d));
export const signed = (v: any) => (v === null || v === undefined ? '' : (v > 0 ? '+' : '') + Number(v).toFixed(1));

export const LEVEL_COLOR: Record<string, string> = { 'Giỏi': '#0e9f8e', 'Khá': '#0b6fc2', 'Trung bình': '#c98a00', 'Yếu': '#e0702a', 'Kém': '#d6403a', 'Đạt': '#0e9f8e', 'Chưa đạt': '#d6403a' };
export const scoreColor = (v: number | null | undefined) =>
    v === null || v === undefined ? '#8aa0b8' : v >= 8 ? '#0e9f8e' : v >= 6.5 ? '#0b6fc2' : v >= 5 ? '#c98a00' : v >= 3.5 ? '#e0702a' : '#d6403a';

export const SEM_LABEL: Record<number, string> = { 1: 'Học kỳ 1', 2: 'Học kỳ 2', 0: 'Cả năm' };
export const FIELD_LABEL: Record<string, string> = { tx1: 'TX1', tx2: 'TX2', tx3: 'TX3', tx4: 'TX4', gk: 'Giữa kỳ', ck: 'Cuối kỳ', tbm: 'Điểm TBM', other: 'Khác' };

export function dt(s?: string | null) {
    if (!s) return '';
    const d = new Date(String(s).replace(' ', 'T'));
    if (isNaN(d.getTime())) return String(s);
    return d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export function Badge({ text, color }: { text?: string | null; color?: string }) {
    if (!text) return <span className="sg-muted">—</span>;
    const c = color || LEVEL_COLOR[text] || '#5b7189';
    return <span className="sg-badge" style={{ color: c, background: c + '18', borderColor: c + '40' }}>{text}</span>;
}

// ---------------- Toast ----------------
const ToastCtx = createContext<(msg: string, type?: 'ok' | 'err' | 'info') => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: any }) {
    const [list, setList] = useState<any[]>([]);
    const id = useRef(0);
    const push = useCallback((msg: string, type: 'ok' | 'err' | 'info' = 'ok') => {
        const k = ++id.current;
        setList((l) => [...l, { k, msg, type }]);
        setTimeout(() => setList((l) => l.filter((x) => x.k !== k)), 4200);
    }, []);
    return (
        <ToastCtx.Provider value={push}>
            {children}
            {typeof document !== 'undefined' && createPortal(
                <div className="sg-toasts">
                    {list.map((t) => (
                        <div key={t.k} className={'sg-toast ' + t.type}>
                            <span className="sg-toast-ic">{t.type === 'ok' ? '✓' : t.type === 'err' ? '!' : 'i'}</span>{t.msg}
                        </div>
                    ))}
                </div>, document.body)}
        </ToastCtx.Provider>
    );
}

// ---------------- Modal / Drawer ----------------
export function Modal({ title, sub, onClose, children, wide, footer }: { title: any; sub?: any; onClose: () => void; children: any; wide?: boolean; footer?: any }) {
    useEffect(() => {
        const k = (e: any) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', k);
        const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
        return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
    }, [onClose]);
    if (typeof document === 'undefined') return null;
    return createPortal(
        <div className="sg-overlay" onMouseDown={(e: any) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className={'sg-modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true">
                <div className="sg-modal-h">
                    <div><div className="sg-modal-t">{title}</div>{sub ? <div className="sg-modal-s">{sub}</div> : null}</div>
                    <button className="sg-x" onClick={onClose} aria-label="Đóng">×</button>
                </div>
                <div className="sg-modal-b">{children}</div>
                {footer ? <div className="sg-modal-f">{footer}</div> : null}
            </div>
        </div>, document.body);
}

// Hộp xác nhận
export function Confirm({ title, text, okText = 'Đồng ý', danger, onOk, onCancel }: any) {
    return (
        <Modal title={title} onClose={onCancel} footer={<>
            <button className="sg-btn ghost" onClick={onCancel}>Quay lại</button>
            <button className={'sg-btn ' + (danger ? 'danger' : 'primary')} onClick={onOk}>{okText}</button></>}>
            <div style={{ lineHeight: 1.6 }}>{text}</div>
        </Modal>
    );
}

// ---------------- Biểu đồ nhỏ ----------------
export function Ring({ value, size = 150, label, color }: { value: number | null; size?: number; label?: string; color?: string }) {
    const r = size / 2 - 12, c = 2 * Math.PI * r, p = value === null || value === undefined ? 0 : Math.max(0, Math.min(10, value)) / 10;
    const col = color || scoreColor(value);
    return (
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="sg-ring">
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e4ebf4" strokeWidth="12" />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth="12" strokeLinecap="round"
                    strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray .6s' }} />
            <text x="50%" y="49%" textAnchor="middle" dominantBaseline="central" fontSize={size * 0.27} fontWeight="800" fill="#0a2540">{fmt(value)}</text>
            <text x="50%" y="70%" textAnchor="middle" fontSize={size * 0.085} fill="#5b7189">{label || 'điểm TB'}</text>
        </svg>
    );
}

export function Bar({ value, max = 10, color, h = 8 }: { value: number | null; max?: number; color?: string; h?: number }) {
    const p = value === null || value === undefined ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
    return <div className="sg-bar" style={{ height: h }}><i style={{ width: p + '%', background: color || scoreColor(value) }} /></div>;
}

export function Skeleton({ h = 120 }: { h?: number }) { return <div className="sg-skel" style={{ height: h }} />; }

export function Empty({ icon = '📭', title, text, action }: { icon?: string; title: string; text?: string; action?: any }) {
    return (
        <div className="sg-empty"><div className="sg-empty-i">{icon}</div><div className="sg-empty-t">{title}</div>{text ? <div className="sg-muted">{text}</div> : null}{action}</div>
    );
}

// ---------------- hook tải dữ liệu ----------------
export function useLoad<T = any>(loader: (() => Promise<T>) | null, deps: any[]) {
    const [state, set] = useState<{ data: T | null; loading: boolean; error: string }>({ data: null, loading: !!loader, error: '' });
    const [tick, setTick] = useState(0);
    useEffect(() => {
        if (!loader) return;
        let live = true;
        set((s) => ({ ...s, loading: true, error: '' }));
        loader().then((d) => live && set({ data: d, loading: false, error: '' })).catch((e: any) => live && set({ data: null, loading: false, error: e?.message || 'Lỗi tải dữ liệu' }));
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [...deps, tick]);
    return { ...state, reload: () => setTick((t) => t + 1) };
}

export function ErrorBox({ msg, onRetry }: { msg: string; onRetry?: () => void }) {
    return (
        <div className="sg-err"><b>Không tải được dữ liệu.</b><div>{msg}</div>{onRetry ? <button className="sg-btn primary" onClick={onRetry}>Thử lại</button> : null}</div>
    );
}