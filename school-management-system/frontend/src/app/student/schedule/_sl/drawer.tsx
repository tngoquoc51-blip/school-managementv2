'use client';
// Ngăn chi tiết một tiết học: tổng quan · danh sách lớp · ghi chú · các buổi trước.
import React, { useEffect, useState } from 'react';
import { ATT, Btn, Card, Detail, Drawer, Empty, ErrorBox, Ico, Loading, Mate, NOTE_COLORS, Pill, Seg, fmtD, initials, longDate, qs, sl, useDebounced, useLoad, useSl } from './lib';
import { AttBadge, StateBadge } from './parts';

export function SlotDrawer({ at, onClose }: { at: { date: string; period: number } | null; onClose: () => void }) {
    const { tick, bump, toast, openNote, openReport } = useSl();
    const [tab, setTab] = useState<'tq' | 'lop' | 'note' | 'prev'>('tq');
    useEffect(() => { if (at) setTab('tq'); }, [at?.date, at?.period]);
    const L = useLoad<Detail>(() => (at ? sl<Detail>(`lesson${qs({ date: at.date, period: at.period })}`) : Promise.reject(new Error('x'))), [at?.date, at?.period, tick]);
    const d = L.data; const s = d?.slot;
    const toggleHw = async () => { if (!d?.log) return; try { const r = await sl<{ done: boolean }>(`homework/${d.log.id}/toggle`, { method: 'POST' }); toast(r.done ? 'Đã đánh dấu làm xong bài tập.' : 'Đã bỏ đánh dấu.'); L.reload(true); bump(); } catch (e: any) { toast(e.message, 'err'); } };
    const delNote = async (id: number) => { if (!confirm('Xóa ghi chú này?')) return; try { await sl(`notes/${id}`, { method: 'DELETE' }); toast('Đã xóa ghi chú.'); bump(); } catch (e: any) { toast(e.message, 'err'); } };
    return (
        <Drawer open={!!at} onClose={onClose} wide
                title={s ? <span className="sl-dr-title" style={{ ['--c' as any]: s.color }}><i />{s.subject}</span> : 'Chi tiết tiết học'}
                sub={s ? <>{longDate(s.date)} · Tiết {s.period} ({s.start} – {s.end}) {s.room ? `· Phòng ${s.room}` : ''}</> : ''}
                foot={s && <><Btn icon="plus" kind="soft" onClick={() => openNote({ note_date: s.date, period: s.period, class_subject_id: s.class_subject_id, title: `${s.subject} – ` })}>Thêm ghi chú</Btn><Btn icon="flag" onClick={() => openReport({ weekday: s.weekday, period: s.period })}>Báo sai lịch</Btn></>}>
            {L.err && !d ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !d || !s ? <Loading rows={5} /> : (
                <div className="sl-stack-y">
                    <div className="sl-dr-hero" style={{ background: `linear-gradient(135deg, ${s.color}, #0a2e57)` }}>
                        <div><small>Giáo viên bộ môn</small><b>{d.teacher?.full_name || s.teacher || 'Chưa phân công'}</b>{d.teacher?.phone && <span><Ico n="phone" s={13} /> {d.teacher.phone}</span>}{d.teacher?.email && <span><Ico n="mail" s={13} /> {d.teacher.email}</span>}</div>
                        <div className="r"><StateBadge s={s} /><AttBadge s={s} /></div>
                    </div>
                    <Seg value={tab} onChange={setTab} options={[{ v: 'tq', t: 'Tổng quan' }, { v: 'lop', t: `Danh sách lớp ${d.class_size}` }, { v: 'note', t: 'Ghi chú', n: d.notes.length }, { v: 'prev', t: 'Buổi trước' }]} />
                    {tab === 'tq' && (
                        <>
                            <Card title="Nội dung bài học" icon="book">
                                {d.log ? (
                                    <div className="sl-lesson">
                                        <h4>{d.log.no ? `Tiết ${d.log.no}: ` : ''}{d.log.title || 'Chưa có tiêu đề'}</h4>
                                        {d.log.content && <p>{d.log.content}</p>}
                                        {d.log.equipment && <small>Dụng cụ cần mang: {d.log.equipment}</small>}
                                        {d.log.remark && <small>Nhận xét: {d.log.remark}</small>}
                                    </div>
                                ) : <Empty icon="book" title="Giáo viên chưa ghi sổ đầu bài" hint={s.state === 'upcoming' ? 'Nội dung sẽ hiện sau khi tiết học diễn ra.' : 'Nội dung tiết này chưa được cập nhật.'} />}
                            </Card>
                            {d.log?.homework && (
                                <Card title="Bài tập về nhà" icon="clip" right={<Btn kind={s.lesson?.hw_done ? 'ok' : 'primary'} icon="check" onClick={toggleHw}>{s.lesson?.hw_done ? 'Đã làm xong' : 'Đánh dấu đã làm'}</Btn>}><p className="sl-hwtext">{d.log.homework}</p></Card>
                            )}
                            <Card title="Thông tin tiết học" icon="clock">
                                <dl className="sl-dl"><dt>Thời gian</dt><dd>{s.start} – {s.end} ({longDate(s.date)})</dd><dt>Phòng học</dt><dd>{s.room || '—'}</dd><dt>Lớp</dt><dd>{d.class_name} · {d.class_size} học sinh</dd>
                                    <dt>Điểm danh</dt><dd>{s.att ? <Pill c={ATT[s.att.status]?.c}>{ATT[s.att.status]?.t}</Pill> : <span className="mute">Chưa điểm danh</span>}{s.att?.note ? ` · ${s.att.note}` : ''}</dd>
                                    <dt>Buổi kế tiếp</dt><dd>{d.next_date ? longDate(d.next_date) : '—'}</dd></dl>
                            </Card>
                        </>
                    )}
                    {tab === 'lop' && <ClassList date={s.date} />}
                    {tab === 'note' && (
                        <Card title="Ghi chú cho tiết này" icon="edit" right={<Btn kind="primary" icon="plus" onClick={() => openNote({ note_date: s.date, period: s.period, class_subject_id: s.class_subject_id, title: `${s.subject} – ` })}>Thêm</Btn>}>
                            {d.notes.length ? <div className="sl-notelist">{d.notes.map((n) => (
                                    <div key={n.id} className="sl-note" style={{ ['--c' as any]: NOTE_COLORS[n.color] || '#1e88d9' }}><div><b>{n.title}</b>{n.content && <p>{n.content}</p>}</div><div className="a"><Btn kind="soft" icon="edit" onClick={() => openNote(n)} /><Btn kind="danger" icon="trash" onClick={() => delNote(n.id)} /></div></div>))}</div>
                                : <Empty icon="edit" title="Chưa có ghi chú" hint="Ghi lại điều cần mang, câu hỏi muốn hỏi thầy cô…" />}
                        </Card>
                    )}
                    {tab === 'prev' && (
                        <Card title={`Các buổi học ${s.subject} gần đây`} icon="list" pad={false}>
                            {d.recent.length ? <div className="sl-list">{d.recent.map((r) => (<div key={r.id} className="sl-row static"><span className="rk">{r.no ?? '·'}</span><div><b>{r.title || 'Không có tiêu đề'}</b><small>{longDate(r.date)} · Tiết {r.period}{r.homework ? ` · BT: ${r.homework}` : ''}</small></div></div>))}</div> : <Empty title="Chưa có buổi học nào được ghi sổ" />}
                        </Card>
                    )}
                </div>
            )}
        </Drawer>
    );
}

