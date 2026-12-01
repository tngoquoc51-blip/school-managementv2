'use client';

import { useEffect, useState } from 'react';
import { errMsg, trackApi } from '@/modules/homeroom/progress/service';
import type { AlertsData, Plan, ViewProps } from '@/modules/homeroom/progress/types';
import { PLAN_ST, SEV, dmy, f2 } from '@/modules/homeroom/progress/util';
import { Empty, Icon, Skeleton, useUI } from '@/app/bgh/rewards/ui';
import { Kpi, LevelChip } from '../parts';

export default function Alerts({ classId, sem, rev, isMine, openStudent, changed }: ViewProps) {
    const { toast, confirm } = useUI();
    const [tab, setTab] = useState<'alerts' | 'plans'>('alerts');
    const [a, setA] = useState<AlertsData | null>(null);
    const [plans, setPlans] = useState<{ data: Plan[]; counts: Record<string, number> } | null>(null);
    const [sev, setSev] = useState('');
    const [err, setErr] = useState('');

    useEffect(() => {
        setA(null); setPlans(null); setErr('');
        trackApi.alerts(classId, sem).then(setA).catch((e) => setErr(errMsg(e)));
        trackApi.plans(classId).then(setPlans).catch(() => setPlans({ data: [], counts: {} }));
    }, [classId, sem, rev]);

    const move = async (p: Plan, status: Plan['status']) => {
        try { await trackApi.updatePlan(p.id, { status }); toast('success', 'Đã cập nhật kế hoạch', `${p.full_name}: ${PLAN_ST[status].l}`); changed(); }
        catch (e) { toast('error', 'Không thể cập nhật', errMsg(e)); }
    };
    const remove = async (p: Plan) => {
        if (!(await confirm({ title: 'Xóa kế hoạch?', danger: true, ok: 'Xóa', msg: `Kế hoạch "${p.title}" sẽ bị xóa.` }))) return;
        try { await trackApi.delPlan(p.id); toast('success', 'Đã xóa kế hoạch'); changed(); } catch (e) { toast('error', 'Không thể xóa', errMsg(e)); }
    };

    if (err) return <div className="rw-err"><Icon n="alert" />{err}</div>;
    if (!a) return <Skeleton h={340} />;
    const list = a.data.filter((x) => !sev || x.severity === sev);

    return (
        <div className="rw-stack">
            <div className="row">
                <div className="seg"><button className={tab === 'alerts' ? 'on' : ''} onClick={() => setTab('alerts')}>Cảnh báo sớm ({a.summary.total})</button><button className={tab === 'plans' ? 'on' : ''} onClick={() => setTab('plans')}>Kế hoạch hỗ trợ ({plans ? plans.counts.todo + plans.counts.doing + plans.counts.done || 0 : '…'})</button></div>
                <span className="spacer" /><span className="muted">{a.period}</span>
            </div>

            {tab === 'alerts' ? (
                <>
                    <section className="rw-grid4">
                        <Kpi label="Cần can thiệp" value={a.summary.high} tone={a.summary.high ? 'bad' : 'good'} note="mức cao" onClick={() => setSev(sev === 'high' ? '' : 'high')} accent />
                        <Kpi label="Cần theo dõi" value={a.summary.mid} note="mức trung bình" onClick={() => setSev(sev === 'mid' ? '' : 'mid')} />
                        <Kpi label="Lưu ý" value={a.summary.low} note="mức nhẹ" onClick={() => setSev(sev === 'low' ? '' : 'low')} />
                        <Kpi label="Chưa có kế hoạch hỗ trợ" value={a.summary.no_plan} tone={a.summary.no_plan ? 'bad' : 'good'} note="học sinh bị cảnh báo" />
                    </section>
                    <div className="panel">
                        {!list.length ? <Empty icon="check" text="Không có học sinh nào cần cảnh báo." /> : list.map((x) => (
                            <button className="pt-alert" key={x.student_id} onClick={() => openStudent(x.student_id)}>
                                <span className={`bar ${x.severity}`} />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><b>{x.full_name}</b><span className="muted">{x.code}</span><LevelChip level={x.level} /><span className="muted">ĐTB {f2(x.avg)} · Hạng {x.rank}</span></div>
                                    <div className="pt-reasons">{x.reasons.map((r) => <span key={r.code + r.text} className={`pt-lv ${r.sev >= 3 ? 'bad' : r.sev === 2 ? 'warn' : 'info'}`}>{r.text}</span>)}</div>
                                </div>
                                <div style={{ textAlign: 'right' }}><span className={`pt-lv ${SEV[x.severity].tone}`}>{SEV[x.severity].l}</span><div className="hint" style={{ marginTop: 6 }}>{x.plans_open ? `${x.plans_open} kế hoạch đang mở` : 'Chưa có kế hoạch'}</div></div>
                            </button>
                        ))}
                    </div>
                </>
            ) : !plans ? <Skeleton h={260} /> : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, alignItems: 'start' }}>
                    {(['todo', 'doing', 'done'] as const).map((st) => {
                        const col = plans.data.filter((p) => p.status === st);
                        return (
                            <div className="panel" key={st}>
                                <div className="ph"><h3>{PLAN_ST[st].l}</h3><span className="spacer" /><span className={`badge ${PLAN_ST[st].tone}`}>{col.length}</span></div>
                                <div className="pb" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    {!col.length && <div className="muted" style={{ textAlign: 'center', padding: 10 }}>Trống</div>}
                                    {col.map((p) => (
                                        <div key={p.id} className={`pt-plan${st === 'done' ? ' done' : ''}`}>
                                            <button style={{ textAlign: 'left', background: 'none', border: 0, padding: 0, font: 'inherit' }} onClick={() => openStudent(p.student_id!)}><b>{p.full_name}</b><div className="hint">{p.title}</div></button>
                                            {p.actions && <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>{p.actions}</div>}
                                            <div className="hint">{p.subject_name ? `Môn ${p.subject_name} · ` : ''}{p.owner_name || '—'}{p.due_date ? ` · hạn ${dmy(p.due_date)}` : ''}</div>
                                            {isMine && (
                                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                                    {st !== 'todo' && <button className="btn ghost sm" onClick={() => move(p, st === 'done' ? 'doing' : 'todo')}>← {st === 'done' ? 'Làm lại' : 'Chưa làm'}</button>}
                                                    {st !== 'done' && <button className="btn primary sm" onClick={() => move(p, st === 'todo' ? 'doing' : 'done')}>{st === 'todo' ? 'Bắt đầu' : 'Hoàn thành'} →</button>}
                                                    <button className="icon-btn" title="Xóa" onClick={() => remove(p)}><Icon n="trash" s={15} /></button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}