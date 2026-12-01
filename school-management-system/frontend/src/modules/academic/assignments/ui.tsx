// Đặt tại: frontend/src/modules/academic/assignments/ui.tsx
'use client';
import { ReactNode, useEffect } from 'react';

export const LEVEL: Record<string, { l: string; c: string }> = {
    free: { l: 'Chưa phân công', c: 'free' }, under: { l: 'Thiếu giờ', c: 'under' }, ok: { l: 'Đủ giờ', c: 'ok' },
    high: { l: 'Gần tối đa', c: 'high' }, over: { l: 'Quá tải', c: 'over' },
};
export const SUBJECT_COLOR: Record<string, string> = {
    blue: '#2563eb', violet: '#7c3aed', sky: '#0284c7', amber: '#d97706', emerald: '#059669', green: '#16a34a', rose: '#e11d48',
    orange: '#ea580c', slate: '#475569', cyan: '#0891b2', indigo: '#4f46e5', lime: '#65a30d', teal: '#0d9488', pink: '#db2777',
};
export const subjColor = (c?: string) => SUBJECT_COLOR[c ?? ''] ?? '#0369a1';
export const shortName = (n: string) => { const p = (n || '').trim().split(/\s+/); return p.length <= 2 ? n : p.slice(-2).join(' '); };
export const WEEKDAY: Record<number, string> = { 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4', 5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7' };
export const ACTION: Record<string, string> = {
    'assign.reassign': 'Đổi giáo viên', 'assign.bulk': 'Phân công hàng loạt', 'assign.swap': 'Đổi chéo', 'assign.balance': 'Cân bằng tải',
    'assign.add': 'Thêm môn cho lớp', 'assign.remove': 'Gỡ môn khỏi lớp', 'assign.undo': 'Hoàn tác',
};

export const Level = ({ level }: { level: string }) => <span className={`as-lv ${LEVEL[level]?.c ?? 'ok'}`}>{LEVEL[level]?.l ?? level}</span>;

export function Kpi({ icon, label, value, sub, tone = 'blue', onClick }: { icon: string; label: string; value: ReactNode; sub?: ReactNode; tone?: string; onClick?: () => void }) {
    return (
        <button type="button" className={`as-kpi ${tone}`} onClick={onClick} disabled={!onClick}>
            <i>{icon}</i><div><span>{label}</span><b>{value}</b>{sub && <em>{sub}</em>}</div>
        </button>
    );
}

/** Thanh tải giảng dạy: vùng thiếu / đủ / cao / quá tải và vạch định mức. */
export function LoadBar({ periods, limits, extra = 0 }: { periods: number; limits: { min: number; std: number; max: number }; extra?: number }) {
    const top = 24, w = (n: number) => Math.min(100, (n / top) * 100) + '%';
    const lv = periods + extra > limits.max ? 'over' : periods + extra >= limits.max - 1 ? 'high' : periods + extra < limits.min ? 'under' : 'ok';
    return (
        <div className="as-lb" title={`${periods}${extra ? ` → ${periods + extra}` : ''} tiết/tuần`}>
            <div className={`as-lb-in ${lv}`} style={{ width: w(periods) }} />
            {extra > 0 && <div className="as-lb-ex" style={{ left: w(periods), width: w(extra) }} />}
            <s style={{ left: w(limits.std) }} /><s className="mx" style={{ left: w(limits.max) }} />
            <span>{periods}{extra ? `→${periods + extra}` : ''}</span>
        </div>
    );
}

export function Drawer({ title, sub, onClose, children }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
    return (
        <>
            <div className="as-dbg" onClick={onClose} />
            <aside className="as-drawer" role="dialog" aria-label="Chi tiết">
                <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div><button onClick={onClose} aria-label="Đóng">×</button></header>
                <div className="as-drawer-b">{children}</div>
            </aside>
        </>
    );
}

export const Empty = ({ text }: { text: string }) => <div className="as-empty">{text}</div>;
export const Skel = ({ rows = 5 }: { rows?: number }) => <div className="as-skel">{Array.from({ length: rows }).map((_, i) => <div key={i} />)}</div>;

export function Card({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={`as-card ${className}`}>
            {(title || right) && <header><h3>{title}</h3><div>{right}</div></header>}
            {children}
        </section>
    );
}

export type Ctx = {
    year: number; grade: number | ''; meta: any; rev: number;
    notify: (ok: boolean, msg: string) => void;
    go: (tab: string, extra?: Record<string, any>) => void;
    changed: () => void;
    openReassign: (csId: number) => void;
    openTeacher: (id: number) => void;
    openBulk: (preset?: { subject_id?: number; teacher_id?: number }) => void;
    openSwap: (csId: number) => void;
    nav: Record<string, any>;
};