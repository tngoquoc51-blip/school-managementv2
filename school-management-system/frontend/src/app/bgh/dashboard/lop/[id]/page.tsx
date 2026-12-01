'use client';

import { useParams } from 'next/navigation';
import React, { useMemo, useState } from 'react';
import { useDx, n0, n1, pc, money, csv, LEVEL_COLOR, CONDUCT_COLOR, FLAG_SHORT, ago } from '../../_lib/api';
import { useDash } from '../../_lib/ctx';
import { Card, Empty, ErrorBox, Head, Initials, Kpi, LevelPill, PageSkeleton, Pill, Tabs } from '../../_ui/kit';
import { Bars, Donut, Legend, Line } from '../../_ui/charts';

export default function ClassDetail() {
    const { id } = useParams<{ id: string }>();
    const { q, openStudent } = useDash();
    const { data, error, loading, reload } = useDx<any>(`classes/${id}`, q);
    const [tab, setTab] = useState<'hs' | 'mon' | 'gv'>('hs');
    const [f, setF] = useState(''); const [sort, setSort] = useState('code');
    const students = useMemo(() => {
        const r = (data?.students || []).filter((s: any) => !f || (s.name + s.code).toLowerCase().includes(f.toLowerCase()));
        return [...r].sort((a: any, b: any) => sort === 'avg' ? (b.avg ?? 0) - (a.avg ?? 0) : sort === 'risk' ? b.risk - a.risk : sort === 'debt' ? b.debt - a.debt : a.code.localeCompare(b.code));
    }, [data, f, sort]);
    if (loading && !data) return <PageSkeleton rows={2} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const k = data.class;
    const lv = Object.entries(k.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }));
    const cd = Object.entries(k.conduct).map(([label, value]) => ({ label, value: value as number, color: CONDUCT_COLOR[label] }));
    return (
        <>
            <Head back={{ href: '/bgh/dashboard/lop', label: 'Danh sách lớp' }} title={`Lớp ${k.name}`} desc={`GVCN ${k.gvcn?.name || 'chưa phân công'}${k.gvcn?.subject ? ` (${k.gvcn.subject})` : ''} · ${k.size} học sinh · Khối ${k.grade}`}
                  right={<button className="dx-btn ghost" onClick={() => csv(`lop-${k.name}.csv`, data.students.map((s: any) => ({ Ma: s.code, HoTen: s.name, DiemTB: s.avg, HocLuc: s.level, HanhKiem: s.conduct, ChuyenCan: s.att_rate, VangKP: s.unexcused, NoHocPhi: s.debt })))}>Xuất danh sách lớp</button>} />
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(5,1fr)' }}>
                <Kpi label="Điểm trung bình" value={n1(k.avg, 2)} note={`${pc(k.pass_rate)} đạt từ TB`} />
                <Kpi label="Giỏi + Khá" value={pc(((k.levels['Giỏi'] + k.levels['Khá']) / Math.max(1, k.size)) * 100, 0)} note={`${k.levels['Giỏi']} giỏi · ${k.levels['Khá']} khá`} />
                <Kpi label="Chuyên cần 30 ngày" value={pc(k.att_rate)} note={`${k.unexcused} buổi vắng không phép (cả năm)`} tone={k.att_rate >= 95 ? 'ok' : 'warn'} />
                <Kpi label="Còn nợ học phí" value={k.debt ? money(k.debt) : '0'} note={`Đã thu ${pc(k.paid_pct)}`} tone={k.debt ? 'warn' : 'ok'} />
                <Kpi label="Cần hỗ trợ" value={k.at_risk} note={`${k.disc_pending} vi phạm chờ duyệt`} tone={k.at_risk ? 'warn' : 'ok'} />
            </div>
            <div className="dx-grid dx-g-3">
                <Card title="Học lực"><div className="dx-flexrow"><Donut data={lv} size={120} thick={16} center={k.size} sub="học sinh" /><Legend data={lv} /></div></Card>
                <Card title="Hạnh kiểm"><div className="dx-flexrow"><Donut data={cd} size={120} thick={16} center={k.size} sub="học sinh" /><Legend data={cd} /></div></Card>
                <Card title="Chuyên cần 30 ngày"><Line height={130} points={data.attendance.map((a: any) => ({ x: a.date.slice(8, 10) + '/' + a.date.slice(5, 7), y: a.rate }))} min={80} max={100} color="var(--dx-teal)" unit="%" /></Card>
            </div>
            <div style={{ margin: '4px 0 12px' }}><Tabs value={tab} onChange={setTab} items={[{ id: 'hs', label: `Học sinh (${data.students.length})` }, { id: 'mon', label: 'Điểm theo môn' }, { id: 'gv', label: 'Giáo viên & cán bộ lớp' }]} /></div>

            {tab === 'hs' && (
                <Card flush actions={undefined}>
                    <div className="dx-filters" style={{ padding: '12px 16px 0' }}><input className="dx-in" placeholder="Tìm tên hoặc mã…" value={f} onChange={(e) => setF(e.target.value)} />
                        <select className="dx-sel" value={sort} onChange={(e) => setSort(e.target.value)}><option value="code">Theo mã</option><option value="avg">Điểm cao → thấp</option><option value="risk">Rủi ro cao trước</option><option value="debt">Nợ nhiều trước</option></select></div>
                    <div className="dx-tbl-wrap"><table className="dx-tbl"><thead><tr><th>Học sinh</th><th className="r">ĐTB</th><th>Học lực</th><th>Hạnh kiểm</th><th className="r">Chuyên cần</th><th className="r">Vắng KP</th><th className="r">Còn nợ</th><th>Dấu hiệu</th></tr></thead>
                        <tbody>{students.map((s: any) => (
                            <tr key={s.id} className="click" onClick={() => openStudent(s.id)}>
                                <td><div className="dx-who"><Initials name={s.name} /><div><b>{s.name}</b><small>{s.code} · {s.gender}</small></div></div></td>
                                <td className="r"><b>{n1(s.avg, 2)}</b></td><td><LevelPill v={s.level} /></td><td><LevelPill v={s.conduct} conduct /></td>
                                <td className="r">{pc(s.att_rate)}</td><td className="r">{s.unexcused}</td><td className="r">{s.debt ? money(s.debt) : '—'}</td>
                                <td><div className="dx-flags">{s.flags.map((x: string) => <Pill key={x} tone="warn">{FLAG_SHORT[x]}</Pill>)}</div></td></tr>))}</tbody></table>
                        {students.length === 0 && <Empty>Không có học sinh phù hợp.</Empty>}</div>
                </Card>
            )}
            {tab === 'mon' && <Card title="Điểm trung bình từng môn" sub="Môn có học sinh dưới trung bình được ghi chú bên cạnh"><Bars max={10} fmt={(v) => n1(v, 2)} items={data.subjects.map((s: any) => ({ label: s.name, sub: `${s.mn}–${s.mx}${Number(s.low) ? ` · ${s.low} em dưới TB` : ''}`, value: Number(s.avg), color: Number(s.avg) < 6.5 ? 'var(--dx-amber)' : 'var(--dx-azure)' }))} /></Card>}
            {tab === 'gv' && (
                <div className="dx-grid dx-g-2">
                    <Card title="Giáo viên bộ môn" flush><table className="dx-tbl"><tbody>{data.teachers.map((t: any, i: number) => <tr key={i}><td><b>{t.subject}</b></td><td>{t.teacher || <span className="dx-muted">Chưa phân công</span>}</td></tr>)}</tbody></table></Card>
                    <Card title="Cán bộ lớp" flush>{data.officers.length === 0 ? <Empty>Chưa bầu cán bộ lớp.</Empty> : <table className="dx-tbl"><tbody>{data.officers.map((o: any, i: number) => <tr key={i} className="click" onClick={() => openStudent(o.id)}><td><b>{o.role}</b></td><td>{o.name}</td><td className="dx-muted">{o.code}</td></tr>)}</tbody></table>}</Card>
                </div>
            )}
        </>
    );
}