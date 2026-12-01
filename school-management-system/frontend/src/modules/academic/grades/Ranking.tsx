'use client';

import { useMemo, useState } from 'react';
import { Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { Donut } from '../../admin/reports/charts';
import { LEVELS, LEVEL_COLOR, errMsg, gcApi, nf, PageProps, sc, semLabel, useData } from './api';
import { LevelBadge, Stat } from './shared';

export default function Ranking({ ctx, meta, go, toast }: PageProps) {
    const [scope, setScope] = useState<'school' | 'grade' | 'class'>(ctx.class_id ? 'class' : 'school');
    const [grade, setGrade] = useState(10);
    const [lvl, setLvl] = useState(''); const [q, setQ] = useState(''); const [view, setView] = useState<'rank' | 'risk'>('rank');
    const [page, setPage] = useState(1);
    const param = scope === 'class' ? { scope, class_id: ctx.class_id } : scope === 'grade' ? { scope, grade } : { scope };
    const { data: d, loading, err } = useData(() => (scope === 'class' && !ctx.class_id ? Promise.resolve(null) : gcApi.ranking(ctx, param)), [scope, grade, ctx.class_id, ctx.year_id, ctx.semester]);
    const grades = useMemo(() => Array.from(new Set<number>((meta.classes || []).map((c: any) => c.grade))).sort(), [meta]);
    const rows = useMemo(() => (d ? (view === 'risk' ? d.risk : d.rows).filter((s: any) => (!lvl || (lvl === 'none' ? !s.level : s.level === lvl)) && (!q || (s.name + s.code + s.class).toLowerCase().includes(q.toLowerCase()))) : []), [d, lvl, q, view]);
    const PER = 25; const pages = Math.max(1, Math.ceil(rows.length / PER)); const shown = rows.slice((page - 1) * PER, page * PER);

    return (
        <>
            <Card icon="award" title="Xếp hạng & học lực" desc={`${semLabel(ctx.semester)} — xếp hạng theo ĐTB, đồng điểm cùng hạng`} flush
                  actions={<Btn icon="download" onClick={() => gcApi.download(ctx, { type: 'ranking' }, `xep-hang-${semLabel(ctx.semester)}.csv`).catch((e) => toast('err', 'Không xuất được', errMsg(e)))}>Xuất toàn trường</Btn>}>
                <div className="gc-bar">
                    <div className="gc-seg">{([['school', 'Toàn trường'], ['grade', 'Theo khối'], ['class', 'Theo lớp']] as const).map(([k, l]) => <button key={k} className={scope === k ? 'on' : ''} onClick={() => { setScope(k); setPage(1); }}>{l}</button>)}</div>
                    {scope === 'grade' && <select className="st-in" value={grade} onChange={(e) => { setGrade(+e.target.value); setPage(1); }}>{grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>}
                    {scope === 'class' && <small style={{ color: 'var(--st-muted)' }}>{ctx.class_id ? `Lớp ${meta.classes.find((c: any) => c.id === ctx.class_id)?.name}` : 'Chọn lớp ở thanh phía trên'}</small>}
                    <span className="sp" />
                    <div className="gc-seg"><button className={view === 'rank' ? 'on' : ''} onClick={() => { setView('rank'); setPage(1); }}>Bảng xếp hạng</button><button className={view === 'risk' ? 'on' : ''} onClick={() => { setView('risk'); setPage(1); }}>Cần hỗ trợ{d && <em>{d.risk.length}</em>}</button></div>
                </div>
            </Card>

            {loading ? <div style={{ marginTop: 16 }}><Skeleton rows={3} /></div> : err ? <div className="st-alert bad" style={{ marginTop: 16 }}><Icon name="alert" /><div>{err}</div></div> : !d ? <div style={{ marginTop: 16 }}><Card><Empty icon="award" text="Chọn lớp ở thanh phía trên." /></Card></div> : (
                <>
                    <div className="gc-grid2" style={{ marginTop: 16 }}>
                        <div className="gc-stats" style={{ marginBottom: 0, alignContent: 'start' }}>
                            <Stat icon="user" label="Học sinh" value={nf(d.rows.length)} />
                            {LEVELS.slice(0, 4).map((l) => <Stat key={l} icon="award" tone={l === 'Giỏi' ? 'ok' : l === 'Khá' ? '' : l === 'Trung bình' ? 'warn' : 'bad'} label={l} value={nf(d.levels[l] || 0)} sub={d.rows.length ? `${Math.round(((d.levels[l] || 0) * 100) / d.rows.length)}%` : ''} />)}
                        </div>
                        <Card icon="school" title="Phân bố học lực"><Donut data={LEVELS.map((l) => ({ label: l, value: d.levels[l] || 0, color: LEVEL_COLOR[l] }))} center={{ top: nf(d.rows.length), bottom: 'học sinh' }} size={150} /></Card>
                    </div>
                    <div style={{ marginTop: 16 }}>
                        <Card icon="clipboard" title={view === 'risk' ? 'Học sinh cần hỗ trợ' : 'Bảng xếp hạng'} desc={view === 'risk' ? 'Học lực Yếu/Kém hoặc có từ 3 môn dưới 5.0' : undefined} flush>
                            <div className="gc-bar">
                                <input className="st-in grow" placeholder="Tìm tên / mã / lớp" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
                                <select className="st-in" value={lvl} onChange={(e) => { setLvl(e.target.value); setPage(1); }}><option value="">Mọi học lực</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}<option value="none">Chưa đủ điểm</option></select>
                            </div>
                            <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th className="c">Hạng</th><th>Học sinh</th><th>Lớp</th><th className="c">ĐTB</th><th className="c">Điểm thấp nhất</th><th className="c">Môn &lt; 5</th><th>Học lực</th></tr></thead>
                                <tbody>{shown.map((s: any) => (
                                    <tr key={s.id} className="click" onClick={() => go('students', { student_id: s.id, q: s.name, class_id: s.class_id })}>
                                        <td className="c"><span className={`gc-rank ${s.rank && s.rank <= 3 ? 'r' + s.rank : ''}`}>{s.rank ?? '–'}</span></td>
                                        <td><b>{s.name}</b><small style={{ display: 'block', color: 'var(--st-muted)' }}>{s.code}</small></td><td>{s.class}</td>
                                        <td className="c"><b>{s.avg != null ? sc(s.avg) : '—'}</b></td><td className="c">{s.min != null ? sc(s.min) : '—'}</td><td className="c">{s.weak || 0}</td><td><LevelBadge level={s.level} /></td></tr>))}
                                {!shown.length && <tr><td colSpan={7}><Empty icon="user" text="Không có học sinh phù hợp" /></td></tr>}</tbody></table></div>
                            <div className="gc-bar"><small style={{ color: 'var(--st-muted)' }}>{rows.length} học sinh</small><span className="sp" /><Btn disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</Btn><b style={{ fontSize: 13 }}>{page}/{pages}</b><Btn disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau ›</Btn></div>
                        </Card>
                    </div>
                </>)}
        </>
    );
}