'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminExams } from '@/services/adminExams';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { ConfirmDialog, Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Empty, Field, Spinner } from './ui';
import { STATUS, addMin, dm, dmy, downloadCsv, errMsg, hm, weekday } from './lib';
import type { ExCtx } from './types';

export default function ScheduleTab({ ctx }: { ctx: ExCtx }) {
    const toast = useToast();
    const [periods, setPeriods] = useState<any[]>([]);
    const [data, setData] = useState<any | null>(null);
    const [grade, setGrade] = useState(0);
    const [form, setForm] = useState<any | null>(null);
    const [copy, setCopy] = useState<any | null>(null);
    const [del, setDel] = useState<any | null>(null);
    const [busy, setBusy] = useState(false);
    const pid = ctx.periodId;

    useEffect(() => {
        adminExams.periods(ctx.year).then((r: any[]) => {
            setPeriods(r);
            if (!r.find((p) => p.id === pid)) ctx.setPeriodId(r[0]?.id ?? null);
        }).catch((e) => toast.error('Không tải được kỳ thi', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ctx.year, ctx.tick]);

    useEffect(() => {
        setData(null);
        if (pid) adminExams.schedule(pid).then(setData).catch((e) => toast.error('Không tải được lịch thi', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pid, ctx.tick]);

    const period = data?.period;
    const locked = period?.status === 'closed';
    const items: any[] = useMemo(() => (data?.items || []).filter((i: any) => !grade || i.grade === grade), [data, grade]);
    const days = useMemo(() => {
        const m = new Map<string, Map<string, any[]>>();
        items.forEach((i) => {
            if (!m.has(i.exam_date)) m.set(i.exam_date, new Map());
            const slots = m.get(i.exam_date)!;
            const key = `${i.start_time}|${i.duration_minutes}`;
            slots.set(key, [...(slots.get(key) || []), i]);
        });
        return Array.from(m.entries());
    }, [items]);
    const bad = useMemo(() => new Set<number>((data?.conflicts || []).filter((c: any) => c.severity === 'error').flatMap((c: any) => c.schedule_ids)), [data]);
    const issues = (data?.conflicts || []).filter((c: any) => c.severity !== 'info');

    const openAdd = () => setForm({ grade: grade || 10, all: false, subject_id: '', exam_date: period?.start_date || '', start_time: '07:30', duration_minutes: 45, exam_format: 'Trắc nghiệm' });
    const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

    const save = async () => {
        setBusy(true);
        try {
            const grades = form.all ? [10, 11, 12] : [Number(form.grade)];
            for (const g of grades) {
                await adminExams.saveSchedule(pid!, { grade: g, subject_id: Number(form.subject_id), exam_date: form.exam_date, start_time: `${form.start_time.slice(0, 5)}:00`, duration_minutes: Number(form.duration_minutes), exam_format: form.exam_format });
            }
            toast.success('Đã lưu lịch thi', form.all ? 'Áp dụng cho cả 3 khối' : `Khối ${form.grade}`);
            setForm(null); ctx.bump();
        } catch (e) { toast.error('Không lưu được lịch thi', errMsg(e)); ctx.bump(); }
        setBusy(false);
    };

    const remove = async () => {
        setBusy(true);
        try { await adminExams.deleteSchedule(del.id); toast.success('Đã xóa lịch thi', `${del.subject} – khối ${del.grade}`); setDel(null); ctx.bump(); }
        catch (e) { toast.error('Không xóa được lịch thi', errMsg(e)); }
        setBusy(false);
    };

    const doCopy = async () => {
        setBusy(true);
        try {
            const r = await adminExams.copySchedule(pid!, { from_period_id: Number(copy.from), shift_days: Number(copy.shift) });
            toast.success(`Đã sao chép ${r.copied} môn thi`, r.skipped ? `${r.skipped} môn bị bỏ qua (trùng hoặc ngoài ngày thi)` : undefined);
            setCopy(null); ctx.bump();
        } catch (e) { toast.error('Không sao chép được', errMsg(e)); }
        setBusy(false);
    };

    const exportCsv = async () => {
        try {
            const r = await adminExams.exportPeriod(pid!);
            downloadCsv(`lich-thi-${r.period.code}.csv`, [
                ['Khối', 'Lớp', 'Môn', 'Ngày thi', 'Giờ bắt đầu', 'Giờ kết thúc', 'Thời gian (phút)', 'Hình thức', 'Phòng thi', 'Giám thị 1', 'Giám thị 2'],
                ...r.rows.map((x: any) => [x.grade, x.class_name, x.subject, dmy(x.exam_date), hm(x.start_time), x.end_time, x.duration_minutes, x.exam_format, x.room, x.proctor1, x.proctor2]),
            ]);
            toast.success('Đã xuất file Excel (CSV)', `${r.rows.length} dòng`);
        } catch (e) { toast.error('Không xuất được file', errMsg(e)); }
    };

    if (!periods.length && data === null && !pid) return <div className="ex-card"><Empty icon="layers" title="Chưa có kỳ thi" text="Hãy tạo kỳ thi ở tab “Kỳ thi” trước khi xếp lịch." action={<button className="ex-btn pri" onClick={() => ctx.go('periods')}>Đến tab Kỳ thi</button>} /></div>;

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card">
                <div className="ex-bar-row">
                    <select className="ex-sel" style={{ minWidth: 260 }} value={pid ?? ''} onChange={(e) => ctx.setPeriodId(Number(e.target.value))}>
                        {periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    {period && <Badge tone={STATUS[period.status]?.tone || 'slate'}>{STATUS[period.status]?.label}</Badge>}
                    {period && <span style={{ color: 'var(--ex-mut)' }}>{dmy(period.start_date)} → {dmy(period.end_date)}</span>}
                    <div className="ex-grow" />
                    <select className="ex-sel" value={grade} onChange={(e) => setGrade(Number(e.target.value))}>
                        <option value={0}>Tất cả khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}
                    </select>
                    <button className="ex-btn" onClick={exportCsv} disabled={!data?.items?.length}><Icon name="download" size={15} />Xuất Excel</button>
                    <button className="ex-btn" onClick={() => setCopy({ from: periods.find((p) => p.id !== pid)?.id ?? '', shift: 0 })} disabled={locked || periods.length < 2}><Icon name="copy" size={15} />Sao chép</button>
                    <button className="ex-btn pri" onClick={openAdd} disabled={locked || !period}><Icon name="plus" size={15} />Thêm lịch thi</button>
                </div>
            </div>

            {issues.length > 0 && (
                <div className="ex-alerts">
                    {issues.slice(0, 6).map((c: any, i: number) => <div key={i} className={`ex-alert ${c.severity}`}><Icon name="alert" size={17} /><span>{c.text}</span></div>)}
                    {issues.length > 6 && <small style={{ color: 'var(--ex-mut)' }}>… và {issues.length - 6} cảnh báo khác (xem ở tab Phân công).</small>}
                </div>
            )}

            {!data ? <Spinner /> : days.length === 0 ? (
                <div className="ex-card"><Empty title="Chưa có lịch thi" text="Thêm từng môn theo khối, hoặc sao chép nhanh từ kỳ thi khác rồi chỉnh ngày."
                                                action={!locked && <button className="ex-btn pri" onClick={openAdd}><Icon name="plus" size={15} />Thêm lịch thi</button>} /></div>
            ) : (
                <div className="ex-days">
                    {days.map(([date, slots]) => (
                        <div key={date} className="ex-day">
                            <div className="ex-day-h"><span>{weekday(date)}, {dmy(date)}</span><small>{Array.from(slots.values()).flat().length} môn thi</small></div>
                            {Array.from(slots.entries()).map(([key, list]) => {
                                const f = list[0];
                                return (
                                    <div className="ex-slot" key={key}>
                                        <div className="ex-slot-t"><b>{hm(f.start_time)} – {addMin(f.start_time, f.duration_minutes)}</b><small>{f.duration_minutes} phút</small></div>
                                        <div>
                                            {list.map((i: any) => (
                                                <span key={i.id} className={`ex-chip g${i.grade} ${bad.has(i.id) ? 'bad' : ''}`}>
                                                    K{i.grade} · {i.subject}<small>{i.exam_format} · {i.class_done}/{i.class_need} phòng</small>
                                                    {!locked && <>
                                                        <button className="ex-ibtn" style={{ width: 24, height: 24 }} title="Sửa" onClick={() => setForm({ grade: i.grade, all: false, subject_id: i.subject_id, exam_date: i.exam_date, start_time: hm(i.start_time), duration_minutes: i.duration_minutes, exam_format: i.exam_format, edit: true })}><Icon name="edit" size={13} /></button>
                                                        <button className="ex-ibtn dng" style={{ width: 24, height: 24 }} title="Xóa" onClick={() => setDel(i)}><Icon name="x" size={13} /></button>
                                                    </>}
                                                </span>
                                            ))}
                                        </div>
                                        <span />
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                </div>
            )}

            <Modal open={!!form} onClose={() => setForm(null)} title={form?.edit ? 'Sửa lịch thi' : 'Thêm lịch thi'} subtitle={period?.name}
                   footer={<><button className="a-btn" onClick={() => setForm(null)}>Hủy</button><button className="a-btn pri" onClick={save} disabled={busy || !form?.subject_id || !form?.exam_date}>{busy ? 'Đang lưu…' : 'Lưu lịch thi'}</button></>}>
                {form && (
                    <div className="ex ex-form" style={{ minHeight: 0 }}>
                        <div className="ex-grid2">
                            <Field label="Khối"><select className="ex-sel" disabled={form.all || form.edit} value={form.grade} onChange={(e) => set('grade', e.target.value)}>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select></Field>
                            <Field label="Môn thi"><select className="ex-sel" disabled={form.edit} value={form.subject_id} onChange={(e) => set('subject_id', e.target.value)}><option value="">— Chọn môn —</option>{ctx.meta.subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
                        </div>
                        {!form.edit && <label className="ex-check"><input type="checkbox" checked={form.all} onChange={(e) => set('all', e.target.checked)} />Áp dụng cùng lịch cho cả 3 khối (10, 11, 12)</label>}
                        <div className="ex-grid3">
                            <Field label="Ngày thi"><input type="date" className="ex-in" min={period?.start_date} max={period?.end_date} value={form.exam_date} onChange={(e) => set('exam_date', e.target.value)} /></Field>
                            <Field label="Giờ bắt đầu"><input type="time" className="ex-in" value={form.start_time} onChange={(e) => set('start_time', e.target.value)} /></Field>
                            <Field label="Thời gian (phút)"><input type="number" className="ex-in" min={15} max={240} step={5} value={form.duration_minutes} onChange={(e) => set('duration_minutes', e.target.value)} /></Field>
                        </div>
                        <Field label="Hình thức" hint={form.start_time ? `Kết thúc lúc ${addMin(form.start_time, Number(form.duration_minutes) || 0)}` : undefined}>
                            <select className="ex-sel" value={form.exam_format} onChange={(e) => set('exam_format', e.target.value)}>{ctx.meta.formats.map((f: string) => <option key={f}>{f}</option>)}</select>
                        </Field>
                        {form.edit && <div className="ex-note"><Icon name="info" size={17} /><span>Môn và khối không đổi được khi sửa. Muốn đổi, hãy xóa lịch thi rồi thêm lại.</span></div>}
                    </div>
                )}
            </Modal>

            <Modal open={!!copy} onClose={() => setCopy(null)} title="Sao chép lịch thi" subtitle={`Vào: ${period?.name || ''}`}
                   footer={<><button className="a-btn" onClick={() => setCopy(null)}>Hủy</button><button className="a-btn pri" onClick={doCopy} disabled={busy || !copy?.from}>{busy ? 'Đang sao chép…' : 'Sao chép'}</button></>}>
                {copy && (
                    <div className="ex ex-form" style={{ minHeight: 0 }}>
                        <Field label="Sao chép từ kỳ thi"><select className="ex-sel" value={copy.from} onChange={(e) => setCopy({ ...copy, from: e.target.value })}>{periods.filter((p) => p.id !== pid).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.schedule_count} môn)</option>)}</select></Field>
                        <Field label="Dời ngày thi (số ngày, âm = lùi)" hint="Ví dụ +180 để chuyển lịch thi học kỳ 1 sang cùng thời điểm của học kỳ 2. Môn rơi ngoài ngày thi của kỳ này sẽ bị bỏ qua."><input type="number" className="ex-in" value={copy.shift} onChange={(e) => setCopy({ ...copy, shift: e.target.value })} /></Field>
                    </div>
                )}
            </Modal>

            <ConfirmDialog open={!!del} danger loading={busy} title="Xóa lịch thi?" confirmText="Xóa" message={<>Xóa môn <b>{del?.subject}</b> khối {del?.grade} ({dm(del?.exam_date)}). Phân công phòng và giám thị của môn này cũng bị xóa.</>} onConfirm={remove} onClose={() => setDel(null)} />
        </div>
    );
}