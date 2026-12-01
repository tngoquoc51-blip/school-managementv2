'use client';
// Đặt tại: frontend/src/app/verify/invoice/page.tsx   (trang CÔNG KHAI – không cần đăng nhập)
import { useEffect, useState } from 'react';
import '@/modules/accountant/studentFinance/studentFinance.css';
import '@/modules/accountant/invoices/invoices.css';
import { errMsg } from '@/modules/accountant/studentFinance/service';
import { fmtDate, fmtMoney } from '@/modules/accountant/studentFinance/types';
import { Badge } from '@/modules/accountant/studentFinance/ui';
import { invoiceApi } from '@/modules/accountant/invoices/service';
import { STATE_LABEL, VerifyResult } from '@/modules/accountant/invoices/types';

export default function VerifyInvoicePage() {
    const [code, setCode] = useState(''); const [sig, setSig] = useState('');
    const [res, setRes] = useState<VerifyResult | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);

    const check = async (c = code, s = sig) => {
        if (!c.trim() || !s.trim()) return; setBusy(true); setErr(''); setRes(null);
        try { setRes((await invoiceApi.verify(c.trim(), s.trim())).data); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
    };
    useEffect(() => {
        const p = new URLSearchParams(window.location.search); const c = p.get('code') || ''; const s = p.get('sig') || '';
        setCode(c); setSig(s); if (c && s) check(c, s);
    }, []); // eslint-disable-line

    return (
        <div className="sf-root sf-standalone" style={{ display: 'grid', placeItems: 'start center', padding: '40px 16px' }}>
            <div style={{ width: 'min(560px,100%)' }}>
                <div style={{ textAlign: 'center', marginBottom: 18 }}>
                    <div style={{ fontSize: 40 }}>🧾</div>
                    <h1 style={{ margin: '6px 0', color: '#0b1f4d' }}>Tra cứu hóa đơn điện tử</h1>
                    <p style={{ color: '#64748b', margin: 0 }}>Nhập số hóa đơn và mã xác thực in trên hóa đơn để kiểm tra tính hợp lệ.</p>
                </div>
                <div className="sf-card sf-pane" style={{ display: 'grid', gap: 12 }}>
                    <div className="sf-f"><label>Số hóa đơn</label><input className="sf-in" value={code} onChange={(e) => setCode(e.target.value)} placeholder="VD: HD2324-00001" /></div>
                    <div className="sf-f"><label>Mã xác thực</label><input className="sf-in" value={sig} onChange={(e) => setSig(e.target.value)} placeholder="12 ký tự" /></div>
                    <button className="sf-btn" style={{ justifyContent: 'center' }} disabled={busy || !code.trim() || !sig.trim()} onClick={() => check()}>{busy ? 'Đang kiểm tra...' : 'Kiểm tra'}</button>
                </div>

                {err && <div className="iv-big bad" style={{ marginTop: 16 }}><div className="iv-ico"><span>✕</span></div><b style={{ fontSize: 18 }}>Không hợp lệ</b><p style={{ margin: '6px 0 0' }}>{err}</p></div>}
                {res && <div style={{ marginTop: 16 }}>
                    <div className="iv-big ok"><div className="iv-ico"><span>✓</span></div><b style={{ fontSize: 18 }}>Hóa đơn hợp lệ</b><p style={{ margin: '6px 0 0' }}>Do {res.school_name || 'nhà trường'} phát hành</p></div>
                    <div className="sf-card sf-pane" style={{ marginTop: 12 }}>
                        <div className="sf-row"><span>Số hóa đơn</span><b>{res.code}</b></div>
                        <div className="sf-row"><span>Nội dung</span><b style={{ textAlign: 'right' }}>{res.title}</b></div>
                        <div className="sf-row"><span>Năm học</span><b>{res.year_label}</b></div>
                        <div className="sf-row"><span>Học sinh</span><b>{res.student}</b></div>
                        <div className="sf-row"><span>Ngày lập / Hạn nộp</span><b>{fmtDate(res.issue_date)} / {fmtDate(res.due_date)}</b></div>
                        <div className="sf-row"><span>Tổng phải thu</span><b>{fmtMoney(res.total)}</b></div>
                        <div className="sf-row"><span>Đã thanh toán</span><b>{fmtMoney(res.paid)}</b></div>
                        <div className="sf-row"><span>Tình trạng</span><Badge kind={STATE_LABEL[res.state].kind}>{STATE_LABEL[res.state].label}</Badge></div>
                        {res.hotline && <small style={{ color: '#64748b' }}>Cần hỗ trợ, liên hệ phòng Kế toán: {res.hotline}</small>}
                    </div></div>}
            </div>
        </div>
    );
}