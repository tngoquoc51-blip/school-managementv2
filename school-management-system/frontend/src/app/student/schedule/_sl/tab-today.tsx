'use client';
// Tab "Hôm nay": tiết đang học + đếm ngược, dòng thời gian trong ngày, thông báo, bài tập, kiểm tra, ghi chú.
import React, { useEffect, useRef, useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Ico, Kpi, Loading, Meter, NOTE_COLORS, Pill, Today, WD_LABEL, hhmm, longDate, sl, tint, useLoad, useNow, useSl } from './lib';
import { AttBadge, ExamCard, HwItem, StateBadge } from './parts';

export function TabToday() {
    const { tick, go, openSlot, openNote, toast, bump } = useSl();
    const L = useLoad<Today>(() => sl<Today>('today'), [tick]); const d = L.data;
    const got = useRef(Date.now()); useEffect(() => { got.current = Date.now(); }, [d]);
    const now = useNow(1000); const left = d?.countdown ? Math.max(0, d.countdown.sec - Math.floor((now - got.current) / 1000)) : null;
    useEffect(() => { if (left === 0 && d?.countdown) { const t = setTimeout(() => L.reload(true), 1500); return () => clearTimeout(t); } }, [left]); // eslint-disable-line
    const [hw, setHw] = useState<Today['homework']>([]); useEffect(() => { if (d) setHw(d.homework); }, [d]);
    if (L.err && !d) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!d) return <Loading rows={6} />;
    const cur = d.current; const nx = d.next; const st = d.stats;
    const pctNow = cur && left !== null ? Math.round(100 - (left / (45 * 60)) * 100) : 0;
    const sameDay = nx && nx.date === d.date;
    const delNote = async (id: number) => { try { await sl(`notes/${id}/toggle`, { method: 'POST' }); toast('Đã hoàn thành ghi chú.'); bump(); } catch (e: any) { toast(e.message, 'err'); } };
    return (
        <div className="sl-stack-y">
            <section className={`sl-live ${cur ? 'on' : ''}`} style={cur ? { ['--c' as any]: cur.color } : undefined}>
                <div className="l">
                    <span className="tag">{cur ? '● ĐANG HỌC' : sameDay ? 'TIẾT TIẾP THEO' : nx ? 'BUỔI HỌC TIẾP THEO' : 'HÔM NAY'}</span>
                    {cur || nx ? (
                        <>
                            <h2>{(cur || nx)!.subject}</h2>
                            <p>Tiết {(cur || nx)!.period} · {(cur || nx)!.start} – {(cur || nx)!.end}{(cur || nx)!.room ? ` · Phòng ${(cur || nx)!.room}` : ''}{(cur || nx)!.teacher ? ` · ${(cur || nx)!.teacher}` : ''}</p>
                            {!cur && nx && nx.date !== d.date && <p>{longDate(nx.date)}</p>}
                            <div className="act"><Btn kind="gold" icon="arrow" onClick={() => openSlot({ date: (cur || nx)!.date, period: (cur || nx)!.period })}>Xem chi tiết tiết học</Btn></div>
                        </>
                    ) : <><h2>Chưa có thời khóa biểu</h2><p>Liên hệ Giáo vụ để được xếp lịch học cho lớp.</p></>}
                </div>
                {left !== null && d.countdown && (
                    <div className="r"><small>{d.countdown.kind === 'end' ? 'Còn lại' : 'Bắt đầu sau'}</small><b>{hhmm(left)}</b>{cur && <Meter value={Math.max(0, Math.min(100, pctNow))} tone="info" />}</div>
                )}
            </section>

            <section className="sl-kpis">
                <Kpi label="Tiết hôm nay" value={st.periods_today} sub={WD_LABEL[((new Date(d.date + 'T00:00:00').getDay() + 6) % 7) + 2]} icon="clock" tone="blue" />
                <Kpi label="Tiến độ tuần" value={`${st.periods_done}/${st.periods_week}`} sub="tiết đã học" icon="chart" tone="teal" onClick={() => go('tuan')} />
                <Kpi label="Vắng tuần này" value={st.absent} sub={st.absent ? 'xem chi tiết chuyên cần' : 'Không vắng buổi nào'} icon="user" tone={st.absent ? 'orange' : 'green'} onClick={() => go('chuyencan')} />
                <Kpi label="Đi muộn" value={st.late} sub="tiết trong tuần" icon="warn" tone={st.late ? 'rose' : 'green'} />
                <Kpi label="Bài tập chưa làm" value={hw.filter((h) => !h.done).length} sub="trong 2 tuần qua" icon="clip" tone={hw.length ? 'orange' : 'green'} onClick={() => go('baitap')} />
                <Kpi label="Kiểm tra sắp tới" value={d.exams.length} sub={d.exams[0] ? `${d.exams[0].subject} · ${d.exams[0].days_left === 0 ? 'hôm nay' : d.exams[0].days_left + ' ngày nữa'}` : '21 ngày tới'} icon="file" tone="rose" onClick={() => go('thi')} />
            </section>

            {d.alerts.length > 0 && (
                <Card title="Thông báo" icon="bell" right={<Pill c="info">{d.alerts.length} mới</Pill>}>
                    <ul className="sl-alerts">{d.alerts.map((a) => (
                        <li key={a.key} className={a.level}><span className="ic"><Ico n={a.level === 'ok' ? 'check' : a.level === 'info' ? 'bell' : 'warn'} s={16} /></span><div><b>{a.title}</b><small>{a.text}</small></div><button type="button" className="go" onClick={() => go(a.tab)}>Xem <Ico n="arrow" s={13} /></button></li>))}</ul>
                </Card>
            )}

            <div className="sl-grid g12">
                <div className="span7">
                    <Card title={`Lịch học hôm nay · ${longDate(d.date)}`} icon="cal" pad={false} right={<Btn kind="soft" onClick={() => go('tuan')}>Xem cả tuần</Btn>}>
                        {d.timeline.length ? (
                            <ol className="sl-tl">{d.timeline.map((s) => (
                                <li key={s.period} className={s.state}>
                                    <div className="t"><b>{s.start}</b><small>{s.end}</small></div>
                                    <button type="button" className="c" style={{ ['--c' as any]: s.color, background: tint(s.color, s.state === 'now' ? 0.2 : 0.08) }} onClick={() => openSlot({ date: s.date, period: s.period })}>
                                        <div><b>{s.subject}</b><small>Tiết {s.period}{s.teacher ? ` · ${s.teacher}` : ''}{s.room ? ` · P.${s.room}` : ''}</small>{s.lesson?.title && <small className="ls">Bài: {s.lesson.title}</small>}</div>
                                        <div className="b"><StateBadge s={s} /><AttBadge s={s} />{s.lesson?.homework && !s.lesson.hw_done && <Pill c="warn">Có bài tập</Pill>}</div>
                                    </button>
                                </li>))}</ol>
                        ) : <Empty icon="cal" title="Hôm nay không có tiết học" hint="Hãy xem lịch tuần để biết buổi học tiếp theo." />}
                    </Card>
                </div>
                <div className="span5 sl-stack-y">
                    <Card title="Bài tập cần làm" icon="clip" pad={false} right={<Btn kind="soft" onClick={() => go('baitap')}>Tất cả</Btn>}>
                        {hw.length ? <div className="sl-hwlist">{hw.slice(0, 5).map((h) => <HwItem key={h.id} h={h} onToggled={(id, done) => setHw((x) => x.map((y) => (y.id === id ? { ...y, done } : y)))} />)}</div> : <Empty icon="check" title="Không còn bài tập" hint="Bạn đã hoàn thành mọi bài tập về nhà." />}
                    </Card>
                    <Card title="Kiểm tra sắp tới" icon="file" pad={false} right={<Btn kind="soft" onClick={() => go('thi')}>Lịch thi</Btn>}>
                        {d.exams.length ? <div className="sl-examlist">{d.exams.slice(0, 3).map((e) => <ExamCard key={e.id} e={e} />)}</div> : <Empty icon="file" title="Chưa có lịch kiểm tra" />}
                    </Card>
                    <Card title="Ghi chú & nhắc việc" icon="edit" pad={false} right={<Btn kind="primary" icon="plus" onClick={() => openNote({ note_date: d.date })}>Thêm</Btn>}>
                        {d.notes.length ? <div className="sl-notelist" style={{ padding: 12 }}>{d.notes.map((n) => (
                                <div key={n.id} className="sl-note" style={{ ['--c' as any]: NOTE_COLORS[n.color] || '#1e88d9' }}><div><b>{n.pinned ? '📌 ' : ''}{n.title}</b>{n.content && <p>{n.content}</p>}</div><div className="a"><Btn kind="soft" icon="check" onClick={() => delNote(n.id)} title="Đánh dấu xong" /></div></div>))}</div>
                            : <Empty icon="edit" title="Chưa có ghi chú hôm nay" />}
                    </Card>
                </div>
            </div>
        </div>
    );
}