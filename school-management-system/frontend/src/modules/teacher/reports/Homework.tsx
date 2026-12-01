'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { Kpi, Meter } from '../../admin/reports/charts';
import { fmtDT, nf, pct, trApi, TabProps, useData } from './api';

export default function Homework({ f, tick, focus }: TabProps) {
    const [cs, setCs] = useState<string>(focus?.cs_id ? String(focus.cs_id) : '');
    const [flt, setFlt] = useState('');
    const { data: d, loading, err } = useData(() => trApi.homework({ ...f, cs_id: cs }), [f.year, f.semester, f.teacher_id, cs, tick]);
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const items = d.items.filter((x: any) => !flt || (flt === 'pending' ? x.pending > 0 : flt === 'open' ? !x.overdue : x.overdue && x.submit_rate != null && x.submit_rate < 60));
    const totalSubs = d.items.reduce((a: number, x: any) => a + Number(x.subs), 0);
    const graded = d.items.reduce((a: number, x: any) => a + Number(x.graded), 0);
    const late = d.items.reduce((a: number, x: any) => a + Number(x.late), 0);

    return (
        <>
            <div className="rp-filters">
                <div className="f"><label>Lớp – Môn</label>
                    <select className="st-in" value={cs} onChange={(e) => setCs(e.target.value)}><option value="">Tất cả lớp</option>{d.rows.map((r: any) => <option key={r.cs_id} value={r.cs_id}>{r.class} · {r.subject}</option>)}</select></div>
                <div className="f"><label>Lọc bài</label>
                    <select className="st-in" value={flt} onChange={(e) => setFlt(e.target.value)}><option value="">Tất cả</option><option value="pending">Còn bài chưa chấm</option><option value="open">Đang mở</option><option value="low">Quá hạn, nộp dưới 60%</option></select></div>
                <span className="grow" />
                <div className="acts"><Btn icon="download" onClick={() => trApi.download('homework', { ...f, cs_id: cs })}>Xuất CSV</Btn></div>
            </div>
            <div className="rp-kpis">
                <Kpi label="Bài tập đã giao" value={nf(d.items.length)} sub="trong học kỳ đang chọn" />
                <Kpi label="Lượt nộp" value={nf(totalSubs)} sub={`${nf(late)} nộp muộn`} color="var(--st-accent)" />
                <Kpi label="Đã chấm" value={nf(graded)} color="var(--st-ok)" />
                <Kpi label="Chưa chấm" value={nf(d.pending)} sub="cần chấm sớm" color="var(--st-bad)" />
            </div>
            <Card icon="clipboard" title="Danh sách bài tập" desc="Tiến độ nộp và chấm của từng bài" flush>
                {items.length === 0 ? <Empty icon="clipboard" text="Không có bài tập phù hợp" /> : (
                    <div className="st-tw"><table className="st-table">
                        <thead><tr><th>Bài tập</th><th>Lớp</th><th>Hạn nộp</th><th>Đã nộp</th><th>Muộn</th><th>Chấm</th><th>Điểm TB</th></tr></thead>
                        <tbody>{items.map((x: any) => (
                            <tr key={x.id}><td><b>{x.title}</b><div className="rp-note">{x.subject}</div></td><td>{x.class}</td>
                                <td>{fmtDT(x.due_at)} {x.overdue ? <Badge>Hết hạn</Badge> : <Badge kind="info">Đang mở</Badge>}</td>
                                <td style={{ minWidth: 130 }}><div>{x.subs}/{x.size} <small className="rp-note">({pct(x.submit_rate)})</small></div><Meter value={x.submit_rate || 0} warnBelow={60} /></td>
                                <td>{x.late || 0}</td>
                                <td>{x.pending > 0 ? <Badge kind="warn">{x.pending} chưa chấm</Badge> : <Badge kind="ok">Đã xong</Badge>}</td><td>{nf(x.av, 2)}</td></tr>))}</tbody></table></div>
                )}
            </Card>
        </>
    );
}