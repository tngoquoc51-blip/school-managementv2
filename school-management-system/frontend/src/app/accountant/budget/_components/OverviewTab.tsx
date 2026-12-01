'use client';
import { Overview, STATUS, monthLabel, vnd, vndShort } from '../_lib/bd';

export default function OverviewTab({ d, go }: { d: Overview; go: (t: string) => void }) {
    const p = d.plan;
    const max = Math.max(...d.months.map((m) => Math.max(m.collected, m.spent)), 1);
    const exp = p?.lines.filter((l) => l.kind === 'expense') ?? [];
    return (
        <div className="bd-grid">
            <div style={{ display: 'grid', gap: 18, minWidth: 0 }}>
                <section className="bd-card">
                    <h3>Thu – chi theo tháng</h3><p>Thực thu từ phiếu thu đã xác nhận và thực chi từ phiếu chi đã duyệt.</p>
                    <div className="bd-chart">{d.months.map((m) => (
                        <div className="bd-col" key={m.m} title={`${monthLabel(m.m)}: thu ${vnd(m.collected)} · chi ${vnd(m.spent)}`}>
                            <div className="pair"><i className="c" style={{ height: `${(m.collected / max) * 100}%` }} /><i className="s" style={{ height: `${(m.spent / max) * 100}%` }} /></div>
                            <small>{monthLabel(m.m)}</small>
                        </div>))}</div>
                    <div className="bd-leg"><span><i style={{ background: '#14a39a' }} />Thực thu</span><span><i style={{ background: '#f59e0b' }} />Thực chi</span></div>
                </section>
                <section className="bd-card">
                    <h3>Mức sử dụng các dòng chi</h3><p>Dòng chi đạt 80% dự toán sẽ được cảnh báo.</p>
                    {!exp.length ? <div className="bd-empty">Chưa có dòng chi.</div> : exp.map((l) => (
                        <div key={l.id} style={{ marginBottom: 14 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}><span>{l.name}</span><b>{vndShort(l.actual)} / {vndShort(l.planned)} ({l.pct}%)</b></div>
                            <div className="bd-prog"><i className={l.pct >= 100 ? 'bad' : l.pct >= 80 ? 'warn' : ''} style={{ width: `${Math.min(100, l.pct)}%` }} /></div>
                        </div>))}
                </section>
            </div>
            <div style={{ display: 'grid', gap: 18, alignContent: 'start', minWidth: 0 }}>
                <section className="bd-card">
                    <h3>Bản dự toán</h3>
                    {p ? (<><p>{p.name}</p><span className={`bd-pill ${STATUS[p.status].tone}`}>{STATUS[p.status].label}</span>
                            <div className="bd-acts"><button className="bd-btn pri" onClick={() => go('plan')}>Mở dự toán</button><button className="bd-btn" onClick={() => go('expenses')}>Phiếu chi</button></div></>)
                        : (<><p>Năm học này chưa có bản dự toán.</p><button className="bd-btn pri" onClick={() => go('plan')}>Tạo bản dự toán</button></>)}
                </section>
                <section className="bd-card">
                    <h3>Cảnh báo & nhắc việc</h3><p>Tự động theo dữ liệu thật.</p>
                    {!d.alerts.length ? <div className="bd-empty" style={{ padding: 16 }}>Không có cảnh báo.</div> : d.alerts.map((a, i) => <div key={i} className={`bd-alert ${a.level}`}>{a.level === 'bad' ? '⛔' : a.level === 'warn' ? '⚠️' : 'ℹ️'} <span>{a.text}</span></div>)}
                </section>
                <section className="bd-card">
                    <h3>Công nợ học phí</h3><p>{d.students} học sinh đang theo học.</p>
                    <div style={{ fontSize: 26, fontWeight: 800, color: d.debt > 0 ? '#b45309' : '#059669' }}>{vnd(d.debt)}</div>
                    <small style={{ color: '#5b7480' }}>Đã phát hành {vnd(d.invoiced)} · đã thu {vnd(d.collected)}</small>
                </section>
            </div>
        </div>
    );
}