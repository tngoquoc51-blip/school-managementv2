'use client';

import type { ReactNode } from 'react';
import { SessionProvider } from '@/modules/accountant-finance/session';
import { ToastProvider } from '@/modules/accountant-finance/Toast';

export default function RefundsLayout({ children }: { children: ReactNode }) {
    return (
        <SessionProvider>
            <ToastProvider>
                {children}
            </ToastProvider>
        </SessionProvider>
    );
}
