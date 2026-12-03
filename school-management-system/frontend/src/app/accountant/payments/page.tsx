
'use client';
// Phiếu chi – Tổng quan (/accountant/payments). Layout đã lo khung nên trang này không tự bọc.
import Link from 'next/link';
import React, { useState } from 'react';
import { BarsIO, Card, CatDot, Donut, ErrorBox, Ico, Loading, Pill, StatusPill, VoucherDrawer, Voucher, ACTION, dt, num, short, useLoad, usePv, vc, vnd, Meter } from './_pv';
import { useRouter } from 'next/navigation';
import PvTheme from './pvTheme';

type Ov = {
    kpi: { draft: number; pending: number; pending_sum: number; approved: number; approved_sum: number; overdue: number; paid_month: number; paid_month_n: number; paid_year: number; paid_year_n: number; thu_month: number; budget_total: number; budget_used: number; budget_pct: number | null };
    series: { month: string; chi: number; thu: number }[]; by_category: { name: string; color: string; sum: number }[]; queue: Voucher[];
    activity: { id: number; action: string; to: string | null; actor: string; note: string | null; at: string | null; code: string; payee: string; amount: number; voucher_id: number }[];
    budget_alerts: { category_id: number; name: string; amount: number; committed: number; pct: number | null; level: string }[];
};
type Sg = { type: string; level: string; title: string; text: string; amount: number; ref_id?: number; voucher_id?: number; action: string };

