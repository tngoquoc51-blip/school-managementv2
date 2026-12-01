'use client';
// Đặt tại: frontend/src/app/accountant/print/invoice/[code]/page.tsx
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PrintPortal } from '@/modules/accountant/studentFinance/ui';
import InvoicePaper from '@/modules/accountant/invoices/InvoicePaper';
import { invoiceApi } from '@/modules/accountant/invoices/service';
import { InvDetail } from '@/modules/accountant/invoices/types';
import { errMsg } from '@/modules/accountant/studentFinance/service';

export default function InvoicePrintPage() {
    const { code } = useParams<{ code: string }>();
    const [d, setD] = useState<InvDetail | null>(null);
    const [err, setErr] = useState('');
    const [origin, setOrigin] = useState('');
    useEffect(() => { setOrigin(window.location.origin); invoiceApi.detail(code).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [code]);

    if (err) return <PrintPortal><div className="pr-root"><div className="pr-paper">{err}</div></div></PrintPortal>;
    if (!d) return <PrintPortal><div className="pr-root"><div className="pr-paper">Đang tải hóa đơn...</div></div></PrintPortal>;
    return (
        <PrintPortal><div className="pr-root">
            <div className="pr-tools">
                <a className="alt" href="#" onClick={(e) => { e.preventDefault(); window.close(); }}>Đóng</a>
                <button onClick={() => window.print()}>🖨 In hóa đơn</button>
            </div>
            <InvoicePaper d={d} origin={origin} />
        </div></PrintPortal>
    );
}