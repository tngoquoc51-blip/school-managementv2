'use client';

import { useEffect, useState } from 'react';
import { errMsg, trackApi } from '@/modules/homeroom/progress/service';
import type { SubjectStat, ViewProps } from '@/modules/homeroom/progress/types';
import { f1, f2, signed } from '@/modules/homeroom/progress/util';
import { Icon, Skeleton } from '@/app/bgh/rewards/ui';
import { Score } from '../parts';

export default function Subjects({ classId, sem, rev, openStudent }: ViewProps) {
    const [d, setD] = useState<SubjectStat[] | null>(null);
    const [period, setPeriod] = useState('');
    const [err, setErr] = useState('');
    useEffect(() => {
        setD(null); setErr('');
        trackApi.subjects(classId, sem).then((r) => { setD(r.data); setPeriod(r.period); }).catch((e) => setErr(errMsg(e)));
    }, [classId, sem, rev]);

    if (err) return <div className="rw-err"><Icon n="alert" />{err}</div>;
    if (!d) return <Skeleton h={360} />;
    const nums = d.filter((s) => !s.assessed);
    const weakest = [...nums].sort((a, b) => (a.avg ?? 0) - (b.avg ?? 0))[0];
    const best = [...nums].sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0))[0];

    return (
        <div className="rw-stack">
            <div className="row">
                <b style={{ fontSize: 15 }}>{period}</b><span className="spacer" />
                {weakest && <span className="ll-st bad">Môn thấp nhất: {weakest.name} ({f2(weakest.avg)})</span>}
                {best && <span className="ll-st good">Môn cao nhất: {best.name} ({f2(best.avg)})</span>}
            </div>
            <div className="pt-subj-grid">
                {d.map((s) => s.assessed ? (
                    <div className="panel" key={s.subject_id}>
                        <div className="ph"><h3>{s.name}</h3><span className="spacer" /><span className="muted">{s.teacher || '—'}</span></div>
                        <div className="pb" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ display: 'flex', gap: 10 }}><span className="pt-lv good">Đạt {s.pass}</span><span className={`pt-lv ${s.fail ? 'bad' : 'mut'}`}>Chưa đạt {s.fail}</span></div>
                            {s.fail_students && s.fail_students.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{s.fail_students.map((x) => <button key={x.id} className="badge bad" onClick={() => openStudent(x.id)}>{x.name}</button>)}</div>}
                            <div className="hint">Môn đánh giá bằng nhận xét (Đạt / Chưa đạt).</div>
                        </div>
                    </div>
                ) : (
                    <div className="panel" key={s.subject_id}>
                        <div className="ph"><h3>{s.name}</h3><span className="spacer" /><span className="muted">{s.teacher || '—'}</span></div>
                        <div className="pb" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ display: 'flex', gap: 14, alignItems: 'baseline', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: 26, fontWeight: 800 }}>{f2(s.avg)}</span>
                                {s.grade_avg != null && s.avg != null && <span className={`badge ${s.avg >= s.grade_avg ? 'good' : 'bad'}`}>{signed(s.avg - s.grade_avg)} so với khối</span>}
                                {s.school_avg != null && <span className="muted">Trường {f2(s.school_avg)}</span>}
                            </div>
                            <div className="pt-buckets" title="Phân bố điểm">
                                {s.buckets && (['lt35', 'b35_5', 'b5_65', 'b65_8', 'gte8'] as const).map((k, i) => {
                                    const tot = Object.values(s.buckets!).reduce((a, b) => a + b, 0) || 1;
                                    return <i key={k} className={'abcde'[i]} style={{ width: `${(s.buckets![k] / tot) * 100}%` }} title={`${['< 3,5', '3,5–4,9', '5,0–6,4', '6,5–7,9', '≥ 8,0'][i]}: ${s.buckets![k]} học sinh`} />;
                                })}
                            </div>
                            <div className="muted" style={{ fontSize: 12 }}>
                                {s.buckets && `< 3,5: ${s.buckets.lt35} · 3,5–4,9: ${s.buckets.b35_5} · 5,0–6,4: ${s.buckets.b5_65} · 6,5–7,9: ${s.buckets.b65_8} · ≥ 8: ${s.buckets.gte8}`}
                            </div>
                            <div style={{ display: 'flex', gap: 14, fontSize: 13, flexWrap: 'wrap' }}>
                                <span>Đạt (≥5,0): <b>{f1(s.pass_rate)}%</b></span><span>Thấp nhất: <b>{f1(s.min)}</b></span><span>Cao nhất: <b>{f1(s.max)}</b></span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                                <div><div className="hint" style={{ marginBottom: 4 }}>Cần hỗ trợ</div>{s.weakest?.map((x) => <button key={x.id} className="mini" style={{ padding: '5px 0' }} onClick={() => openStudent(x.id)}><span className="n"><b style={{ fontSize: 12.5 }}>{x.name}</b></span><Score v={x.tbm} /></button>)}</div>
                                <div><div className="hint" style={{ marginBottom: 4 }}>Điểm cao nhất</div>{s.strongest?.map((x) => <button key={x.id} className="mini" style={{ padding: '5px 0' }} onClick={() => openStudent(x.id)}><span className="n"><b style={{ fontSize: 12.5 }}>{x.name}</b></span><Score v={x.tbm} /></button>)}</div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}