export default function PaymentsHome() {
    const { yearId } = usePv(); const router = useRouter(); const [open, setOpen] = useState(0);
    const { data: o, err, loading, reload } = useLoad(() => vc<Ov>(`overview?year_id=${yearId}`), [yearId]);
    const { data: sg } = useLoad(() => vc<{ data: Sg[] }>(`suggestions?year_id=${yearId}`), [yearId]);
    if (loading && !o) return <Loading text="Đang tổng hợp số liệu…" />;
    if (err || !o) return <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} />;
    const k = o.kpi; const B = '/accountant/payments';
    const go = (s: Sg) => { if (s.action === 'create_refund') router.push(`${B}/tao-moi?ref_id=${s.ref_id}`); else if (s.action === 'budget') router.push(`${B}/ngan-sach`); else if (s.voucher_id) setOpen(s.voucher_id); };
    return (
        <div className="ta-page">
            <PvTheme />
            <div className="pv-kpis">
                <div className="pv-kpi hero"><div className="top"><small>Đã chi tháng này</small><span className="ic"><Ico n="coin" size={17} /></span></div><b>{vnd(k.paid_month)}</b><em>{num(k.paid_month_n)} phiếu · thu tháng {short(k.thu_month)}</em></div>
                <Link href={`${B}/can-duyet`} className="pv-kpi t-amber"><div className="top"><small>Chờ duyệt</small><span className="ic"><Ico n="clock" size={17} /></span></div><b>{num(k.pending)}</b><em>{vnd(k.pending_sum)}</em></Link>
                <Link href={`${B}/can-duyet`} className="pv-kpi t-sky"><div className="top"><small>Chờ chi tiền</small><span className="ic"><Ico n="coin" size={17} /></span></div><b>{num(k.approved)}</b><em>{vnd(k.approved_sum)}</em></Link>
                <Link href={`${B}/danh-sach?overdue=1`} className="pv-kpi t-rose"><div className="top"><small>Quá hạn xử lý</small><span className="ic"><Ico n="alert" size={17} /></span></div><b>{num(k.overdue)}</b><em>phiếu cần xử lý gấp</em></Link>
                <Link href={`${B}/ngan-sach`} className="pv-kpi t-gold"><div className="top"><small>Đã chi cả năm</small><span className="ic"><Ico n="stats" size={17} /></span></div><b>{vnd(k.paid_year)}</b><em>{num(k.paid_year_n)} phiếu{k.budget_pct !== null ? ` · ${k.budget_pct}% ngân sách` : ''}</em></Link>
            </div>
            <div className="pv-grid g21">
                <Card title="Thu – chi 6 tháng gần nhất" sub="Thu lấy từ phiếu thu học phí đã xác nhận; chi là phiếu chi đã chi tiền" right={<Link href={`${B}/bao-cao`} className="ta-link">Báo cáo</Link>}>
                    <BarsIO items={o.series.map((s) => ({ label: `T${Number(s.month.slice(5))}/${s.month.slice(2, 4)}`, a: s.thu, b: s.chi }))} />
                </Card>
                <Card title="Chi theo danh mục" sub="Cả năm học (đã chi)">{o.by_category.length ? <Donut items={o.by_category.map((c) => ({ label: c.name, n: c.sum, color: c.color }))} /> : <p className="ta-mute">Chưa có phiếu nào được chi trong năm học này.</p>}</Card>
            </div>
            <div className="pv-grid g2">
                <Card title="Cần chú ý" sub="Gợi ý tự động từ dữ liệu hệ thống" right={<Pill tone={sg?.data.length ? 'amber' : 'green'}>{sg?.data.length || 0}</Pill>}>
                    {!sg?.data.length ? <div className="pv-ok"><Ico n="check" size={20} />Không có việc tồn đọng.</div> : <div className="pv-alerts">{sg.data.slice(0, 8).map((s, i) => <button key={i} className={`pv-alert t-${s.level}`} onClick={() => go(s)}><Ico n="alert" size={18} /><div>{s.title}<span>{s.text}</span></div></button>)}</div>}
                    {o.budget_alerts.length > 0 && <><h4 className="pv-h4">Ngân sách cần theo dõi</h4>{o.budget_alerts.slice(0, 3).map((b) => <div key={b.category_id} style={{ marginBottom: 10 }}><b style={{ fontSize: 13 }}>{b.name}</b><Meter used={b.committed} total={b.amount} /></div>)}</>}
                </Card>
                <Card title="Hàng đợi xử lý" sub="Phiếu chờ duyệt hoặc chờ chi tiền, gấp nhất trước" right={<Link href={`${B}/can-duyet`} className="ta-link">Xem tất cả</Link>}>
                    {o.queue.length === 0 ? <p className="ta-mute">Không có phiếu nào đang chờ.</p> : <ul className="pv-list">{o.queue.map((v) => (
                        <li key={v.id}><button onClick={() => setOpen(v.id)} className="pv-li"><div><b>{v.payee_name}</b><small>{v.code} · <CatDot c={v.cat_color} name={v.cat_name} /></small></div><div style={{ textAlign: 'right' }}><b className="pv-money">{vnd(v.total_amount)}</b><StatusPill v={v} /></div></button></li>))}</ul>}
                </Card>
            </div>
            <Card title="Hoạt động gần đây"><ul className="pv-tl">{o.activity.length === 0 && <li className="ta-mute">Chưa có hoạt động.</li>}{o.activity.map((a) => <li key={a.id} className={a.action}><i /><div><b>{ACTION[a.action] || a.action}</b> <button className="ta-link" onClick={() => setOpen(a.voucher_id)}>{a.code}</button> · {a.payee} · {vnd(a.amount)}<small>{a.actor} · {dt(a.at)}</small></div></li>)}</ul></Card>
            <style>{`.pv-list{display:flex;flex-direction:column;gap:8px}.pv-li{width:100%;display:flex;justify-content:space-between;gap:10px;text-align:left;background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px 12px;cursor:pointer}.pv-li small{display:block;color:var(--mute);font-size:12px}.pv-li:hover{border-color:#2dd4bf}`}</style>
            {open > 0 && <VoucherDrawer id={open} onClose={() => setOpen(0)} onChanged={reload} onEdit={(id) => router.push(`${B}/tao-moi?id=${id}`)} />}
        </div>
    );
}