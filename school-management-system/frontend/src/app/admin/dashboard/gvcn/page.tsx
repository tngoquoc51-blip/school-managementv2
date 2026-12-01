'use client';

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useDx, n1, pc, money, csv, LEVEL_COLOR } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, ErrorBox, Head, Initials, PageSkeleton, Pill } from '../_ui/kit';
import { StackBar } from '../_ui/charts';

export default function Homeroom() {
    const { q } = useDash(); const router = useRouter();
    const { data, error, loading, reload } = useDx<any[]>('classes', q);
    const [by, setBy] = useState<'avg' | 'att_rate' | 'rw_points'>('avg');
    if (loading && !data) return <PageSkeleton rows={1} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const rows = [...data].sort((a, b) => (b[by] ?? 0) - (a[by] ?? 0));
    return (
        <>
            <Head title="Giáo viên chủ nhiệm" desc={`${data.filter((k) => k.gvcn).length} giáo viên chủ nhiệm cho ${data.length} lớp. Xếp hạng theo kết quả để ban giám hiệu theo dõi và hỗ trợ.`}
                  right={<><select className="dx-sel" value={by} onChange={(e) => setBy(e.target.value as any)}><option value="avg">Xếp theo điểm TB</option><option value="att_rate">Xếp theo chuyên cần</option><option value="rw_points">Xếp theo thi đua</option></select>
                      <button className="dx-btn ghost" onClick={() => csv('gvcn.csv', rows.map((k, i) => ({ Hang: i + 1, GVCN: k.gvcn?.name, MaGV: k.gvcn?.code, Mon: k.gvcn?.subject, Lop: k.name, SiSo: k.size, DiemTB: k.avg, ChuyenCan: k.att_rate, ThiDua: k.rw_points })))}>Xuất CSV</button></>} />
            <div className="dx-grid dx-g-3">
                {rows.map((k, i) => (
                    <Card key={k.id} className="dx-gv">
                        <div className="dx-who" style={{ marginBottom: 12 }}><Initials name={k.gvcn?.name || '?'} /><div style={{ flex: 1 }}><b>{k.gvcn?.name || 'Chưa có GVCN'}</b><small>{k.gvcn?.code} · {k.gvcn?.subject || '—'}</small></div><Pill tone={i < 3 ? 'ok' : 'gray'}>#{i + 1}</Pill></div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><b style={{ fontSize: 18 }}>Lớp {k.name}</b><span className="dx-muted">{k.size} học sinh</span></div>
                        <dl className="dx-kv" style={{ margin: '10px 0' }}><dt>Điểm TB</dt><dd>{n1(k.avg, 2)}</dd><dt>Chuyên cần</dt><dd>{pc(k.att_rate)}</dd><dt>Điểm thi đua</dt><dd>{k.rw_points}</dd><dt>Còn nợ học phí</dt><dd>{k.debt ? money(k.debt) : '—'}</dd><dt>Cần hỗ trợ</dt><dd>{k.at_risk} em</dd></dl>
                        <StackBar data={Object.entries(k.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }))} />
                        <div style={{ marginTop: 12 }}><button className="dx-btn ghost sm" onClick={() => router.push(`/admin/dashboard/lop/${k.id}`)}>Mở lớp {k.name}</button></div>
                    </Card>
                ))}
            </div>
        </>
    );
}