'use client';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { api, qs, vnd, fmtDateTime, METHOD, PAY_STATUS, downloadCsv } from '../_lib/cs';
import { Empty, ErrorBox, Loading, Pager } from '../../periods/_components/ui';

export function PaymentsTab({ code, onErr }: { code: string; onErr: (m: string) => void }) {
    const [f, setF] = useState({ status: '', method: '', q: '', unreconciled: false, page: 1 }); const [text, setText] = useState('');
    const [data, setData] = useState<any>(null); const [err, setErr] = useState(''); const [loading, setLoading] = useState(true);
    useEffect(() => { const t = setTimeout(() => setF((o) => ({ ...o, q: text, page: 1 })), 300); return () => clearTimeout(t); }, [text]);
    useEffect(() => {
        let live = true; setLoading(true);
        api(`closing/periods/${code}/payments?${qs({ status: f.status, method: f.method, q: f.q, unreconciled: f.unreconciled ? 1 : '', page: f.page, per_page: 15 })}`).then((d) => live && (setData(d), setErr(''))).catch((e) => live && setErr(e.message)).finally(() => live && setLoading(false));
        return () => { live = false; };
    }, [code, f.status, f.method, f.q, f.unreconciled, f.page]);
    const exportAll = async () => {
        try { const d: any = await api(`closing/periods/${code}/payments?${qs({ status: f.status, method: f.method, q: f.q, unreconciled: f.unreconciled ? 1 : '', per_page: 1000 })}`);
            downloadCsv(`phieu-thu-${code}.csv`, d.items.map((x: any) => ({ SoPhieu: x.receipt_code, NgayThu: x.paid_at, MaHS: x.student_code, HoTen: x.full_name, HoaDon: x.invoice_code, PhuongThuc: METHOD[x.method] || x.method, SoTien: x.amount, TrangThai: PAY_STATUS[x.status]?.label, DoiSoat: x.reconciled ? 'Đã' : 'Chưa' }))); }
        catch (e: any) { onErr(e.message); }
    };
    return (
        <div>
            <div className="pd-toolbar cs-tool">
                <input className="pd-in" placeholder="Tìm số phiếu, tên hoặc mã học sinh…" value={text} onChange={(e) => setText(e.target.value)} />
                <select className="pd-in" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value, page: 1 })}><option value="">Mọi trạng thái</option><option value="confirmed">Đã xác nhận</option><option value="pending">Chờ xác nhận</option><option value="rejected">Từ chối</option></select>
                <select className="pd-in" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value, page: 1 })}><option value="">Mọi phương thức</option>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <label className="cs-chk"><input type="checkbox" checked={f.unreconciled} onChange={(e) => setF({ ...f, unreconciled: e.target.checked, page: 1 })} /> Chưa đối soát</label>
                <button className="pd-btn ghost" onClick={exportAll}>Xuất CSV</button>
            </div>
            {err ? <ErrorBox msg={err} /> : loading && !data ? <Loading /> : data && (
                data.items.length === 0 ? <Empty text="Không có phiếu thu phù hợp." /> : (
                    <>
                        <div className="pd-tw"><table className="pd-table"><thead><tr><th>Số phiếu</th><th>Học sinh</th><th>Phương thức</th><th className="n">Số tiền</th><th>Trạng thái</th><th>Đối soát</th></tr></thead>
                            <tbody>{data.items.map((x: any) => (
                                <tr key={x.id}><td><b className="pd-mono">{x.receipt_code}</b><small>{fmtDateTime(x.paid_at)}</small></td><td><b>{x.full_name}</b><small>{x.student_code} · {x.invoice_code}</small></td><td>{METHOD[x.method] || x.method}</td><td className="n"><b>{vnd(x.amount)}</b></td>
                                    <td><span className={`pd-chip ${PAY_STATUS[x.status]?.tone}`}>{PAY_STATUS[x.status]?.label}</span>{x.reject_reason && <small>{x.reject_reason}</small>}</td>
                                    <td>{x.method !== 'bank_transfer' ? <span className="pd-muted">—</span> : x.reconciled ? <span className="pd-chip ok">Đã đối soát</span> : x.status === 'confirmed' ? <Link href="/accountant/receipts?tab=recon" className="pd-chip warn">Chưa đối soát</Link> : <span className="pd-muted">—</span>}</td></tr>))}</tbody></table></div>
                        <div className="cs-foot"><span>{data.total.toLocaleString('vi-VN')} phiếu · tổng {vnd(data.sum)}</span><Pager page={data.page} pages={data.pages} onChange={(p) => setF({ ...f, page: p })} /></div>
                    </>
                )
            )}
        </div>
    );
}