import type { ReactNode } from 'react';
import FinanceFrame from '@/modules/accountant-finance/FinanceFrame';

export const metadata = { title: 'Ngân hàng đối soát | Kế toán' };

export default function BankLayout({ children }: { children: ReactNode }) {
    return <FinanceFrame>{children}</FinanceFrame>;
}