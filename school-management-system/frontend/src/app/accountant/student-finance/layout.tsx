import type { ReactNode } from 'react';
import FinanceFrame from '@/modules/accountant-finance/FinanceFrame';

export const metadata = { title: 'Hồ sơ tài chính học sinh | Kế toán' };

export default function StudentsFinanceLayout({ children }: { children: ReactNode }) {
    return <FinanceFrame>{children}</FinanceFrame>;
}