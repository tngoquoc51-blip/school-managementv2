'use client';
// Tab "Lịch tuần": lưới thời khóa biểu, điều hướng tuần, xuất .ics / in.
import React, { useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Exam, Ico, Loading, Week, addDays, fmtS, mondayOf, qs, sl, useLoad, useSl, WD_LABEL } from './lib';
import { SlotCell } from './parts';
import { downloadIcs } from './ics';

export function TabWeek() {
    const { meta, prefs, tick, openSlot, toast, openReport } = useSl();
    const [date, setDate] = useState(meta.today); const mon = mondayOf(date);
    const L = useLoad<Week>(() => sl<Week>(`week${qs({ date: mon })}`), [mon, tick]); const w = L.data;
    const exp = async (weeks: number) => { try { const r = await sl<{ class: string; slots: any[] }>(`export${qs({ from: mon, to: addDays(mon, weeks * 7 - 1) })}`); downloadIcs(`lich-hoc-${r.class}-${mon}.ics`, r.slots, r.class); toast(`Đã tạo file lịch (.ics) cho ${weeks} tuần – mở bằng Google Calendar / Outlook.`); } catch (e: any) { toast(e.message, 'err'); } };
    if (L.err && !w) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!w) return <Loading rows={7} />;
    const days = w.days.filter((d) => d.weekday <= 7 ? (d.weekday < 7 || prefs.show_sat) : w.has_sun);
    const periods = Array.from({ length: Math.max(w.max_period, meta.periods.length >= 5 ? 5 : w.max_period) }, (_, i) => i + 1);
    const cell = (d: string, p: number) => w.slots.find((s) => s.date === d && s.period === p);
    const examsOn = (d: string): Exam[] => w.exams.filter((e) => e.date === d);
    const isCur = mon === mondayOf(meta.today);
    return (
        <div className="sl-stack-y">
            <Card pad>
                <div className="sl-weekbar">
                    <div className="nav"><Btn onClick={() => setDate(addDays(mon, -7))} title="Tuần trước"><span style={{ display: 'inline-block', transform: 'scaleX(-1)' }}><Ico n="arrow" s={15} /></span></Btn>
                        <div className="lab"><b>Tuần {fmtS(w.from)} – {fmtS(w.to)}/{w.to.slice(0, 4)}</b><small>{isCur ? 'Tuần hiện tại' : mon > meta.today ? 'Tuần sắp tới' : 'Tuần đã qua'}</small></div>
                        <Btn onClick={() => setDate(addDays(mon, 7))} title="Tuần sau"><Ico n="arrow" s={15} /></Btn>
                        <Btn kind="soft" onClick={() => setDate(meta.today)} disabled={isCur}>Hôm nay</Btn>
                        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Chọn ngày" /></div>
                    <div className="ac"><Btn icon="download" onClick={() => exp(1)}>Xuất .ics (tuần)</Btn><Btn icon="download" onClick={() => exp(4)}>Xuất 4 tuần</Btn><Btn icon="file" onClick={() => window.print()}>In lịch</Btn><Btn icon="flag" onClick={() => openReport(null)}>Báo sai lịch</Btn></div>
                </div>
            </Card>
            {w.slots.length === 0 ? <Card><Empty icon="cal" title="Tuần này không có tiết học" hint="Có thể lớp chưa được xếp thời khóa biểu – hãy báo Giáo vụ." /></Card> : (
                <Card pad={false} className="sl-printable">
                    <div className="sl-tt-wrap"><table className={`sl-tt ${prefs.compact ? 'compact' : ''}`}>
                        <thead><tr><th className="p">Tiết</th>{days.map((d) => { const ex = examsOn(d.date); return (
                            <th key={d.date} className={d.is_today ? 'today' : ''}><b>{d.label}</b><small>{fmtS(d.date)}</small>{ex.length > 0 && <span className="ex" title={ex.map((e) => e.subject).join(', ')}>Kiểm tra: {ex.map((e) => e.subject).join(', ')}</span>}</th>); })}</tr></thead>
                        <tbody>{periods.map((p) => { const per = meta.periods.find((x) => x.no === p); return (
                            <tr key={p}><th className="p"><b>Tiết {p}</b>{per && <small>{per.start}–{per.end}</small>}</th>
                                {days.map((d) => { const s = cell(d.date, p); return <td key={d.date} className={d.is_today ? 'today' : ''}>{s ? <SlotCell s={s} compact={prefs.compact} showTeacher={prefs.show_teacher} showRoom={prefs.show_room} onOpen={() => openSlot({ date: s.date, period: s.period })} /> : <span className="free">—</span>}</td>; })}</tr>); })}</tbody></table></div>
                    <div className="sl-legend"><span><i className="now" />Đang học</span><span><i className="abs" />Vắng</span><span><i className="late" />Đi muộn</span><span><i className="hw" />Có bài tập</span><span><i className="nt" />Có ghi chú</span><span><i className="lv" />Đơn nghỉ</span>
                        <small>Bấm vào ô tiết học để xem nội dung, danh sách lớp và thêm ghi chú.</small></div>
                </Card>
            )}
            {w.exams.length > 0 && <Card title="Kiểm tra trong tuần" icon="file"><div className="sl-chips">{w.exams.map((e) => <span key={e.id} className="sl-chip warn"><b>{e.subject}</b> · {WD_LABEL[((new Date(e.date + 'T00:00:00').getDay() + 6) % 7) + 2]} {fmtS(e.date)} · {e.start}</span>)}</div></Card>}
        </div>
    );
}