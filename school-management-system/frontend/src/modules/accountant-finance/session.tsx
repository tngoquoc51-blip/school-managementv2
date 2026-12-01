'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { errMsg, get } from './api';
import type { Meta, Staff } from './types';
import { Icon, Spinner } from './ui';
import { useToast } from './Toast';

interface Sess { user: Staff; meta: Meta; canWrite: boolean; logout: () => void }
const Ctx = createContext<Sess | null>(null);
export function useSession(): Sess {
    const c = useContext(Ctx);
    if (!c) throw new Error('useSession phải nằm trong SessionProvider');
    return c;
}

/** Nạp thông tin kế toán + danh mục; không có màn hình đăng nhập riêng. */
export function SessionProvider({ children }: { children: ReactNode }) {
    const toast = useToast();
    const [state, setState] = useState<'loading' | 'out' | 'in'>('loading');
    const [user, setUser] = useState<Staff | null>(null);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [fatal, setFatal] = useState('');

    const boot = useCallback(async () => {
        setFatal('');
        try {
            const u = await get<Staff>('/auth/me');
            const m = await get<Meta>('/meta');
            setUser(u); setMeta(m); setState('in');
        } catch (e) {
            const status = (e as { response?: { status?: number } })?.response?.status;
            void status; setFatal(errMsg(e)); setState('out');
        }
    }, []);

    useEffect(() => {
        boot();
        const h = () => { setState('out'); toast.warn('Phiên đăng nhập đã hết hạn', 'Vui lòng tải lại trang.'); };
        window.addEventListener('fx:unauth', h);
        return () => window.removeEventListener('fx:unauth', h);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const logout = useCallback(async () => {
        window.location.href = '/accountant/dashboard';
    }, []);

    if (state === 'loading') return <div className="fx-login"><div className="fx-muted"><Spinner /> &nbsp;Đang tải dữ liệu…</div></div>;
    if (state === 'out' || !user || !meta) return <Failed msg={fatal || 'Máy chủ yêu cầu xác thực. Hãy đặt ACCOUNTANT_AUTH=false trong .env của backend.'} onRetry={() => { setState('loading'); boot(); }} />;
    return <Ctx.Provider value={{ user, meta, canWrite: user.can_write, logout }}>{children}</Ctx.Provider>;
}

function Failed({ msg, onRetry }: { msg: string; onRetry: () => void }) {
    return (
        <div className="fx-login">
            <div className="fx-card" style={{ padding: 28, maxWidth: 460 }}>
                <div className="fx-row"><div className="fx-logo" style={{ width: 48, height: 48 }}><Icon name="alert" size={24} /></div>
                    <div><div className="fx-h2">Không tải được dữ liệu kế toán</div><div className="fx-muted fx-small">{msg}</div></div></div>
                <button className="fx-btn pri" style={{ justifyContent: 'center', height: 44, marginTop: 16, width: '100%' }} onClick={onRetry}><Icon name="refresh" /> Thử lại</button>
            </div>
        </div>
    );
}