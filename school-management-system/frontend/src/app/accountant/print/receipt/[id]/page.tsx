'use client';
// Đặt tại: frontend/src/app/accountant/print/receipt/[id]/page.tsx
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PrintPortal } from '@/modules/accountant/studentFinance/ui';
import '@/modules/accountant/studentFinance/print.css';
import { actionsApi } from '@/modules/accountant/studentFinance/actions.service';
import { ReceiptData } from '@/modules/accountant/studentFinance/actions.types';
import { errMsg } from '@/modules/accountant/studentFinance/service';
import { fmtDate, fmtDateTime, fmtMoney, METHOD_LABEL, TERM_LABEL } from '@/modules/accountant/studentFinance/types';
import { moneyToWords } from '@/modules/accountant/studentFinance/vn';

export default function ReceiptPrintPage() {
    const { id } = useParams<{ id: string }>();
    const [d, setD] = useState<ReceiptData | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => { actionsApi.receipt(Number(id)).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [id]);

    if (err) return <PrintPortal><div className="pr-root"><div className="pr-paper">{err}</div></div></PrintPortal>;
    if (!d) return <PrintPortal><div className="pr-root"><div className="pr-paper">Đang tải phiếu thu...</div></div></PrintPortal>;
    const { payment: p, invoice: i, student: s, school: sc } = d;
    const cancelled = p.status === 'cancelled' || p.status === 'rejected';

    return (
        <PrintPortal><div className="pr-root">
            <div className="pr-tools">
                <a className="alt" href="#" onClick={(e) => { e.preventDefault(); window.close(); }}>Đóng</a>
                <button onClick={() => window.print()}>🖨 In phiếu thu</button>
            </div>
            <div className="pr-paper">
                <div className="pr-head">
                    <div><h4>{sc.school_name || 'Trường THPT'}</h4><small>{sc.school_address}</small><small>ĐT: {sc.hotline}</small></div>
                    <div style={{ textAlign: 'right' }}><b>Số: {p.receipt_code}</b><small>Ngày {fmtDate(p.paid_at)}</small>{cancelled && <div className="pr-stamp">ĐÃ HỦY</div>}</div>
                </div>
                <div className="pr-title">Phiếu thu</div>
                <div className="pr-sub">Năm học {d.year_label}</div>

                <div className="pr-line"><b>Họ tên học sinh:</b><span>{s.full_name} (Mã {s.code})</span></div>
                <div className="pr-line"><b>Lớp:</b><span>{d.class_name || '—'}</span></div>
                <div className="pr-line"><b>Người nộp:</b><span>{p.payer_note || 'Phụ huynh / học sinh'}</span></div>
                <div className="pr-line"><b>Nội dung thu:</b><span>{i.title} ({TERM_LABEL[i.term] || i.term}) – HĐ {i.code}</span></div>
                <div className="pr-line"><b>Hình thức:</b><span>{METHOD_LABEL[p.method] || p.method}{p.reference ? ` – Mã GD: ${p.reference}` : ''}</span></div>

                <table className="pr-tbl"><thead><tr><th>Khoản thu trong hóa đơn</th><th className="r">SL</th><th className="r">Đơn giá</th><th className="r">Thành tiền</th></tr></thead>
                    <tbody>{d.lines.map((l) => <tr key={l.id}><td>{l.description}</td><td className="r">{l.quantity}</td><td className="r">{fmtMoney(l.unit_price)}</td><td className="r">{fmtMoney(l.amount)}</td></tr>)}
                    <tr><td colSpan={3} className="r">Tổng hóa đơn (sau giảm {fmtMoney(i.discount)})</td><td className="r"><b>{fmtMoney(i.total)}</b></td></tr></tbody></table>

                <div className="pr-line"><b>Số tiền thu lần này:</b><span className="pr-money">{fmtMoney(p.amount)}</span></div>
                <div className="pr-line"><b>Bằng chữ:</b><span><i>{moneyToWords(p.amount)}</i></span></div>
                <div className="pr-line"><b>Đã thu lũy kế / Còn lại:</b><span>{fmtMoney(d.invoice_paid)} / {fmtMoney(d.invoice_balance)}</span></div>

                <div className="pr-sign">
                    <div><b>Người nộp tiền</b><i>(Ký, ghi rõ họ tên)</i></div>
                    <div><b>{sc.receipt_accountant || 'Kế toán thu'}</b><i>(Ký, ghi rõ họ tên)</i><div style={{ marginTop: 40 }}>{p.confirmed_by}</div></div>
                    <div><b>{sc.receipt_treasurer || 'Thủ quỹ'}</b><i>(Ký, đóng dấu)</i></div>
                </div>
                <div className="pr-foot">{sc.receipt_footer}<br />In lúc {fmtDateTime(new Date().toISOString())}</div>
            </div>
        </div></PrintPortal>
    );
}