'use client';

import { createContext, ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { Icon } from '../_components/ui';

type Tone = 'success' | 'error' | 'warn' | 'info';
interface ToastItem { id: number; tone: Tone; title: string; text?: string; ms: number }
interface AskOpts { title: string; text?: string; tone?: 'danger' | 'primary'; ok?: string; reason?: { label: string; required?: boolean; placeholder?: string } }
interface Ctx { toast: (t: { tone: Tone; title: string; text?: string; ms?: number }) => void; ask: (o: AskOpts) => Promise<string | null> }

const C = createContext<Ctx>({ toast: () => {}, ask: async () => null });
export const useFeedback = () => useContext(C);

/** Thông báo nổi (toast có thanh tiến trình) + hộp xác nhận (có thể kèm ô nhập lý do) – thay window.confirm. */
export function FeedbackProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);
    const [dlg, setDlg] = useState<(AskOpts & { value: string }) | null>(null);
    const resolver = useRef<((v: string | null) => void) | null>(null);

    const close = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);
    const toast: Ctx['toast'] = useCallback((t) => {
        const id = Date.now() + Math.random();
        const ms = t.ms ?? (t.tone === 'error' ? 7000 : 4200);
        setItems((l) => [...l.slice(-3), { id, tone: t.tone, title: t.title, text: t.text, ms }]);
        setTimeout(() => close(id), ms);
    }, [close]);

    const ask: Ctx['ask'] = useCallback((o) => new Promise((res) => { resolver.current = res; setDlg({ ...o, value: '' }); }), []);
    const done = (v: string | null) => { resolver.current?.(v); resolver.current = null; setDlg(null); };
    const blocked = !!dlg?.reason?.required && !dlg.value.trim();

    return (
        <C.Provider value={{ toast, ask }}>
            {children}
            <div className="hr-toasts" aria-live="polite">
                {items.map((t) => (
                    <div key={t.id} className={`hr-toast ${t.tone}`} role="status">
                        <span className="hr-toast-ic"><Icon n={t.tone === 'success' ? 'check' : t.tone === 'info' ? 'info' : 'alert'} s={18} /></span>
                        <div><b>{t.title}</b>{t.text && <p>{t.text}</p>}</div>
                        <button onClick={() => close(t.id)} aria-label="Đóng"><Icon n="x" s={14} /></button>
                        <i style={{ animationDuration: `${t.ms}ms` }} />
                    </div>
                ))}
            </div>
            {dlg && (
                <div className="hr-veil top" onMouseDown={(e) => { if (e.target === e.currentTarget) done(null); }}>
                    <div className="hr-ask" role="alertdialog" aria-modal="true">
                        <span className={`hr-ask-ic ${dlg.tone === 'danger' ? 'err' : 'sky'}`}><Icon n={dlg.tone === 'danger' ? 'alert' : 'info'} s={22} /></span>
                        <h3>{dlg.title}</h3>
                        {dlg.text && <p>{dlg.text}</p>}
                        {dlg.reason && (
                            <label className="hr-fld">{dlg.reason.label}{dlg.reason.required && <em>*</em>}
                                <textarea autoFocus rows={3} value={dlg.value} placeholder={dlg.reason.placeholder} onChange={(e) => setDlg({ ...dlg, value: e.target.value })} />
                            </label>
                        )}
                        <div className="hr-ask-btns">
                            <button className="hr-btn ghost" onClick={() => done(null)}>Không</button>
                            <button className={`hr-btn ${dlg.tone === 'danger' ? 'dfill' : ''}`} disabled={blocked} onClick={() => done(dlg.value)}>{dlg.ok || 'Đồng ý'}</button>
                        </div>
                    </div>
                </div>
            )}
        </C.Provider>
    );
}