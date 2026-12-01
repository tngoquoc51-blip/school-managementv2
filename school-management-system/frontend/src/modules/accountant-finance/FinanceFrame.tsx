'use client';

import { FINANCE_CSS } from './financeCss';
import { createContext, ReactNode, Suspense, useContext, useEffect, useState } from 'react';
import { SessionProvider } from './session';
import { ToastProvider } from './Toast';

/**
 * Bọc nội dung các trang /accountant/student-finance và /accountant/refunds.
 * Nằm TRONG layout Kế toán sẵn có (cùng thanh menu bên trái) – không còn khung toàn màn hình riêng.
 */
const InFrame = createContext(false);

export default function FinanceFrame({ children }: { children: ReactNode }) {
    const nested = useContext(InFrame);
    const [ready, setReady] = useState(false);
    useEffect(() => setReady(true), []);
    if (nested) return <>{children}</>;
    if (!ready) return null;
    return (
        <div className="fx-root" data-theme="light">
            <style dangerouslySetInnerHTML={{ __html: FINANCE_CSS }} />
            <InFrame.Provider value={true}>
                <ToastProvider>
                    <SessionProvider>
                        <Suspense fallback={null}>
                            <div className="fx-wrap">{children}</div>
                        </Suspense>
                    </SessionProvider>
                </ToastProvider>
            </InFrame.Provider>
        </div>
    );
}