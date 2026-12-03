'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import s from '../hs.module.css';
import { api, errorMessage } from '../api';
import { useCtx } from '../ctx';
import { daysText, fmtDate, studyAdvice, wdShort } from '../format';
import type { ExamItem, Task } from '../types';
import { Bar, Card, Empty, Icon, Skeleton, useToast } from '../ui';
import { Ring, StatusChip, Toggle } from '../components/bits';

const SUGGEST = ['Mang thẻ học sinh', 'Mang giấy báo dự thi', 'Chuẩn bị bút, thước, compa', 'Mang máy tính cầm tay', 'Ôn lại công thức trọng tâm', 'Làm lại đề năm trước', 'Ngủ sớm trước ngày thi'];

export default function StudyTab() {
    const { ov, focusPeriod, reload, openItem } = useCtx();
    const toast = useToast();
    const open = ov.periods.filter((p) => p.next);
    const first = ov.periods.find((p) => p.id === focusPeriod) || open[0] || ov.periods[0];
    const [pid, setPid] = useState<number | null>(first?.id ?? null);
    const [items, setItems] = useState<ExamItem[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(false);
    const [title, setTitle] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!pid) return;
        setLoading(true);
        try { const d = await api.period(pid); setItems(d.items); setTasks(d.tasks); }
        catch (e) { toast('err', errorMessage(e)); }
        finally { setLoading(false); }
    }, [pid, toast]);
    useEffect(() => { void load(); }, [load]);

    const act = async (fn: () => Promise<unknown>, ok?: string) => {
        setBusy(true);
        try { await fn(); await load(); await reload(); if (ok) toast('ok', ok); }
        catch (e) { toast('err', errorMessage(e)); }
        finally { setBusy(false); }
    };
    const add = (t: string) => { const v = t.trim(); if (!v || !pid) return; void act(async () => { await api.addTask(pid, v); setTitle(''); }, 'Đã thêm vào danh sách'); };

    const upcoming = useMemo(() => items.filter((i) => i.status !== 'done'), [items]);
    const prepared = upcoming.filter((i) => i.prepared).length;
    const pct = upcoming.length ? Math.round((prepared * 100) / upcoming.length) : 100;
    const doneTasks = tasks.filter((t) => t.done).length;
    const flat = (i: ExamItem) => ov.items.find((x) => x.id === i.id);
    const cur = ov.periods.find((p) => p.id === pid);
    const missing = SUGGEST.filter((x) => !tasks.some((t) => t.title === x));

    if (!ov.periods.length) return <Card><Empty icon="target" title="Chưa có kỳ thi nào được công bố" hint="Khi có kỳ thi, bạn có thể lập kế hoạch ôn tập tại đây." /></Card>;

    return (
        <div className={s.stack}>
            <Card>
                <div className={s.filters}>
                    <select className={s.input} value={pid ?? ''} onChange={(e) => setPid(Number(e.target.value))} aria-label="Chọn kỳ thi">
                        {ov.periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({fmtDate(p.start_date)} – {fmtDate(p.end_date)})</option>)}
                    </select>
                    <span className={s.muted}>{cur ? `${cur.total} buổi thi · ${cur.status === 'closed' ? 'đã kết thúc' : 'đang công bố'}` : ''}</span>
                </div>
            </Card>
            {loading && !items.length ? <Skeleton h={300} /> : (
                <div className={s.split}>
                    <Card title="Kế hoạch ôn theo môn" sub={upcoming.length ? 'Gợi ý thời gian ôn theo số ngày còn lại' : 'Kỳ thi này không còn buổi sắp tới'}>
                        {upcoming.length ? upcoming.map((i) => {
                            const adv = studyAdvice(i.days_left, i.prepared); const f = flat(i);
                            return (
                                <div key={i.id} className={`${s.planRow} ${s['adv_' + adv.tone]}`}>
                                    <div className={s.planHead}>
                                        <div><b>{i.subject}</b><small>{wdShort(i.weekday)}, {fmtDate(i.date)} · {i.start}–{i.end}</small></div>
                                        <div className={s.planSide}><StatusChip status={i.status} /><small>{daysText(i.days_left)}</small></div>
                                    </div>
                                    <p>{adv.text}</p>
                                    <div className={s.planFoot}>
                                        <Toggle on={i.prepared} disabled={busy} label="Đã ôn xong" onChange={(v) => void act(() => api.pref(i.id, { prepared: v }), v ? 'Đã đánh dấu ôn xong' : 'Đã bỏ đánh dấu')} />
                                        <Toggle on={i.remind} disabled={busy} label="Nhắc tôi" onChange={(v) => void act(() => api.pref(i.id, { remind: v }), v ? 'Đã bật nhắc thi' : 'Đã tắt nhắc thi')} />
                                        {f && <button className={s.btnSm} onClick={() => openItem(f)}>Chi tiết & ghi chú</button>}
                                    </div>
                                    {i.my_note && <div className={s.noteBox}><Icon name="pen" size={14} />{i.my_note}</div>}
                                </div>
                            );
                        }) : <Empty icon="check" title="Không còn buổi thi cần ôn" hint="Chúc mừng bạn đã hoàn thành kỳ thi này!" />}
                    </Card>

                    <div className={s.stack}>
                        <Card title="Tiến độ ôn tập">
                            <div className={s.readyBox}><Ring pct={pct} size={92} label="Tiến độ ôn" /><div><b>{prepared}/{upcoming.length} môn đã ôn xong</b><span>Tính trong các buổi thi chưa diễn ra của kỳ này.</span></div></div>
                        </Card>
                        <Card title="Việc cần chuẩn bị" sub={tasks.length ? `${doneTasks}/${tasks.length} việc đã xong` : 'Danh sách riêng của bạn cho kỳ thi này'}>
                            {tasks.length > 0 && <Bar value={(doneTasks * 100) / tasks.length} tone="ok" />}
                            <form className={s.addRow} onSubmit={(e) => { e.preventDefault(); add(title); }}>
                                <input className={s.input} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="Thêm việc cần làm…" aria-label="Việc cần chuẩn bị" />
                                <button className={`${s.btn} ${s.primary}`} disabled={busy || !title.trim()} type="submit"><Icon name="plus" size={15} />Thêm</button>
                            </form>
                            {missing.length > 0 && <div className={s.quick}>{missing.slice(0, 5).map((x) => <button key={x} className={s.suggest} disabled={busy} onClick={() => add(x)}>+ {x}</button>)}</div>}
                            <ul className={s.taskList}>
                                {tasks.map((t) => (
                                    <li key={t.id} className={t.done ? s.taskDone : ''}>
                                        <button className={s.chk} aria-label={t.done ? 'Bỏ đánh dấu' : 'Đánh dấu đã xong'} disabled={busy} onClick={() => void act(() => api.setTask(t.id, { done: !t.done }))}>{t.done && <Icon name="check" size={13} />}</button>
                                        <span>{t.title}</span>
                                        <button className={s.xBtn} aria-label="Xóa" disabled={busy} onClick={() => void act(() => api.delTask(t.id), 'Đã xóa')}><Icon name="x" size={14} /></button>
                                    </li>
                                ))}
                            </ul>
                            {!tasks.length && <Empty icon="list" title="Chưa có việc nào" hint="Bấm một gợi ý bên trên hoặc tự thêm việc của bạn." />}
                        </Card>
                    </div>
                </div>
            )}
        </div>
    );
}