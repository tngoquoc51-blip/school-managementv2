'use client';

import { createContext, ReactNode, useCallback, useContext, useRef, useState } from 'react';
import { Btn, Icon, Modal, Portal } from './ui';

type Tone = 'success' | 'error' | 'warn' | 'info';
interface ToastItem { id: number; tone: Tone; title: string; text?: string; ms: number }
interface ToastIn { tone: Tone; title: string; text?: string; ms?: number }
interface ConfirmIn { title: string; text?: string; confirmLabel?: string; tone?: 'danger' | 'primary'; input?: { label: string; placeholder?: string; required?: boolean; initial?: string } }
interface ConfirmOut { ok: boolean; value: string }

interface Api { toast: (t: ToastIn) => void; confirm: (c: ConfirmIn) => Promise<ConfirmOut> }
const Ctx = createContext<Api>({ toast: () => {}, confirm: async () => ({ ok: false, value: '' }) });

export function FeedbackProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);
    const [dlg, setDlg] = useState<(ConfirmIn & { value: string; busyErr?: string }) | null>(null);
    const resolver = useRef<((v: ConfirmOut) => void) | null>(null);

    const close = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);
    const toast = useCallback((t: ToastIn) => {
        const id = Date.now() + Math.random();
        const ms = t.ms ?? (t.tone === 'error' ? 7500 : 4200);
        setItems((l) => [...l.slice(-3), { id, tone: t.tone, title: t.title, text: t.text, ms }]);
        setTimeout(() => close(id), ms);
    }, [close]);

    const confirm = useCallback((c: ConfirmIn) => new Promise<ConfirmOut>((res) => {
        resolver.current = res;
        setDlg({ ...c, value: c.input?.initial ?? '' });
    }), []);

    const finish = (ok: boolean) => {
        if (!dlg) return;
        if (ok && dlg.input?.required && !dlg.value.trim()) { setDlg({ ...dlg, busyErr: 'Vui lòng nhập nội dung.' }); return; }
        resolver.current?.({ ok, value: dlg.value.trim() });
        resolver.current = null;
        setDlg(null);
    };

    return (
        <Ctx.Provider value={{ toast, confirm }}>
            {children}
            <Portal>
                <div className="gn-toasts" aria-live="polite">
                    {items.map((t) => (
                        <div key={t.id} className={`gn-toast ${t.tone}`} role="status">
                            <span className="gn-toast-ic"><Icon n={t.tone === 'success' ? 'check' : t.tone === 'info' ? 'info' : 'alert'} s={18} /></span>
                            <div className="gn-toast-b"><b>{t.title}</b>{t.text && <p>{t.text}</p>}</div>
                            <button onClick={() => close(t.id)} aria-label="Đóng"><Icon n="x" s={15} /></button>
                            <i className="gn-toast-bar" style={{ animationDuration: `${t.ms}ms` }} />
                        </div>
                    ))}
                </div>
            </Portal>
            {dlg && (
                <Modal
                    title={dlg.title}
                    onClose={() => finish(false)}
                    foot={<>
                        <Btn onClick={() => finish(false)}>Hủy</Btn>
                        <Btn kind={dlg.tone === 'danger' ? 'danger' : 'primary'} onClick={() => finish(true)}>{dlg.confirmLabel ?? 'Đồng ý'}</Btn>
                    </>}
                >
                    {dlg.text && <p className="gn-confirm-text">{dlg.text}</p>}
                    {dlg.input && (
                        <label className="gn-field wide">
                            <span>{dlg.input.label}</span>
                            <textarea autoFocus rows={3} value={dlg.value} placeholder={dlg.input.placeholder} onChange={(e) => setDlg({ ...dlg, value: e.target.value, busyErr: undefined })} />
                            {dlg.busyErr && <em className="err">{dlg.busyErr}</em>}
                        </label>
                    )}
                </Modal>
            )}
        </Ctx.Provider>
    );
}

export const useFeedback = () => useContext(Ctx);