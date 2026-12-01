'use client';
// Đặt tại: frontend/src/app/accountant/print/statement/[code]/page.tsx
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PrintPortal } from '@/modules/accountant/studentFinance/ui';
import '@/modules/accountant/studentFinance/print.css';
import { actionsApi } from '@/modules/accountant/studentFinance/actions.service';
import { errMsg, studentFinanceApi } from '@/modules/accountant/studentFinance/service';
import { fmtDate, fmtDateTime, fmtMoney, StudentDetail, TERM_LABEL } from '@/modules/accountant/studentFinance/types';
import { INVOICE_STATE } from '@/modules/accountant/studentFinance/ui';
import { moneyToWords } from '@/modules/accountant/studentFinance/vn';

export default function StatementPrintPage() {
    const { code } = useParams<{ code: string }>();
    const year = Number(useSearchParams().get('year')) || undefined;
    const [d, setD] = useState<StudentDetail | null>(null);
    const [sc, setSc] = useState<Record<string, string>>({});
    const [err, setErr] = useState('');
    useEffect(() => {
        studentFinanceApi.detail(code, year).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e)));
        actionsApi.school().then((r) => setSc(r.data)).catch(() => {});
    }, [code, year]);

    if (err) return <PrintPortal><div className="pr-root"><div className="pr-paper">{err}</div></div></PrintPortal>;
    if (!d) return <PrintPortal><div className="pr-root"><div className="pr-paper">Đang tải bảng kê...</div></div></PrintPortal>;
    const { student: s, summary: sm } = d;
    const invs = d.invoices.filter((i) => i.status === 'issued');

    return (
        <PrintPortal><div className="pr-root">
            <div className="pr-tools">
                <a className="alt" href="#" onClick={(e) => { e.preventDefault(); window.close(); }}>Đóng</a>
                <button onClick={() => window.print()}>🖨 In bảng kê</button>
            </div>
            <div className="pr-paper">
                <div className="pr-head">
                    <div><h4>{sc.school_name || 'Trường THPT'}</h4><small>{sc.school_address}</small><small>Phòng Kế toán – ĐT: {sc.hotline}</small></div>
                    <div style={{ textAlign: 'right' }}><small>Ngày lập: {fmtDate(new Date().toISOString())}</small></div>
                </div>
                <div className="pr-title">Bảng kê công nợ học sinh</div>
                <div className="pr-sub">Học sinh: <b>{s.full_name}</b> – Mã: {s.code} – Lớp: {d.class?.name ?? '—'}</div>

                <table className="pr-tbl"><thead><tr><th>Hóa đơn</th><th>Kỳ</th><th>Hạn nộp</th><th className="r">Phải thu</th><th className="r">Đã thu</th><th className="r">Còn nợ</th><th>Tình trạng</th></tr></thead>
                    <tbody>
                    {invs.map((i) => <tr key={i.id}><td>{i.code}</td><td>{TERM_LABEL[i.term] || i.term}</td><td>{fmtDate(i.due_date)}</td><td className="r">{fmtMoney(i.total)}</td>
                        <td className="r">{fmtMoney(i.paid)}</td><td className="r"><b>{fmtMoney(i.balance)}</b></td><td>{INVOICE_STATE[i.state].label}</td></tr>)}
                    <tr><td colSpan={3}><b>Tổng cộng</b></td><td className="r"><b>{fmtMoney(sm.billed)}</b></td><td className="r"><b>{fmtMoney(sm.paid)}</b></td><td className="r"><b>{fmtMoney(sm.debt)}</b></td><td /></tr>
                    </tbody></table>

                <div className="pr-line"><b>Số tiền còn phải nộp:</b><span className="pr-money">{fmtMoney(sm.debt)}</span></div>
                <div className="pr-line"><b>Bằng chữ:</b><span><i>{moneyToWords(sm.debt)}</i></span></div>
                {sm.overdue > 0 && <div className="pr-line"><b>Trong đó quá hạn:</b><span>{fmtMoney(sm.overdue)} (từ {fmtDate(sm.oldest_due)})</span></div>}

                {sm.debt > 0 && <div style={{ marginTop: 10, border: '1px dashed #888', padding: '8px 12px' }}>
                    <b>Thông tin nộp tiền:</b> {sc.bank_name} – STK <b>{sc.account_no}</b> – Chủ TK: {sc.account_name}.<br />
                    {sc.transfer_hint}. Nộp trực tiếp: {sc.office}.</div>}

                <div className="pr-sign" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <div><b>Phụ huynh xác nhận</b><i>(Ký, ghi rõ họ tên)</i></div>
                    <div><b>{sc.receipt_accountant || 'Kế toán'}</b><i>(Ký, đóng dấu)</i></div>
                </div>
                <div className="pr-foot">Bảng kê được lập lúc {fmtDateTime(new Date().toISOString())} theo số liệu trên hệ thống.</div>
            </div>
        </div></PrintPortal>
    );
}