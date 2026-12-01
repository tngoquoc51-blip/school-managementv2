'use client';

import { useEffect, useMemo, useState } from 'react';
import s from '../ex.module.css';
import { exApi } from '../api';
import { AutoScheduleDialog, ScheduleDialog, ShiftDialog } from '../components/Dialogs';
import { Confirm, GradeTag, NeedPeriod } from '../components/bits';
import { useEx } from '../ctx';
import { GRADE_COLORS, SCHED_STATUS, dm, dmy, pctOf, wdShort } from '../format';
import type { Conflict, Sched } from '../types';
import { Bar, Card, Chip, Empty, ErrorBox, Icon, Skeleton, useAsync, useToast } from '../ui';

type Dlg = null | { kind: 'edit' | 'new' | 'auto' | 'shift' | 'del'; sc?: Sched };

export default function ScheduleTab() {
    const ex = useEx(); const toast = useToast(); const list = useAsync<Sched[]>(); const cf = useAsync<{ conflicts: Conflict[] }>();
    const [grade, setGrade] = useState(0); const [view, setView] = useState<'list' | 'cal'>('list'); const [dlg, setDlg] = useState<Dlg>(null); const [q, setQ] = useState('');
    const p = ex.period; const locked = p?.status === 'closed';
    useEffect(() => {
        if (!p) return;
        list.run(() => exApi.schedules(p.id)); cf.run(async () => ({ conflicts: (await exApi.period(p.id)).conflicts }));
    }, [p?.id, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const rows = useMemo(() => (list.data ?? []).filter((x) => (!grade || x.grade === grade) && (!q || x.subject.toLowerCase().includes(q.toLowerCase()))), [list.data, grade, q]);
    const days = useMemo(() => { const m = new Map<string, Sched[]>(); rows.forEach((r) => m.set(r.date, [...(m.get(r.date) ?? []), r])); return [...m.entries()]; }, [rows]);
    if (!p) return <NeedPeriod goTab={ex.goTab} />;
    const done = (msg: string) => { toast('ok', msg); setDlg(null); ex.reload(); };
    const errs = (cf.data?.conflicts ?? []).filter((c) => c.level === 'error');

    return (
        <div className={s.stack}>
            {locked && <div className={s.warnLine}><Icon name="lock" size={16} />Kỳ thi đã kết thúc nên bị khóa. Hãy mở lại kỳ thi ở tab Kỳ thi nếu cần chỉnh sửa.</div>}
            {errs.map((c, i) => <div key={i} className={s.errLine}><Icon name="alert" size={16} />{c.text}</div>)}
            <div className={s.rowBar}>
                <div className={s.seg}>
                    <button className={grade === 0 ? s.segOn : ''} onClick={() => setGrade(0)}>Tất cả</button>
                    {ex.lk.grades.map((g) => <button key={g} className={grade === g ? s.segOn : ''} onClick={() => setGrade(g)}>Khối {g}</button>)}
                </div>
                <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Tìm môn thi…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <div className={s.seg}>
                    <button className={view === 'list' ? s.segOn : ''} onClick={() => setView('list')}><Icon name="list" size={15} />Danh sách</button>
                    <button className={view === 'cal' ? s.segOn : ''} onClick={() => setView('cal')}><Icon name="calendar" size={15} />Theo ngày</button>
                </div>
                <div className={s.toolRight}>
                    <button className={s.btn} onClick={() => exApi.exportCsv(p.id, 'schedule')}><Icon name="download" size={16} />Xuất CSV</button>
                    <button className={s.btn} onClick={() => ex.goTab('print')}><Icon name="print" size={16} />In lịch thi</button>
                    {!locked && <button className={s.btn} onClick={() => setDlg({ kind: 'shift' })}><Icon name="swap" size={16} />Dời lịch</button>}
                    {!locked && <button className={s.btn} onClick={() => setDlg({ kind: 'auto' })}><Icon name="wand" size={16} />Tự xếp lịch</button>}
                    {!locked && <button className={`${s.btn} ${s.primary}`} onClick={() => setDlg({ kind: 'new' })}><Icon name="plus" size={16} />Thêm buổi thi</button>}
                </div>
            </div>

            {list.error && !list.data ? <ErrorBox message={list.error} onRetry={() => list.run(() => exApi.schedules(p.id))} /> : !list.data ? <Skeleton h={300} /> : rows.length === 0 ? (
                <Card><Empty icon="calendar" title={list.data.length ? 'Không có buổi thi khớp bộ lọc' : 'Kỳ thi chưa có lịch thi'} hint={list.data.length ? undefined : 'Dùng “Tự xếp lịch” để tạo nhanh toàn bộ lịch, hoặc thêm từng buổi.'} /></Card>
            ) : view === 'list' ? (
                <Card flush>
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Ngày thi</th><th>Giờ</th><th>Khối</th><th>Môn</th><th>Hình thức</th><th className={s.r}>Phòng</th><th>Giám thị</th><th>Trạng thái</th><th /></tr></thead><tbody>
                    {rows.map((r) => (
                        <tr key={r.id}>
                            <td><b>{r.weekday}</b><span className={s.sub}>{dmy(r.date)}</span></td>
                            <td>{r.start} – {r.end}<span className={s.sub}>{r.duration} phút</span></td>
                            <td><GradeTag grade={r.grade} /></td><td><b>{r.subject}</b>{r.note && <span className={s.sub}>{r.note}</span>}</td><td>{r.format}</td>
                            <td className={s.r}>{r.rooms || '—'}<span className={s.sub}>{r.candidates ? `${r.candidates} TS` : ''}</span></td>
                            <td><div className={s.hbar}><Bar value={pctOf(r.sup_done, r.sup_need)} tone={r.sup_need && r.sup_done >= r.sup_need ? 'ok' : 'warn'} /><em>{r.sup_done}/{r.sup_need}</em></div></td>
                            <td><Chip tone={SCHED_STATUS[r.status].tone}>{SCHED_STATUS[r.status].label}</Chip></td>
                            <td className={s.actions}>{!locked && <><button className={s.btnSm} onClick={() => setDlg({ kind: 'edit', sc: r })}>Sửa</button><button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => setDlg({ kind: 'del', sc: r })}>Xóa</button></>}</td>
                        </tr>
                    ))}
                    </tbody></table></div>
                </Card>
            ) : (
                <div className={s.calGrid}>
                    {days.map(([d, items]) => (
                        <section key={d} className={s.calDay}>
                            <header><b>{dm(d)}</b><span>{wdShort(items[0].weekday)}</span></header>
                            {items.map((r) => (
                                <button key={r.id} className={s.sess} style={{ ['--gc' as string]: GRADE_COLORS[r.grade] }} onClick={() => !locked && setDlg({ kind: 'edit', sc: r })} title="Nhấn để sửa">
                                    <span className={s.sessTime}>{r.start}–{r.end}</span><b>{r.subject}</b><small>Khối {r.grade} · {r.format}</small>
                                </button>
                            ))}
                        </section>
                    ))}
                </div>
            )}

            {dlg?.kind === 'new' && <ScheduleDialog lk={ex.lk} period={p} grade={grade || undefined} onClose={() => setDlg(null)} onSaved={done} />}
            {dlg?.kind === 'edit' && <ScheduleDialog lk={ex.lk} period={p} sched={dlg.sc} onClose={() => setDlg(null)} onSaved={done} />}
            {dlg?.kind === 'auto' && <AutoScheduleDialog lk={ex.lk} period={p} onClose={() => setDlg(null)} onSaved={done} />}
            {dlg?.kind === 'shift' && <ShiftDialog period={p} onClose={() => setDlg(null)} onSaved={done} />}
            {dlg?.kind === 'del' && dlg.sc && <Confirm danger title="Xóa buổi thi" cta="Xóa buổi thi" text={<>Xóa buổi thi <b>{dlg.sc.subject}</b> khối {dlg.sc.grade} ngày {dmy(dlg.sc.date)}? Phân công giám thị của buổi này cũng bị xóa.</>} onClose={() => setDlg(null)} onYes={async () => { const r = await exApi.deleteSchedule(p.id, dlg.sc!.id); done(r.message); }} />}
        </div>
    );
}