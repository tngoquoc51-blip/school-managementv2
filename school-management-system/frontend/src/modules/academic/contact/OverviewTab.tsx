'use client';

import { useEffect, useState } from 'react';
import { academicContact } from '@/services/academicContact';
import { Badge, Bar, Empty, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { Av } from './ui';
import { STATUS, ago, errMsg, span } from './lib';
import type { CtCtx } from './lib';

export default function OverviewTab({ ctx }: { ctx: CtCtx }) {
    const [d, setD] = useState<any>(null);
    const [err, setErr] = useState('');
    useEffect(() => { setErr(''); setD(null); academicContact.overview().then((r) => setD(r.data)).catch((e) => setErr(errMsg(e))); }, [ctx.tick]);

    if (err) return <div className="ex-card"><Empty icon="alert" title="Không tải được tổng quan" text={err} action={<button className="ex-btn pri" onClick={ctx.bump}>Thử lại</button>} /></div>;
    if (!d) return <Spinner />;
    const c = d.counts; const max = Math.max(1, ...d.series.map((x: any) => x.n)); const tmax = Math.max(1, ...d.topics.map((x: any) => x.n));

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="ex-kpis">
                <button className="ex-kpi red ct-kpi" onClick={() => ctx.go('inbox', { filter: { status: 'new' } })}><div className="ex-kpi-i">✉</div><div><span>Tin mới chưa nhận</span><b>{c.new}</b><small>Cần phân công và trả lời</small></div></button>
                <button className="ex-kpi amber ct-kpi" onClick={() => ctx.go('inbox', { filter: { status: 'working' } })}><div className="ex-kpi-i">⏳</div><div><span>Đang xử lý</span><b>{c.working}</b><small>Đã có người nhận</small></div></button>
                <button className="ex-kpi red ct-kpi" onClick={() => ctx.go('inbox', { filter: { overdue: true } })}><div className="ex-kpi-i">⚠</div><div><span>Quá hạn {d.sla_hours} giờ</span><b>{d.overdue}</b><small>Chưa phản hồi đúng cam kết</small></div></button>
                <button className="ex-kpi indigo ct-kpi" onClick={() => ctx.go('inbox', { filter: { status: 'open', assigned: 'none' } })}><div className="ex-kpi-i">👤</div><div><span>Chưa giao người</span><b>{d.unassigned}</b><small>Tin đang mở, chưa có người phụ trách</small></div></button>
                <Kpi tone="green" icon="history" label="Phản hồi trung bình (30 ngày)" value={<span style={{ fontSize: 22 }}>{span(d.avg_response_minutes)}</span>} hint="Từ lúc gửi đến lần trả lời đầu" />
                <Kpi tone="cyan" icon="calendar" label="Nhận hôm nay" value={d.today} hint={`Tổng ${c.total} tin từ trước đến nay`} />
            </div>

            <div className="ex-cols">
                <div className="ex-card"><div className="ex-card-h"><h3>Tin nhắn 14 ngày gần đây</h3></div>
                    <div className="ct-bars">{d.series.map((x: any) => (
                        <div key={x.date} className="ct-bar" title={`${x.date.split('-').reverse().join('/')}: ${x.n} tin`}><b>{x.n || ''}</b><i style={{ height: `${Math.max(x.n ? 8 : 2, (x.n / max) * 100)}%` }} /><span>{x.date.slice(8)}</span></div>
                    ))}</div></div>
                <div className="ex-card"><div className="ex-card-h"><h3>Theo chủ đề</h3></div>
                    {d.topics.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có dữ liệu.</p> : <div className="ex-list">{d.topics.map((t: any) => (
                        <div key={t.topic} className="ct-hbar"><b>{t.topic}</b><Bar value={(t.n / tmax) * 100} /><b>{t.n}</b></div>))}</div>}</div>
            </div>

            <div className="ex-cols">
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Tin mới cần xử lý</h3><button className="ex-btn sm" onClick={() => ctx.go('inbox', { filter: { status: 'open' } })}>Mở hộp thư</button></div>
                    {d.latest.length === 0 ? <div className="ex-okbox">Không có tin mới. Hộp thư đang gọn gàng.</div> : (
                        <div className="ex-list">{d.latest.map((m: any) => (
                            <div key={m.id} className="ex-row" style={{ cursor: 'pointer' }} onClick={() => ctx.go('inbox', { open: m.id })}>
                                <Av name={m.full_name} /><div className="ex-row-m"><b>{m.full_name}{Number(m.priority) === 1 && <span className="ct-flag">Ưu tiên</span>}</b><small className="ct-snip" style={{ display: 'block' }}>{m.message}</small></div>
                                <div style={{ textAlign: 'right' }}><Badge tone="indigo">{m.topic}</Badge><small style={{ display: 'block', color: 'var(--ex-mut)', marginTop: 4 }}>{ago(m.created_at)}</small></div>
                            </div>))}</div>
                    )}
                </div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Khối lượng việc đang mở</h3></div>
                    {d.workload.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có tin nào được giao. Mở một tin và chọn người phụ trách.</p> : <div className="ex-list">{d.workload.map((w: any) => (
                        <div key={w.u} className="ex-row"><Av name={w.name} size={36} /><div className="ex-row-m"><b>{w.name}</b><small>{w.u}</small></div><b>{w.n} tin</b></div>))}</div>}
                    <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}><Badge tone={STATUS.done.tone}>{STATUS.done.label}: {c.done}</Badge><Badge tone={STATUS.spam.tone}>{STATUS.spam.label}: {c.spam}</Badge></div>
                </div>
            </div>
        </div>
    );
}