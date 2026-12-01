'use client';
// Tab "Tổng quan": chỉ số, cảnh báo, biểu đồ đến/đi theo tháng, cơ cấu loại – cơ quan, việc cần xử lý, tải xử lý của giáo viên, theo dõi xác nhận.
import React from 'react';
import { BarsIO, Btn, Card, Donut, Empty, ErrorBox, HBars, Ico, Kpi, Loading, Meter, dc, num, pct, qs, useDc, useLoad, type Overview } from './lib';
import { DocRow } from './drawer';

export function TabOverview() {
    const { year, tick, go, openDoc, openForm } = useDc();
    const L = useLoad<Overview>(() => dc<Overview>(`overview${qs({ year })}`), [year, tick]);
    const o = L.data;
    if (L.err && !o) return <ErrorBox msg={L.err} retry={() => L.reload()} />;
    if (!o) return <Loading rows={6} />;
    const k = o.kpi;
    return (
        <div className="dc-stack-y">
            <section className="dc-kpis">
                <Kpi label="Văn bản đến" value={num(k.in_total)} sub={`${num(k.in_new)} mới · ${num(k.in_done)} đã xong`} icon="inbox" tone="blue" onClick={() => go('den')} />
                <Kpi label="Đang xử lý" value={num(k.in_open)} sub={`${num(k.in_soon)} sắp đến hạn`} icon="clock" tone="teal" onClick={() => go('den', { status: 'open' })} />
                <Kpi label="Quá hạn" value={num(k.in_overdue)} sub="văn bản đến chưa xong" icon="warn" tone="red" onClick={() => go('den', { overdue: '1' })} />
                <Kpi label="Văn bản đi + nội bộ" value={num(k.out_total)} sub={`${num(k.out_issued)} đã phát hành`} icon="send" tone="green" onClick={() => go('di')} />
                <Kpi label="Chờ ký duyệt" value={num(k.out_pending)} sub={`${num(k.out_approved)} chờ phát hành`} icon="stamp" tone="orange" onClick={() => go('xuly')} />
                <Kpi label="Khẩn / cần trả lời" value={`${num(k.urgent_open)} / ${num(k.need_reply)}`} sub={`${num(k.confidential)} văn bản mật`} icon="bell" tone="rose" onClick={() => go('den', { urgency: 'urgent' })} />
            </section>

            {o.alerts.length > 0 && (
                <Card title="Cảnh báo cần chú ý" icon="bell">
                    <ul className="dc-alerts">{o.alerts.map((a) => (
                        <li key={a.key} className={a.level}><span className="ic"><Ico n={a.level === 'info' ? 'bell' : 'warn'} s={16} /></span><div><b>{a.title}</b><small>{a.text}</small></div><button type="button" className="go" onClick={() => go(a.tab, a.filter)}>Xem <Ico n="arrow" s={13} /></button></li>))}</ul>
                </Card>
            )}

            <div className="dc-grid g12">
                <div className="span8"><Card title={`Văn bản đến – đi theo tháng, năm ${o.year}`} icon="chart" right={<div style={{ display: 'flex', gap: 8 }}><Btn icon="plus" onClick={() => openForm('in')}>Vào sổ đến</Btn><Btn kind="primary" icon="edit" onClick={() => openForm('out')}>Soạn văn bản đi</Btn></div>}><BarsIO data={o.series.map((s) => ({ m: s.m, a: s.in, b: s.out }))} /></Card></div>
                <div className="span4"><Card title="Cơ cấu theo loại" icon="tag">{o.categories.length ? <Donut center={num(o.categories.reduce((s, c) => s + c.n, 0))} parts={o.categories.slice(0, 7).map((c) => ({ t: c.name, v: c.n, c: c.color }))} /> : <Empty title="Chưa có dữ liệu" />}</Card></div>
            </div>

            <div className="dc-grid g12">
                <div className="span6"><Card title="Cần ký duyệt" icon="stamp" pad={false} right={<Btn kind="soft" onClick={() => go('xuly')}>Tất cả</Btn>}>{o.approve.length ? <div className="dc-list">{o.approve.map((d) => <DocRow key={d.id} d={d} onOpen={openDoc} />)}</div> : <Empty icon="check" title="Không có văn bản chờ ký" />}</Card></div>
                <div className="span6"><Card title="Quá hạn xử lý" icon="warn" pad={false} right={<Btn kind="soft" onClick={() => go('den', { overdue: '1' })}>Tất cả</Btn>}>{o.overdue.length ? <div className="dc-list">{o.overdue.map((d) => <DocRow key={d.id} d={d} onOpen={openDoc} />)}</div> : <Empty icon="check" title="Không có văn bản quá hạn" />}</Card></div>
            </div>

            <div className="dc-grid g12">
                <div className="span6"><Card title="Văn bản đến chưa phân công" icon="inbox" pad={false}>{o.unassigned.length ? <div className="dc-list">{o.unassigned.map((d) => <DocRow key={d.id} d={d} onOpen={openDoc} />)}</div> : <Empty icon="check" title="Đã phân công hết" />}</Card></div>
                <div className="span6"><Card title="Hoạt động gần đây" icon="list" pad={false}>{o.recent.length ? <div className="dc-list">{o.recent.map((d) => <DocRow key={d.id} d={d} onOpen={openDoc} />)}</div> : <Empty title="Chưa có văn bản" />}</Card></div>
            </div>

            <div className="dc-grid g12">
                <div className="span4"><Card title="Cơ quan gửi nhiều nhất" icon="book">{o.agencies.length ? <HBars rows={o.agencies.map((a) => ({ t: a.name, v: a.n }))} /> : <Empty title="Chưa có dữ liệu" />}</Card></div>
                <div className="span4"><Card title="Khối lượng xử lý của giáo viên" icon="users">{o.workload.length ? <div style={{ display: 'grid', gap: 10 }}>{o.workload.map((w) => <div key={w.teacher_id}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><b>{w.name}</b><span>{w.open} đang làm · {w.done} xong</span></div><Meter value={pct(w.done, w.open + w.done)} /></div>)}</div> : <Empty icon="users" title="Chưa giao việc cho ai" />}</Card></div>
                <div className="span4"><Card title="Theo dõi đã xem / xác nhận" icon="check">{o.reads.length ? <div style={{ display: 'grid', gap: 11 }}>{o.reads.map((r) => <div key={r.id}><div style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.3 }}>{r.symbol} · {r.title.slice(0, 54)}</div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#6580a0', margin: '3px 0' }}><span>Xem {r.read}/{r.n}</span><span>Xác nhận {r.ack}/{r.n}</span></div><Meter value={pct(r.ack, r.n)} /></div>)}</div> : <Empty title="Chưa có văn bản gửi giáo viên" />}</Card></div>
            </div>
        </div>
    );
}