'use client';
// Đặt tại: frontend/src/app/accountant/print/invoices/page.tsx   (in hàng loạt: /accountant/print/invoices?codes=HD2324-00001,HD2324-00002)
import { useEffect, useState } from 'react';
import { PrintPortal } from '@/modules/accountant/studentFinance/ui';
import InvoicePaper from '@/modules/accountant/invoices/InvoicePaper';
import { invoiceApi } from '@/modules/accountant/invoices/service';
import { InvDetail } from '@/modules/accountant/invoices/types';

export default function BulkInvoicePrintPage() {
    const [list, setList] = useState<InvDetail[] | null>(null);
    const [failed, setFailed] = useState(0);
    const [origin, setOrigin] = useState('');
    useEffect(() => {
        setOrigin(window.location.origin);
        const codes = (new URLSearchParams(window.location.search).get('codes') || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 100);
        Promise.allSettled(codes.map((c) => invoiceApi.detail(c))).then((rs) => {
            setList(rs.filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled').map((r) => r.value.data));
            setFailed(rs.filter((r) => r.status === 'rejected').length);
        });
    }, []);
    if (!list) return <PrintPortal><div className="pr-root"><div className="pr-paper">Đang tải hóa đơn...</div></div></PrintPortal>;
    return (
        <PrintPortal><div className="pr-root">
            <div className="pr-tools">
                <span style={{ marginRight: 'auto', color: '#12327a', alignSelf: 'center' }}>{list.length} hóa đơn{failed ? ` · ${failed} hóa đơn không tải được` : ''}</span>
                <a className="alt" href="#" onClick={(e) => { e.preventDefault(); window.close(); }}>Đóng</a>
                <button onClick={() => window.print()} disabled={list.length === 0}>🖨 In tất cả</button>
            </div>
            {list.map((d) => <div key={d.invoice.id} style={{ marginBottom: 20 }}><InvoicePaper d={d} origin={origin} /></div>)}
        </div></PrintPortal>
    );
}