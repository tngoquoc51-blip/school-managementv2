'use client';

import { useRouter } from 'next/navigation';
import React, { useMemo, useState } from 'react';
import { useDx, n0, n1, pc, money, csv, LEVEL_COLOR } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, Empty, ErrorBox, Head, PageSkeleton, Pill } from '../_ui/kit';
import { StackBar } from '../_ui/charts';

export default function Classes() {
    const { q } = useDash(); const router = useRouter();
    const { data, error, loading, reload } = useDx<any[]>('classes', q);
    const [grade, setGrade] = useState(0);
    const [sort, setSort] = useState<{ k: string; d: 1 | -1 }>({ k: 'name', d: 1 });
    const rows = useMemo(() => {
        const r = (data || []).filter((k) => !grade || k.grade === grade);
        return [...r].sort((a, b) => (sort.k === 'name' ? a.name.localeCompare(b.name, 'vi') : ((a[sort.k] ?? -1) - (b[sort.k] ?? -1))) * sort.d);
    }, [data, grade, sort]);
    if (loading && !data) return <PageSkeleton rows={1} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const th = (k: string, label: string, cls = '') => <th className={`sort ${cls}`} onClick={() => setSort((s) => ({ k, d: s.k === k ? (-s.d as 1 | -1) : 1 }))}>{label}{sort.k === k ? (sort.d === 1 ? ' ▲' : ' ▼') : ''}</th>;
    return (
        <>
            <Head title="Lớp học" desc="Toàn bộ lớp của năm học, kèm giáo viên chủ nhiệm, kết quả học tập, chuyên cần và công nợ. Bấm vào lớp để xem từng học sinh."
                  right={<><div style={{ display: 'flex', gap: 6 }}>{[0, 10, 11, 12].map((g) => <button key={g} className={`dx-chip ${grade === g ? 'on' : ''}`} onClick={() => setGrade(g)}>{g ? `Khối ${g}` : 'Tất cả'}</button>)}</div>
                      <button className="dx-btn ghost" onClick={() => csv('danh-sach-lop.csv', rows.map((k) => ({ Lop: k.name, GVCN: k.gvcn?.name, SiSo: k.size, DiemTB: k.avg, TiLeDat: k.pass_rate, ChuyenCan: k.att_rate, NoHocPhi: k.debt, CanHoTro: k.at_risk })))}>Xuất CSV</button></>} />
            <Card flush>
                <div className="dx-tbl-wrap"><table className="dx-tbl"><thead><tr>{th('name', 'Lớp')}<th>GVCN</th>{th('size', 'Sĩ số', 'r')}{th('avg', 'Điểm TB', 'r')}<th style={{ width: 150 }}>Học lực</th>{th('att_rate', 'Chuyên cần', 'r')}{th('debt', 'Còn nợ', 'r')}{th('at_risk', 'Cần hỗ trợ', 'r')}{th('rw_points', 'Thi đua', 'r')}</tr></thead>
                    <tbody>{rows.map((k) => (
                        <tr key={k.id} className="click" onClick={() => router.push(`/admin/dashboard/lop/${k.id}`)}>
                            <td><b>{k.name}</b><br /><small className="dx-muted">Khối {k.grade}</small></td>
                            <td>{k.gvcn ? <div className="dx-who"><span className="dx-av">{k.gvcn.name.split(' ').pop()[0]}</span><div><b>{k.gvcn.name}</b><small>{k.gvcn.subject || 'Giáo viên'}</small></div></div> : <Pill tone="bad">Chưa có GVCN</Pill>}</td>
                            <td className="r">{k.size}/{k.capacity}</td><td className="r"><b>{n1(k.avg, 2)}</b></td>
                            <td><StackBar height={8} data={Object.entries(k.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }))} /></td>
                            <td className="r">{pc(k.att_rate)}</td><td className="r">{k.debt ? money(k.debt) : '—'}</td>
                            <td className="r">{k.at_risk ? <Pill tone="warn">{k.at_risk}</Pill> : '—'}</td><td className="r">{n0(k.rw_points)}</td>
                        </tr>))}</tbody></table>{rows.length === 0 && <Empty>Không có lớp nào.</Empty>}</div>
            </Card>
        </>
    );
}