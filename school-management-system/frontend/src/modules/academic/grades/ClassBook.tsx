'use client';

import { useState } from 'react';
import { Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { LEVELS, LEVEL_COLOR, errMsg, gcApi, nf, PageProps, sc, semLabel, useData } from './api';
import { LevelBadge, Score, Stat } from './shared';

export default function ClassBook({ ctx, go, toast }: PageProps) {
    const [q, setQ] = useState(''); const [lvl, setLvl] = useState('');
    const cid = ctx.class_id;
    const { data: d, loading, err } = useData(() => (cid ? gcApi.book(ctx, cid) : Promise.resolve(null)), [cid, ctx.year_id, ctx.semester]);
    if (!cid) return <Card><Empty icon="clipboard" text="Chọn lớp ở thanh phía trên để xem bảng điểm lớp." /></Card>;
    if (loading) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /><div>{err}</div></div>;
    const rows = d.students.filter((s: any) => (!q || (s.name + s.code).toLowerCase().includes(q.toLowerCase())) && (!lvl || (lvl === 'none' ? !s.level : s.level === lvl)));
    const done = d.students.filter((s: any) => s.complete).length;
    return (
        <>
            <div className="gc-stats">
                <Stat icon="school" label={`Lớp ${d.class?.name}`} value={d.students.length} sub={`GVCN: ${d.class?.homeroom || '—'}`} />
                <Stat icon="award" tone="vio" label="ĐTB lớp" value={d.class_avg != null ? sc(d.class_avg) : '—'} sub={semLabel(ctx.semester)} />
                <Stat icon="check" tone="ok" label="Đủ điểm" value={`${done}/${d.students.length}`} sub="học sinh đã đủ các môn" />
                <Stat icon="star" label="Giỏi + Khá" value={(d.levels['Giỏi'] || 0) + (d.levels['Khá'] || 0)} sub={`Yếu/Kém: ${(d.levels['Yếu'] || 0) + (d.levels['Kém'] || 0)}`} />
            </div>
            <Card icon="clipboard" title={`Bảng điểm lớp ${d.class?.name} — ${semLabel(ctx.semester)}`} desc="Điểm là TBM từng môn. Bấm tên học sinh để mở hồ sơ, bấm tên môn để nhập điểm môn đó." flush
                  actions={<Btn icon="download" onClick={() => gcApi.download(ctx, { type: 'book', class_id: cid }, `bang-diem-${d.class?.name}.csv`).catch((e) => toast('err', 'Không xuất được', errMsg(e)))}>Xuất CSV</Btn>}>
                <div className="gc-bar">
                    <input className="st-in grow" placeholder="Tìm học sinh theo tên / mã" value={q} onChange={(e) => setQ(e.target.value)} />
                    <div className="gc-seg">{['', ...LEVELS, 'none'].map((l) => <button key={l} className={lvl === l ? 'on' : ''} onClick={() => setLvl(l)}>{l === '' ? 'Tất cả' : l === 'none' ? 'Chưa đủ' : l}{l && l !== 'none' && <em>{d.levels[l] || 0}</em>}</button>)}</div>
                </div>
                <div className="st-tw gc-scroll"><table className="st-table gc-tbl">
                    <thead><tr>
                        <th className="stick">Học sinh</th>
                        {d.subjects.map((s: any) => <th key={s.subject_id} className="c" style={{ cursor: ctx.semester > 0 ? 'pointer' : undefined }} title={`GV: ${s.teacher || '—'}`} onClick={() => ctx.semester > 0 && go('entry', { class_id: cid, subject_id: s.subject_id })}>{s.name}</th>)}
                        <th className="c">ĐTB</th><th>Học lực</th><th className="c">Hạng</th>
                    </tr></thead>
                    <tbody>
                    {rows.map((s: any) => (
                        <tr key={s.id}>
                            <td className="stick"><span className="gc-person" style={{ cursor: 'pointer' }} onClick={() => go('students', { student_id: s.id, q: s.name })}><span><b>{s.stt}. {s.name}</b><small>{s.code}</small></span></span></td>
                            {d.subjects.map((sb: any) => { const c = s.cells[sb.subject_id]; return <td key={sb.subject_id} className="c"><Score v={c?.tbm} assess={c?.assessment} /></td>; })}
                            <td className="c"><b>{s.avg != null ? sc(s.avg) : '—'}</b></td><td><LevelBadge level={s.level} /></td><td className="c">{s.rank ?? '—'}</td>
                        </tr>))}
                    {!rows.length && <tr><td colSpan={d.subjects.length + 4}><Empty icon="user" text="Không có học sinh phù hợp bộ lọc" /></td></tr>}
                    </tbody>
                    <tfoot><tr><th className="stick">Trung bình môn</th>{d.subjects.map((s: any) => <th key={s.subject_id} className="c">{d.sub_stat[s.subject_id]?.avg != null ? sc(d.sub_stat[s.subject_id].avg) : '—'}</th>)}<th className="c">{d.class_avg != null ? sc(d.class_avg) : '—'}</th><th colSpan={2}>{LEVELS.map((l) => <span key={l} style={{ color: LEVEL_COLOR[l], marginRight: 8, fontSize: 11.5 }}>{l}: {d.levels[l] || 0}</span>)}</th></tr></tfoot>
                </table></div>
            </Card>
        </>
    );
}