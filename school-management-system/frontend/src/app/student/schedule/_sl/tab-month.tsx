'use client';
// Tab "Lịch tháng": lịch tháng có chỉ báo (kiểm tra, vắng, nghỉ phép, ghi chú), bấm ngày xem tiết học trong ngày.
import React, { useEffect, useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Exam, Ico, Loading, Month, NOTE_COLORS, NoteRow, Slot, WD_SHORT, addDays, longDate, mondayOf, pad2, parseYmd, qs, sl, useLoad, useSl } from './lib';
import { AttBadge, ExamCard, StateBadge } from './parts';

export function TabMonth() {
    const { meta, tick, openSlot, openNote } = useSl();
    const [ym, setYm] = useState(meta.today.slice(0, 7)); const [sel, setSel] = useState(meta.today);
    const L = useLoad<Month>(() => sl<Month>(`month${qs({ ym })}`), [ym, tick]); const m = L.data;
    const D = useLoad<{ date: string; label: string; slots: Slot[]; exams: Exam[]; notes: NoteRow[] }>(() => sl(`day${qs({ date: sel })}`), [sel, tick]);
    useEffect(() => { if (sel.slice(0, 7) !== ym) setSel(`${ym}-01`); }, [ym]); // eslint-disable-line
    const shift = (n: number) => { const [y, mo] = ym.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); setYm(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`); };
    if (L.err && !m) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!m) return <Loading rows={7} />;
    const first = `${ym}-01`; const start = mondayOf(first); const last = m.to; const cells: string[] = []; for (let d = start; d <= addDays(mondayOf(last), 6); d = addDays(d, 1)) cells.push(d);
    const by = Object.fromEntries(m.days.map((x) => [x.date, x])); const [yy, mm] = ym.split('-');
    const dd = D.data;
    return (
        <div className="sl-grid g12">
            <div className="span8">
                <Card pad>
                    <div className="sl-weekbar"><div className="nav"><Btn onClick={() => shift(-1)} title="Tháng trước"><span style={{ display: 'inline-block', transform: 'scaleX(-1)' }}><Ico n="arrow" s={15} /></span></Btn><div className="lab"><b>Tháng {Number(mm)} / {yy}</b><small>{m.total_lessons} tiết học trong tháng</small></div><Btn onClick={() => shift(1)} title="Tháng sau"><Ico n="arrow" s={15} /></Btn><Btn kind="soft" onClick={() => { setYm(meta.today.slice(0, 7)); setSel(meta.today); }}>Hôm nay</Btn></div></div>
                    <div className="sl-cal">
                        {[2, 3, 4, 5, 6, 7, 8].map((w) => <div key={w} className="h">{WD_SHORT[w]}</div>)}
                        {cells.map((d) => { const x = by[d]; const out = d.slice(0, 7) !== ym; const dow = parseYmd(d).getDay();
                            return (
                                <button type="button" key={d} className={`c ${out ? 'out' : ''} ${d === meta.today ? 'today' : ''} ${d === sel ? 'sel' : ''} ${dow === 0 ? 'sun' : ''}`} onClick={() => { setSel(d); if (out) setYm(d.slice(0, 7)); }} aria-label={longDate(d)}>
                                    <b>{parseYmd(d).getDate()}</b>
                                    {x && x.lessons > 0 && <span className="n">{x.lessons} tiết</span>}
                                    <span className="dots">{x?.exam ? <i className="ex" title="Có kiểm tra" /> : null}{x?.absent ? <i className="abs" title="Vắng" /> : null}{x?.late ? <i className="late" title="Đi muộn" /> : null}{x?.leave ? <i className="lv" title="Nghỉ phép" /> : null}{x?.notes ? <i className="nt" title="Ghi chú" /> : null}</span>
                                </button>); })}
                    </div>
                    <div className="sl-legend"><span><i className="ex" />Kiểm tra</span><span><i className="abs" />Vắng</span><span><i className="late" />Đi muộn</span><span><i className="lv" />Nghỉ phép</span><span><i className="nt" />Ghi chú</span></div>
                </Card>
            </div>
            <div className="span4 sl-stack-y">
                <Card title={longDate(sel)} icon="cal" pad={false} right={<Btn kind="primary" icon="plus" onClick={() => openNote({ note_date: sel })}>Ghi chú</Btn>}>
                    {!dd ? <Loading rows={3} /> : dd.slots.length === 0 ? <Empty icon="cal" title="Không có tiết học" hint="Ngày nghỉ hoặc chưa xếp lịch." /> : (
                        <div className="sl-list">{dd.slots.map((s) => (<button type="button" key={s.period} className="sl-row" onClick={() => openSlot({ date: s.date, period: s.period })}>
                            <span className="rk" style={{ background: s.color, color: '#fff' }}>{s.period}</span><div><b>{s.subject}</b><small>{s.start}–{s.end}{s.teacher ? ` · ${s.teacher}` : ''}</small></div><span className="bd"><StateBadge s={s} /><AttBadge s={s} /></span></button>))}</div>)}
                </Card>
                {dd && dd.exams.length > 0 && <Card title="Kiểm tra trong ngày" icon="file" pad={false}><div className="sl-examlist">{dd.exams.map((e) => <ExamCard key={e.id} e={e} />)}</div></Card>}
                {dd && dd.notes.length > 0 && <Card title="Ghi chú trong ngày" icon="edit" pad={false}><div className="sl-notelist" style={{ padding: 12 }}>{dd.notes.map((n) => <div key={n.id} className="sl-note" style={{ ['--c' as any]: NOTE_COLORS[n.color] || '#1e88d9' }}><div><b>{n.title}</b>{n.content && <p>{n.content}</p>}</div><div className="a"><Btn kind="soft" icon="edit" onClick={() => openNote(n)} /></div></div>)}</div></Card>}
            </div>
        </div>
    );
}