'use client';
import { useState } from 'react';
import { dashboardService, errMsg } from './dashboardService';
import { Empty, fmtDate } from './ui';

type Todo = { id: number; title: string; due_date: string | null; priority: string; done: boolean };

export default function TodoPanel({ items, onChange, notify }: { items: Todo[]; onChange: (t: Todo[]) => void; notify: (t: 'ok' | 'err', m: string) => void }) {
    const [title, setTitle] = useState(''); const [due, setDue] = useState(''); const [high, setHigh] = useState(false); const [busy, setBusy] = useState(false);
    const today = new Date().toISOString().slice(0, 10);

    const run = async (fn: () => Promise<any>, ok?: string) => {
        setBusy(true);
        try { onChange(await fn()); if (ok) notify('ok', ok); } catch (e) { notify('err', errMsg(e)); } finally { setBusy(false); }
    };
    const add = () => {
        if (!title.trim()) return;
        run(() => dashboardService.addTodo({ title, due_date: due || null, priority: high ? 'high' : 'normal' }), 'Đã thêm công việc.').then(() => { setTitle(''); setDue(''); setHigh(false); });
    };

    return (
        <div className="td-todo">
            <div className="td-todo-add">
                <input value={title} maxLength={200} placeholder="Thêm việc cần làm…" onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
                <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Hạn hoàn thành" />
                <button type="button" className={`td-chip ${high ? 'on' : ''}`} onClick={() => setHigh(!high)} title="Đánh dấu quan trọng">Quan trọng</button>
                <button type="button" className="td-btn" disabled={busy || !title.trim()} onClick={add}>Thêm</button>
            </div>
            {items.length === 0 ? <Empty text="Chưa có công việc cá nhân nào." /> : (
                <ul>
                    {items.map((t) => (
                        <li key={t.id} className={t.done ? 'done' : ''}>
                            <label>
                                <input type="checkbox" checked={t.done} onChange={() => run(() => dashboardService.toggleTodo(t.id))} />
                                <span className="td-todo-t">{t.title}</span>
                            </label>
                            {t.priority === 'high' && !t.done && <em className="td-tag rose">Quan trọng</em>}
                            {t.due_date && <em className={`td-tag ${!t.done && t.due_date < today ? 'rose' : 'sky'}`}>{fmtDate(t.due_date)}</em>}
                            <button type="button" className="td-x" aria-label="Xóa" onClick={() => run(() => dashboardService.deleteTodo(t.id), 'Đã xóa.')}>×</button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}