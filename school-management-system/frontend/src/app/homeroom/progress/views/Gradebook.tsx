'use client';

import { useEffect, useMemo, useState } from 'react';
import { errMsg, trackApi } from '@/modules/homeroom/progress/service';
import type { GradebookData, ViewProps } from '@/modules/homeroom/progress/types';
import { f2 } from '@/modules/homeroom/progress/util';
import { Icon, Skeleton, useUI } from '@/app/bgh/rewards/ui';
import { LevelChip, Score } from '../parts';

export default function Gradebook({ classId, sem, rev, openStudent }: ViewProps) {
    const { toast } = useUI();
    const [d, setD] = useState<GradebookData | null>(null);
    const [err, setErr] = useState('');
    const [q, setQ] = useState('');
    const [lv, setLv] = useState('');
    const [sort, setSort] = useState<'rank' | 'name' | 'avg'>('rank');

    useEffect(() => {
        setD(null); setErr('');
        trackApi.gradebook(classId, sem).then(setD).catch((e) => setErr(errMsg(e)));
    }, [classId, sem, rev]);

    const rows = useMemo(() => {
        if (!d) return [];
        let r = d.data.filter((x) => (!q || (x.full_name + x.code).toLowerCase().includes(q.toLowerCase())) && (!lv || x.level === lv));
        r = [...r].sort((a, b) => sort === 'name' ? a.full_name.localeCompare(b.full_name, 'vi') : sort === 'avg' ? (a.avg ?? -1) - (b.avg ?? -1) : (a.rank ?? 999) - (b.rank ?? 999));
        return r;
    }, [d, q, lv, sort]);

    const exportCsv = async () => {
        try { await trackApi.download(classId, sem, `hoc-luc-lop-${classId}-${sem}.csv`); toast('success', 'Đã xuất bảng điểm', 'File CSV mở được bằng Excel.'); }
        catch (e) { toast('error', 'Không thể xuất file', errMsg(e)); }
    };

    if (err) return <div className="rw-err"><Icon n="alert" />{err}</div>;
    if (!d) return <Skeleton h={380} />;

    return (
        <div className="rw-stack">
            <div className="row">
                <input placeholder="Tìm học sinh theo tên, mã…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} aria-label="Tìm học sinh" />
                <select value={lv} onChange={(e) => setLv(e.target.value)} aria-label="Lọc học lực"><option value="">Mọi học lực</option><option value="tot">Tốt</option><option value="kha">Khá</option><option value="dat">Đạt</option><option value="chua">Chưa đạt</option></select>
                <select value={sort} onChange={(e) => setSort(e.target.value as any)} aria-label="Sắp xếp"><option value="rank">Theo thứ hạng</option><option value="name">Theo tên</option><option value="avg">Điểm thấp trước</option></select>
                <span className="spacer" /><span className="muted">{d.period} · {rows.length}/{d.data.length} học sinh</span>
                <button className="btn ghost" onClick={exportCsv}><Icon n="download" s={16} />Xuất CSV</button>
                <button className="btn ghost" onClick={() => window.print()}><Icon n="print" s={16} />In</button>
            </div>

            <div className="panel pt-gb">
                <table>
                    <thead>
                    <tr>
                        <th className="stk">Học sinh</th>
                        {d.subjects.map((s) => <th key={s.id} title={s.name}>{s.code}</th>)}
                        <th>ĐTB</th><th>Học lực</th><th>Hạnh kiểm</th><th>Hạng</th>
                    </tr>
                    </thead>
                    <tbody>
                    {rows.map((r) => (
                        <tr key={r.id} className="click" onClick={() => openStudent(r.id)}>
                            <td className="stk"><b>{r.full_name}</b><div className="hint">{r.code}</div></td>
                            {d.subjects.map((s) => {
                                const c = r.cells[s.id];
                                return <td key={s.id} className="c">{!c ? '—' : c.tbm !== null ? <Score v={c.tbm} /> : <span className={`pt-lv ${c.assessment === 'Đạt' ? 'good' : 'bad'}`}>{c.assessment}</span>}</td>;
                            })}
                            <td className="c"><Score v={r.avg} d={2} /></td><td className="c"><LevelChip level={r.level} /></td>
                            <td className="c">{r.conduct ?? '—'}</td><td className="c"><b>{r.rank ?? '—'}</b></td>
                        </tr>
                    ))}
                    </tbody>
                    <tfoot>
                    <tr>
                        <td className="stk">Điểm TB lớp</td>
                        {d.subjects.map((s) => <td key={s.id} className="c">{d.class_avg[s.id] != null ? f2(d.class_avg[s.id]) : '—'}</td>)}
                        <td className="c" colSpan={4} />
                    </tr>
                    </tfoot>
                </table>
            </div>
            <div className="pt-legend">
                <span><i style={{ background: '#2e9b63' }} />≥ 8,0</span><span><i style={{ background: '#5a9be0' }} />6,5 – 7,9</span><span><i style={{ background: '#e8b94a' }} />5,0 – 6,4</span>
                <span><i style={{ background: '#ef8a5c' }} />3,5 – 4,9</span><span><i style={{ background: '#d9453a' }} />&lt; 3,5</span><span>Bấm vào học sinh để mở hồ sơ học lực</span>
            </div>
        </div>
    );
}