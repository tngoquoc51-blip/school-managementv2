'use client';

import React, { useMemo, useState } from 'react';
import { useDx, n1, csv, PLAN_STATUS } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, Empty, ErrorBox, Head, Initials, Kpi, PageSkeleton, Pill } from '../_ui/kit';

const FLAG: Record<string, string> = { giao_an: 'Giáo án tồn', du_gio: 'Dự giờ chưa đạt', qua_tai: 'Quá tải tiết' };

export default function Teachers() {
    const { q, openTeacher } = useDash();
    const { data, error, loading, reload } = useDx<any>('teachers', q);
    const [f, setF] = useState(''); const [subject, setSubject] = useState(''); const [only, setOnly] = useState<'' | 'gvcn' | 'flag'>(''); const [sort, setSort] = useState('name');
    const rows = useMemo(() => {
        let r: any[] = data?.items || [];
        if (f) r = r.filter((t) => (t.name + t.code).toLowerCase().includes(f.toLowerCase()));
        if (subject) r = r.filter((t) => t.subject === subject);
        if (only === 'gvcn') r = r.filter((t) => t.homeroom); if (only === 'flag') r = r.filter((t) => t.flags.length);
        const k = sort; return [...r].sort((a, b) => k === 'name' ? a.name.localeCompare(b.name, 'vi') : (Number(b[k] ?? 0) - Number(a[k] ?? 0)));
    }, [data, f, subject, only, sort]);
    if (loading && !data) return <PageSkeleton rows={1} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const S = data.summary; const subjects = Array.from(new Set((data.items as any[]).map((t) => t.subject).filter(Boolean))).sort() as string[];
    return (
        <>
            <Head title="Đội ngũ giáo viên" desc="Tải giảng dạy, giáo án, kết quả dự giờ và điểm trung bình các lớp của từng giáo viên. Bấm vào giáo viên để xem hồ sơ điều hành."
                  right={<button className="dx-btn ghost" onClick={() => csv('giao-vien.csv', rows.map((t) => ({ Ma: t.code, HoTen: t.name, Mon: t.subject, GVCN: t.homeroom?.name, SoLop: t.classes, SoTiet: t.periods, GiaoAn: t.plans_total, DuGio: t.obs_n, DiemDuGio: t.obs_avg, DiemTBLopDay: t.student_avg })))}>Xuất CSV</button>} />
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(5,1fr)' }}>
                <Kpi label="Giáo viên" value={S.total} note={`${S.homeroom} làm chủ nhiệm`} /><Kpi label="Tiết TB / tuần" value={S.avg_periods ?? '—'} note={`Cao nhất ${S.max_periods ?? '—'} tiết`} />
                <Kpi label="Giáo án chờ duyệt" value={S.plans_pending} note="Cần Ban giám hiệu" tone={S.plans_pending ? 'warn' : 'ok'} /><Kpi label="Lượt dự giờ" value={S.obs_total} note={`Điểm TB ${S.obs_avg}/100`} /><Kpi label="Cần chú ý" value={S.flagged} note="Có ít nhất 1 dấu hiệu" tone={S.flagged ? 'warn' : 'ok'} />
            </div>
            <div className="dx-filters"><input className="dx-in" placeholder="Tìm tên hoặc mã giáo viên…" value={f} onChange={(e) => setF(e.target.value)} />
                <select className="dx-sel" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Mọi môn</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select>
                <select className="dx-sel" value={sort} onChange={(e) => setSort(e.target.value)}><option value="name">Theo tên</option><option value="periods">Nhiều tiết nhất</option><option value="student_avg">Điểm lớp dạy cao nhất</option><option value="obs_avg">Điểm dự giờ cao nhất</option></select>
                <button className={`dx-chip ${only === 'gvcn' ? 'on' : ''}`} onClick={() => setOnly(only === 'gvcn' ? '' : 'gvcn')}>Chủ nhiệm</button><button className={`dx-chip ${only === 'flag' ? 'on' : ''}`} onClick={() => setOnly(only === 'flag' ? '' : 'flag')}>Cần chú ý</button></div>
            <Card flush>
                {rows.length === 0 ? <Empty>Không có giáo viên phù hợp.</Empty> : (
                    <div className="dx-tbl-wrap"><table className="dx-tbl"><thead><tr><th>Giáo viên</th><th>Môn</th><th>Chủ nhiệm</th><th className="r">Lớp</th><th className="r">Tiết/tuần</th><th>Giáo án</th><th className="r">Dự giờ</th><th className="r">Điểm TB lớp dạy</th><th>Dấu hiệu</th></tr></thead>
                        <tbody>{rows.map((t) => (
                            <tr key={t.id} className="click" onClick={() => openTeacher(t.id)}>
                                <td><div className="dx-who"><Initials name={t.name} /><div><b>{t.name}</b><small>{t.code}</small></div></div></td><td>{t.subject}</td><td>{t.homeroom ? <Pill tone="info">{t.homeroom.name}</Pill> : '—'}</td>
                                <td className="r">{t.classes}</td><td className="r"><b>{t.periods}</b></td>
                                <td><div className="dx-flags">{Object.entries(t.plans).map(([s, n]) => <Pill key={s} tone={PLAN_STATUS[s]?.[1] as any}>{n as number} {PLAN_STATUS[s]?.[0]?.toLowerCase()}</Pill>)}{t.plans_total === 0 && '—'}</div></td>
                                <td className="r">{t.obs_n ? `${t.obs_n} · ${n1(t.obs_avg, 1)}` : '—'}</td><td className="r">{n1(t.student_avg, 2)}</td>
                                <td><div className="dx-flags">{t.flags.map((x: string) => <Pill key={x} tone="warn">{FLAG[x]}</Pill>)}</div></td></tr>))}</tbody></table></div>
                )}
            </Card>
        </>
    );
}