'use client';
// Đặt tại: frontend/src/modules/accountant/invoices/InvoicePaper.tsx
// Mẫu hóa đơn / biên lai điện tử dùng chung cho in một hóa đơn và in hàng loạt.
import '../studentFinance/print.css';
import './invoices.css';
import { fmtDate, fmtMoney, METHOD_LABEL, TERM_LABEL } from '../studentFinance/types';
import { moneyToWords } from '../studentFinance/vn';
import { InvDetail, STATE_LABEL } from './types';

export default function InvoicePaper({ d, origin }: { d: InvDetail; origin: string }) {
    const { invoice: i, student: s, school: sc } = d;
    const st = STATE_LABEL[i.state];
    const stampKind = i.state === 'paid' ? 'ok' : i.state === 'cancelled' ? 'mut' : '';
    const paidPays = d.payments.filter((p) => p.status === 'confirmed');
    return (
        <div className="pr-paper pr-page">
            <div className="pr-head">
                <div><h4>{sc.school_name || 'Trường THPT'}</h4><small>{sc.school_address}</small><small>Phòng Kế toán – ĐT: {sc.hotline}</small></div>
                <div style={{ textAlign: 'right' }}><b>Số: {i.code}</b><small>Ngày lập: {fmtDate(i.issue_date)}</small><small>Hạn nộp: {fmtDate(i.due_date)}</small>
                    {(i.state === 'paid' || i.state === 'cancelled') && <div className={`pr-stamp ${stampKind}`}>{st.label.toUpperCase()}</div>}</div>
            </div>
            <div className="pr-title">Hóa đơn thu phí điện tử</div>
            <div className="pr-sub">Năm học {d.year_label} – {TERM_LABEL[i.term] || i.term}</div>

            <div className="pr-line"><b>Học sinh:</b><span>{s.full_name} (Mã {s.code})</span></div>
            <div className="pr-line"><b>Lớp:</b><span>{d.class?.name ?? '—'}</span></div>
            {(d.profile?.father_name || d.profile?.mother_name) && <div className="pr-line"><b>Phụ huynh:</b><span>{[d.profile?.father_name, d.profile?.mother_name].filter(Boolean).join(' / ')}</span></div>}
            <div className="pr-line"><b>Nội dung:</b><span>{i.title}</span></div>

            <table className="pr-tbl"><thead><tr><th>STT</th><th>Khoản thu</th><th className="r">SL</th><th className="r">Đơn giá</th><th className="r">Giảm</th><th className="r">Thành tiền</th></tr></thead>
                <tbody>
                {i.lines.map((l, n) => <tr key={l.id}><td>{n + 1}</td><td>{l.description}</td><td className="r">{l.quantity}</td><td className="r">{fmtMoney(l.unit_price)}</td><td className="r">{fmtMoney(l.discount)}</td><td className="r">{fmtMoney(l.amount)}</td></tr>)}
                <tr><td colSpan={5} className="r">Tổng tiền hàng</td><td className="r">{fmtMoney(i.subtotal)}</td></tr>
                <tr><td colSpan={5} className="r">Giảm giá / miễn giảm</td><td className="r">{fmtMoney(i.discount)}</td></tr>
                <tr><td colSpan={5} className="r"><b>Tổng phải thu</b></td><td className="r"><b>{fmtMoney(i.total)}</b></td></tr>
                </tbody></table>
            <div className="pr-line"><b>Bằng chữ:</b><span><i>{moneyToWords(i.total)}</i></span></div>

            {paidPays.length > 0 && <>
                <div className="pr-line"><b>Biên lai đã thu:</b></div>
                <table className="pr-tbl"><thead><tr><th>Số biên lai</th><th>Ngày thu</th><th>Hình thức</th><th className="r">Số tiền</th></tr></thead>
                    <tbody>{paidPays.map((p) => <tr key={p.id}><td>{p.receipt_code}</td><td>{fmtDate(p.paid_at)}</td><td>{METHOD_LABEL[p.method] || p.method}</td><td className="r">{fmtMoney(p.amount)}</td></tr>)}</tbody></table>
            </>}
            <div className="pr-line"><b>Đã thu / Còn lại:</b><span className="pr-money">{fmtMoney(i.paid)} / {fmtMoney(i.balance)}</span></div>
            {i.balance > 0 && <div style={{ marginTop: 6 }}><b>Nộp tiền:</b> {sc.bank_name} – STK <b>{sc.account_no}</b> – {sc.account_name}. {sc.transfer_hint}</div>}

            <div className="pr-verify">
                <div style={{ flex: 1 }}><b>Tra cứu tính hợp lệ:</b> truy cập <u>{origin}/verify/invoice</u> và nhập<br />
                    Số hóa đơn: <b>{d.verify.code}</b> &nbsp; Mã xác thực: <b>{d.verify.sig}</b></div>
            </div>
            <div className="pr-sign" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div><b>Phụ huynh / Học sinh</b><i>(Ký, ghi rõ họ tên)</i></div>
                <div><b>{sc.receipt_accountant || 'Kế toán'}</b><i>(Ký, đóng dấu)</i></div>
            </div>
            <div className="pr-foot">{sc.receipt_footer}</div>
        </div>
    );
}