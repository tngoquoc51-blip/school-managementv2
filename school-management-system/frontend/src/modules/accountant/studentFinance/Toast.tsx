'use client';
// Đặt tại: frontend/src/modules/accountant/studentFinance/Toast.tsx
// Thông báo dạng toast hiện đại – gọi toast.success('...') ở bất kỳ đâu, chỉ cần render <ToastHost /> một lần trong trang.
import { useEffect, useState } from 'react';

type Kind = 'success' | 'error' | 'info' | 'warning';
interface Item { id: number; kind: Kind; title: string; text?: string }

let items: Item[] = [];
let seq = 0;
const subs = new Set<(x: Item[]) => void>();
const emit = () => subs.forEach((f) => f(items));
const remove = (id: number) => { items = items.filter((i) => i.id !== id); emit(); };
const push = (kind: Kind, title: string, text?: string) => {
    const id = ++seq;
    items = [...items.slice(-3), { id, kind, title, text }];
    emit();
    setTimeout(() => remove(id), kind === 'error' ? 6000 : 3800);
};

export const toast = {
    success: (t: string, d?: string) => push('success', t, d),
    error: (t: string, d?: string) => push('error', t, d),
    info: (t: string, d?: string) => push('info', t, d),
    warning: (t: string, d?: string) => push('warning', t, d),
};

const ICON: Record<Kind, string> = { success: '✓', error: '!', info: 'i', warning: '▲' };

export function ToastHost() {
    const [list, setList] = useState<Item[]>([]);
    useEffect(() => { subs.add(setList); return () => { subs.delete(setList); }; }, []);
    return (
        <div className="sf-toasts" role="status" aria-live="polite">
            {list.map((t) => (
                <div key={t.id} className={`sf-toast sf-toast-${t.kind}`}>
                    <span className="sf-toast-ico">{ICON[t.kind]}</span>
                    <div className="sf-toast-body"><b>{t.title}</b>{t.text && <p>{t.text}</p>}</div>
                    <button onClick={() => remove(t.id)} aria-label="Đóng">×</button>
                </div>
            ))}
        </div>
    );
}