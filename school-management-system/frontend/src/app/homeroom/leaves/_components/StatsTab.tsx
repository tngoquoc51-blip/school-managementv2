'use client';
import { fmtDate, Overview, TYPES } from '../_lib/lv';

export default function StatsTab({ ov }: { ov: Overview }) {
    const max = Math.max(...ov.months.map((m) => m.days), 1);
    const tot = Object.values(ov.by_type).reduce((a, b) => a + Number(b), 0) || 1;
    return (
        <div className="lv-grid">
            <div style={{ display: 'grid', gap: 18, minWidth: 0 }}>
                <section className="lv-card"><h3>Số ngày nghỉ có phép theo tháng</h3><p>6 tháng gần nhất, tính theo ngày bắt đầu của đơn đã duyệt.</p>
                    <div className="lv-chart">{ov.months.map((m) => <div className="lv-col" key={m.m} title={`${m.count} đơn · ${m.days} ngày`}><b style={{ fontSize: 12 }}>{m.days}</b><i style={{ height: `${(m.days / max) * 140}px` }} /><small>T{Number(m.m.slice(5))}/{m.m.slice(2, 4)}</small></div>)}</div></section>
                <section className="lv-card"><h3>Học sinh nghỉ nhiều nhất</h3><p>Theo tổng số ngày nghỉ có phép trong năm học.</p>
                    {!ov.top.length ? <div className="lv-empty" style={{ padding: 16 }}>Chưa có dữ liệu.</div> : ov.top.map((t) => <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #e8f0f6' }}><span><b>{t.full_name}</b> <small style={{ color: '#64748b' }}>{t.code}</small></span><span>{t.n} đơn · <b>{t.days} ngày</b></span></div>)}</section>
            </div>
            <div style={{ display: 'grid', gap: 18, alignContent: 'start', minWidth: 0 }}>
                <section className="lv-card"><h3>Đang nghỉ hôm nay</h3><p>Theo các đơn đã duyệt.</p>{!ov.on_leave.length ? <span style={{ color: '#64748b' }}>Không có học sinh nghỉ.</span> : <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{ov.on_leave.map((s) => <span key={s.id} className="lv-pill green" title={`Đến hết ${fmtDate(s.to_date)}`}>{s.full_name}</span>)}</div>}</section>
                <section className="lv-card"><h3>Sắp nghỉ</h3><p>Các đơn đã duyệt có ngày bắt đầu sau hôm nay.</p>{!ov.upcoming.length ? <span style={{ color: '#64748b' }}>Không có.</span> : ov.upcoming.map((s) => <div key={`${s.id}${s.from_date}`} style={{ padding: '5px 0', fontSize: 14 }}><b>{s.full_name}</b> <small style={{ color: '#64748b' }}>{fmtDate(s.from_date)}{s.from_date !== s.to_date ? ` – ${fmtDate(s.to_date)}` : ''}</small></div>)}</section>
                <section className="lv-card"><h3>Cơ cấu loại nghỉ</h3><p>Trong các đơn đã duyệt.</p>{Object.keys(TYPES).map((k) => { const n = Number(ov.by_type[k] ?? 0); return <div key={k} style={{ marginBottom: 10 }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}><span>{TYPES[k]}</span><b>{n}</b></div><div style={{ height: 8, background: '#e1eef8', borderRadius: 99, overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${(n / tot) * 100}%`, background: 'linear-gradient(90deg,#38bdf8,#0284c7)' }} /></div></div>; })}</section>
            </div>
        </div>
    );
}