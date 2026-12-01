'use client';
// Tab "Báo cáo": số liệu năm, chất lượng xử lý (đúng hạn, thời gian TB), theo loại / cơ quan / người xử lý, xuất CSV.
import React from 'react';
import { BarsIO, Btn, Card, Empty, ErrorBox, HBars, Kpi, Loading, Meter, Ring, dc, downloadCsv, num, pct, qs, useDc, useLoad, type Doc } from './lib';
import { DocRow } from './drawer';

type R = { year: number; months: { m: number; in: number; out: number }[]; by_category: { name: string; color: string; in: number; out: number }[]; by_agency: { name: string; n: number; overdue: number }[];
    by_status: { direction: string; status: string; label: string; n: number }[]; processing: { done: number; avg_days: number | null; on_time_rate: number | null; open: number; overdue: number };
    by_assignee: { name: string; total: number; done: number; open: number; late: number; avg_days: number | null }[]; reads: { n: number; read: number; ack: number }; overdue_docs: Doc[] };

export function TabReport() {
    const { year, tick, openDoc, toast } = useDc();
    const L = useLoad<R>(() => dc<R>(`report${qs({ year })}`), [year, tick]); const r = L.data;
    if (L.err && !r) return <ErrorBox msg={L.err} retry={() => L.reload()} />;
    if (!r) return <Loading rows={6} />;
    const p = r.processing;
    const exp = () => { downloadCsv(`bao-cao-cong-van-${r.year}.csv`, ['Tháng', 'Văn bản đến', 'Văn bản đi/nội bộ'], r.months.map((m) => [`T${m.m}`, m.in, m.out])); toast('Đã xuất báo cáo theo tháng.'); };
    const expAs = () => { downloadCsv(`xu-ly-giao-vien-${r.year}.csv`, ['Người xử lý', 'Được giao', 'Hoàn thành', 'Đang làm', 'Trễ hạn', 'Ngày xử lý TB'], r.by_assignee.map((a) => [a.name, a.total, a.done, a.open, a.late, a.avg_days])); toast('Đã xuất bảng xử lý.'); };
    return (
        <div className="dc-stack-y">
            <section className="dc-kpis k4">
                <Kpi label="Đã xử lý xong" value={num(p.done)} sub="văn bản đến hoàn thành" icon="check" tone="green" />
                <Kpi label="Đúng hạn" value={p.on_time_rate === null ? '—' : `${p.on_time_rate}%`} sub="trong số văn bản có hạn" icon="clock" tone="teal" />
                <Kpi label="Thời gian xử lý TB" value={p.avg_days === null ? '—' : `${p.avg_days} ngày`} sub="từ lúc đến tới khi xong" icon="cal" tone="blue" />
                <Kpi label="Đang mở / quá hạn" value={`${num(p.open)} / ${num(p.overdue)}`} sub="văn bản đến" icon="warn" tone="red" />
            </section>
            <div className="dc-grid g12">
                <div className="span8"><Card title={`Số lượng theo tháng – ${r.year}`} icon="chart" right={<Btn icon="csv" onClick={exp}>Xuất CSV</Btn>}><BarsIO data={r.months.map((m) => ({ m: `${r.year}-${String(m.m).padStart(2, "0")}`, a: m.in, b: m.out }))} /></Card></div>
                <div className="span4"><Card title="Đã xem / xác nhận" icon="check">{r.reads.n ? <div style={{ display: 'grid', placeItems: 'center', gap: 10 }}><Ring value={pct(r.reads.ack, r.reads.n)} sub="đã xác nhận" /><small>Xem {num(r.reads.read)}/{num(r.reads.n)} · Xác nhận {num(r.reads.ack)}/{num(r.reads.n)} lượt gửi</small></div> : <Empty title="Chưa gửi văn bản cho giáo viên" />}</Card></div>
            </div>
            <div className="dc-grid g12">
                <div className="span6"><Card title="Theo loại văn bản" icon="tag">{r.by_category.length ? <HBars rows={r.by_category.map((c) => ({ t: c.name, v: c.in + c.out, c: c.color, sub: `${c.in} đến · ${c.out} đi` }))} /> : <Empty title="Chưa có dữ liệu" />}</Card></div>
                <div className="span6"><Card title="Cơ quan gửi văn bản đến" icon="book">{r.by_agency.length ? <HBars rows={r.by_agency.map((a) => ({ t: a.name, v: a.n, sub: a.overdue ? `${a.overdue} quá hạn` : undefined }))} /> : <Empty title="Chưa có dữ liệu" />}</Card></div>
            </div>
            <Card title="Kết quả xử lý theo người được giao" icon="users" pad={false} right={<Btn icon="csv" onClick={expAs}>Xuất CSV</Btn>}>
                {r.by_assignee.length === 0 ? <Empty icon="users" title="Chưa có phân công" /> : (
                    <div className="dc-tbl-wrap"><table className="dc-tbl"><thead><tr><th>Người xử lý</th><th className="r">Được giao</th><th className="r">Hoàn thành</th><th className="r">Đang làm</th><th className="r">Trễ hạn</th><th className="r">Ngày TB</th><th>Tiến độ</th></tr></thead>
                        <tbody>{r.by_assignee.map((a) => <tr key={a.name}><td><b>{a.name}</b></td><td className="r">{a.total}</td><td className="r ok">{a.done}</td><td className="r">{a.open}</td><td className={`r ${a.late ? 'bad' : ''}`}>{a.late}</td><td className="r">{a.avg_days ?? '—'}</td><td style={{ minWidth: 120 }}><Meter value={pct(a.done, a.total)} /></td></tr>)}</tbody></table></div>)}
            </Card>
            <Card title="Văn bản đến đang quá hạn" icon="warn" pad={false}>{r.overdue_docs.length ? <div className="dc-list">{r.overdue_docs.map((d) => <DocRow key={d.id} d={d} onOpen={openDoc} />)}</div> : <Empty icon="check" title="Không có văn bản quá hạn" />}</Card>
        </div>
    );
}