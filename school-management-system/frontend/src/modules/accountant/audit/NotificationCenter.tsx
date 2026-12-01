'use client';
import { useEffect, useRef, useState } from 'react';
import { Empty, Icon } from './ui';

export interface Notice { key: string; level: 'info' | 'warn' | 'danger'; tab: string; title: string; message: string; count: number; filter?: Record<string, string> }

export default function NotificationCenter({ items, onPick }: { items: Notice[]; onPick: (n: Notice) => void }) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);
    const total = items.reduce((a, b) => a + b.count, 0);
    return (
        <div className="au-bell" ref={ref}>
            <button className="au-btn" onClick={() => setOpen((o) => !o)} aria-label="Thông báo"><Icon n="bell" />{total > 0 && <span className="dot">{total > 99 ? '99+' : total}</span>}</button>
            {open && (
                <div className="au-bellpanel">
                    <h4>Thông báo kiểm toán</h4>
                    {!items.length ? <Empty icon="ok" text="Không có việc cần xử lý" /> : items.map((n) => (
                        <button key={n.key} className={`au-alert ${n.level}`} onClick={() => { setOpen(false); onPick(n); }}><i /><span><b>{n.title}</b><small>{n.message}</small></span></button>))}
                </div>)}
        </div>
    );
}