'use client';
// Tab "Chuyên cần": tỷ lệ đi học, thống kê theo môn / thứ, danh sách tiết vắng, đơn xin nghỉ.
import React from 'react';
import { ATT, Att, Btn, Card, Donut, Empty, ErrorBox, HBars, Kpi, LEAVE_S, LEAVE_T, Loading, Pill, fmtS, longDate, sl, useLoad, useSl } from './lib';

export function TabAttendance() {
    const { tick, openLeave, toast, bump, openSlot } = useSl(); const L = useLoad<Att>(() => sl<Att>('attendance'), [tick]); const d = L.data;
    if (L.err && !d) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!d) return <Loading rows={6} />;
    const c = d.counts; const cancel = async (id: number) => { if (!confirm('Hủy đơn xin nghỉ này?')) return; try { const r = await sl<{ message: string }>(`leaves/${id}/cancel`, { method: 'POST' }); toast(r.message); bump(); } catch (e: any) { toast(e.message, 'err'); } };
    return (
        <div className="sl-stack-y">
            <section className="sl-kpis">
                <Kpi label="Tỷ lệ chuyên cần" value={d.rate === null ? '—' : `${d.rate}%`} sub={`${d.total} tiết đã điểm danh`} icon="check" tone={d.rate !== null && d.rate < 90 ? 'orange' : 'green'} />
                <Kpi label="Có mặt" value={c.present || 0} sub="tiết" icon="user" tone="teal" />
                <Kpi label="Đi muộn" value={c.late || 0} sub="tiết" icon="clock" tone={c.late ? 'orange' : 'blue'} />
                <Kpi label="Vắng có phép" value={c.excused || 0} sub="tiết" icon="file" tone="blue" />
                <Kpi label="Vắng không phép" value={c.unexcused || 0} sub="tiết" icon="warn" tone={c.unexcused ? 'rose' : 'green'} />
                <Kpi label="Ngày vắng (cả ngày)" value={d.absent_days} sub="theo sổ điểm danh ngày" icon="cal" tone="blue" />
            </section>
            <div className="sl-grid g12">
                <div className="span4"><Card title="Cơ cấu điểm danh" icon="chart"><Donut center={`${d.rate ?? '—'}%`} parts={[{ t: 'Có mặt', v: c.present || 0, c: '#16a34a' }, { t: 'Đi muộn', v: c.late || 0, c: '#f59e0b' }, { t: 'Vắng có phép', v: c.excused || 0, c: '#1e88d9' }, { t: 'Vắng không phép', v: c.unexcused || 0, c: '#e11d48' }]} /></Card></div>
                <div className="span4"><Card title="Vắng theo môn" icon="list">{d.by_subject.length ? <HBars rows={d.by_subject.map((s) => ({ t: s.subject, v: s.absent, c: s.color, sub: `/${s.n}` }))} /> : <Empty title="Chưa có dữ liệu" />}</Card></div>
                <div className="span4"><Card title="Vắng theo thứ" icon="cal">{d.by_weekday.length ? <HBars rows={d.by_weekday.map((s) => ({ t: s.label, v: s.absent, c: '#e11d48', sub: `/${s.n}` }))} /> : <Empty title="Chưa có dữ liệu" />}</Card></div>
            </div>
            <div className="sl-grid g12">
                <div className="span6"><Card title="Các tiết vắng gần đây" icon="warn" pad={false}>{d.recent_absent.length ? <div className="sl-list">{d.recent_absent.map((a, i) => (
                    <button type="button" key={i} className="sl-row" onClick={() => openSlot({ date: a.date, period: a.period })}><span className="rk w">{a.period}</span><div><b>{a.subject || 'Tiết học'}</b><small>{longDate(a.date)}{a.note ? ` · ${a.note}` : ''}</small></div><Pill c={ATT[a.status]?.c || 'mute'}>{ATT[a.status]?.t || a.status}</Pill></button>))}</div> : <Empty icon="check" title="Không có tiết vắng" hint="Bạn đi học đầy đủ – rất tốt!" />}</Card></div>
                <div className="span6"><Card title="Đơn xin nghỉ học" icon="send" pad={false} right={<Btn kind="primary" icon="plus" onClick={openLeave}>Xin nghỉ</Btn>}>
                    {d.leaves.length ? <div className="sl-list">{d.leaves.map((l) => (<div key={l.id} className="sl-row static"><span className="rk"><span style={{ fontSize: 11 }}>{fmtS(l.from)}</span></span>
                            <div><b>{LEAVE_T[l.type] || l.type}: {fmtS(l.from)}{l.to !== l.from ? ` – ${fmtS(l.to)}` : ''}</b><small>{l.reason}{l.note ? ` · GVCN: ${l.note}` : ''}</small></div>
                            <span className="bd"><Pill c={LEAVE_S[l.status]?.c || 'mute'}>{LEAVE_S[l.status]?.t || l.status}</Pill>{l.status === 'pending' && <Btn kind="danger" icon="x" onClick={() => cancel(l.id)} title="Hủy đơn" />}</span></div>))}</div>
                        : <Empty icon="send" title="Chưa có đơn xin nghỉ" hint="Khi cần nghỉ học, hãy gửi đơn để GVCN duyệt." action={<Btn kind="primary" icon="plus" onClick={openLeave}>Xin nghỉ học</Btn>} />}</Card></div>
            </div>
        </div>
    );
}