function ClassList({ date }: { date: string }) {
    const [q, setQ] = useState(''); const dq = useDebounced(q);
    const L = useLoad<{ class: string; total: number; data: Mate[] }>(() => sl(`classmates${qs({ q: dq })}`), [dq]);
    const d = L.data;
    return (
        <Card title={`Danh sách lớp ${d?.class || ''}`} icon="users" right={<Pill c="info">{d?.total ?? '…'} học sinh</Pill>} pad={false}>
            <div style={{ padding: '0 16px 12px' }}><label className="sl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên hoặc mã học sinh…" /></label></div>
            {L.err && !d ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !d ? <Loading rows={5} /> : d.data.length === 0 ? <Empty icon="users" title="Không tìm thấy học sinh" /> : (
                <div className="sl-tbl-wrap"><table className="sl-tbl"><thead><tr><th>STT</th><th>Mã HS</th><th>Họ và tên</th><th>Chức vụ / Tổ</th></tr></thead>
                    <tbody>{d.data.map((m) => (<tr key={m.id} className={m.is_me ? 'me' : ''}><td>{m.stt}</td><td><code>{m.code}</code></td><td><div className="sl-person"><span className="av">{initials(m.name)}</span><div><b>{m.name}{m.is_me ? ' (bạn)' : ''}</b><small>{m.birth_date ? fmtD(m.birth_date) : ''}</small></div></div></td>
                        <td>{m.role ? <Pill c="info">{m.role}</Pill> : null}{m.group_no ? <Pill c="mute">Tổ {m.group_no}</Pill> : null}{!m.role && !m.group_no ? '—' : null}</td></tr>))}</tbody></table></div>)}
        </Card>
    );
}