'use client';
import { downloadCsv, METHOD, useGet, vnd, vndShort } from '../_lib/bd';

const rate = (c: number, i: number) => (i > 0 ? Math.round((c / i) * 1000) / 10 : 0);
const tone = (r: number) => (r >= 90 ? '' : r >= 60 ? 'warn' : 'bad');

export default function RevenueTab({ yearId, tick }: { yearId: number; tick: number }) {
    const { data: d, err, loading } = useGet<any>(`revenue?year_id=${yearId}`, tick);
    if (loading && !d) return <div className="bd-empty">Đang tải số liệu thu…</div>;
    if (err) return <div className="bd-card bd-empty">{err}</div>;
    if (!d) return null;
    return (
        <div style={{ display: 'grid', gap: 18 }}>
            <div className="bd-grid">
                <section className="bd-card"><h3>Thu theo nhóm khoản</h3><p>Tính từ chi tiết hóa đơn; số đã thu phân bổ theo tỷ lệ thanh toán của từng hóa đơn.</p>
                    <div className="bd-tbl"><table><thead><tr><th>Nhóm</th><th className="n">Phát hành</th><th className="n">Đã thu</th><th>Tỷ lệ</th></tr></thead><tbody>
                    {d.by_category.map((c: any) => { const r = rate(c.collected, c.invoiced); return <tr key={c.key}><td><b>{c.label}</b></td><td className="n">{vnd(c.invoiced)}</td><td className="n">{vnd(c.collected)}</td><td><div className="bd-prog"><i className={tone(r)} style={{ width: `${Math.min(100, r)}%` }} /></div><small>{r}%</small></td></tr>; })}
                    {!d.by_category.length && <tr><td colSpan={4} className="bd-empty">Chưa có hóa đơn trong năm học này.</td></tr>}</tbody></table></div></section>
                <div style={{ display: 'grid', gap: 18, alignContent: 'start' }}>
                    <section className="bd-card"><h3>Theo khối</h3><p>&nbsp;</p>
                        {d.by_grade.map((g: any) => { const r = rate(g.collected, g.invoiced); return <div key={g.grade} style={{ marginBottom: 12 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Khối {g.grade}</b><span>{vndShort(g.collected)} / {vndShort(g.invoiced)} ({r}%)</span></div><div className="bd-prog"><i className={tone(r)} style={{ width: `${Math.min(100, r)}%` }} /></div></div>; })}</section>
                    <section className="bd-card"><h3>Hình thức thanh toán</h3><p>&nbsp;</p>
                        {d.by_method.map((m: any) => <div key={m.key} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}><span>{METHOD[m.key] ?? m.key} <small>({m.count} phiếu)</small></span><b>{vnd(m.amount)}</b></div>)}
                        {!d.by_method.length && <div className="bd-empty" style={{ padding: 12 }}>Chưa có phiếu thu.</div>}</section>
                </div>
            </div>
            <section className="bd-card">
                <div className="bd-bar"><div><h3 style={{ margin: 0 }}>Thu theo lớp</h3><p style={{ margin: 0 }}>Mỗi học sinh chỉ thuộc một lớp trong năm học nên số liệu các lớp không trùng nhau.</p></div><span className="bd-grow" />
                    <button className="bd-btn" onClick={() => downloadCsv('thu-theo-lop.csv', [['Lớp', 'Khối', 'Học sinh', 'Phát hành', 'Đã thu', 'Tỷ lệ %'], ...d.by_class.map((c: any) => [c.name, c.grade, c.students, c.invoiced, c.collected, rate(c.collected, c.invoiced)])])}>Xuất CSV</button></div>
                <div className="bd-cls">{d.by_class.map((c: any) => { const r = rate(c.collected, c.invoiced); return <div className="bd-cc" key={c.id}><b>{c.name}</b><small>{c.students} học sinh · còn nợ {vndShort(c.invoiced - c.collected)}</small><div className="bd-prog"><i className={tone(r)} style={{ width: `${Math.min(100, r)}%` }} /></div><small style={{ marginTop: 6 }}>Đã thu {r}%</small></div>; })}</div>
            </section>
        </div>
    );
}