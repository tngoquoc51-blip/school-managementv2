'use client';
import React, { useState } from 'react';
import { hcSend, useHc, dmy, hm, dow, errText } from '@/lib/hr-contact';
import { useHc2 } from '../_ctx';
import { Card, Chip, Empty, ErrorBox, Field, Modal, PageLoading, Tabs } from '../_components/ui';

const MODE: Record<string, string> = { offline: '🤝 Gặp trực tiếp', phone: '📞 Gọi điện', online: '💻 Trực tuyến' };
const PK: Record<string, string> = { father: 'Bố', mother: 'Mẹ', guardian: 'Người giám hộ', both: 'Cả bố và mẹ' };
const ST: Record<string, [string, any]> = { scheduled: ['Chờ diễn ra', 'info'], done: ['Đã hoàn thành', 'ok'], cancelled: ['Đã hủy', 'gray'], no_show: ['Vắng mặt', 'bad'] };

export default function Appointments() {
    const { q, openModal, openStudent, toast, bump, version } = useHc2();
    const [tab, setTab] = useState<'upcoming' | 'overdue' | 'history'>('upcoming'); const [done, setDone] = useState<any>(null); const [busy, setBusy] = useState(false);
    const { data, error, loading, reload } = useHc<any>('appointments', { ...q, tab, v: version });
    const set = async (id: number, body: any, ok: string) => { setBusy(true); try { await hcSend('POST', `/appointments/${id}/status`, body, q); toast(ok); bump(); setDone(null); } catch (e) { toast(errText(e), 'err'); } finally { setBusy(false); } };
    if (loading && !data) return <PageLoading />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const c = data.counts; const groups: Record<string, any[]> = {}; data.items.forEach((a: any) => (groups[a.scheduled_at.slice(0, 10)] ||= []).push(a));
    return (
        <>
            <div className="hc-filters"><Tabs value={tab} onChange={setTab} items={[{ id: 'upcoming', label: 'Sắp tới', badge: Number(c.up) || undefined }, { id: 'overdue', label: 'Quá hạn chưa ghi nhận', badge: Number(c.late) || undefined }, { id: 'history', label: 'Đã xử lý' }]} />
                <span className="hc-muted">{c.done || 0} đã hoàn thành · {c.ns || 0} vắng mặt · {c.cx || 0} đã hủy</span><button className="hc-btn" onClick={() => openModal({ kind: 'appt' })}>+ Hẹn gặp phụ huynh</button></div>
            {Object.keys(groups).length === 0 ? <Card><Empty action={<button className="hc-btn sm" onClick={() => openModal({ kind: 'appt' })}>+ Tạo lịch hẹn</button>}>{tab === 'upcoming' ? 'Chưa có lịch hẹn sắp tới.' : tab === 'overdue' ? 'Không có buổi hẹn nào bị bỏ sót.' : 'Chưa có lịch sử.'}</Empty></Card> : Object.entries(groups).map(([day, items]) => (
                <section key={day} className="hc-day"><h3><b>{dow(day)}</b> {dmy(day)}</h3>
                    {items.map((a) => (
                        <article key={a.id} className={`hc-apt ${a.status}`}><div className="time"><b>{hm(a.scheduled_at)}</b><small>{a.duration_min} phút</small></div>
                            <div className="info"><b><button className="who link" onClick={() => openStudent(a.student_id)}>{a.student}</button></b> <Chip tone={ST[a.status][1]}>{ST[a.status][0]}</Chip><p>{a.topic}</p><small>{MODE[a.mode]} · Mời: {PK[a.parent_kind]} · {a.place || '—'}{a.notified ? ' · đã báo phụ huynh' : ''}</small>{a.result_note && <p className="res">Kết quả: {a.result_note}</p>}</div>
                            {a.status === 'scheduled' && <div className="rowact"><button className="hc-btn sm" onClick={() => setDone({ id: a.id, student: a.student, result_note: '', follow_up_date: '' })}>Hoàn thành</button><button className="hc-btn ghost sm" disabled={busy} onClick={() => set(a.id, { status: 'no_show' }, 'Đã ghi nhận phụ huynh vắng mặt')}>Vắng mặt</button><button className="hc-btn ghost sm danger" disabled={busy} onClick={() => confirm('Hủy lịch hẹn này?') && set(a.id, { status: 'cancelled' }, 'Đã hủy lịch hẹn')}>Hủy</button></div>}</article>))}</section>))}
            {done && (
                <Modal title={`Hoàn thành buổi hẹn · ${done.student}`} onClose={() => setDone(null)} foot={<><button className="hc-btn ghost" onClick={() => setDone(null)}>Đóng</button><button className="hc-btn" disabled={busy || done.result_note.trim().length < 5} onClick={() => set(done.id, { status: 'done', result_note: done.result_note, follow_up_date: done.follow_up_date || null }, 'Đã hoàn thành và ghi vào sổ liên lạc')}>Hoàn thành & ghi sổ</button></>}>
                    <div className="hc-form"><Field label="Kết quả buổi trao đổi" hint="Sẽ tự ghi vào Sổ liên lạc" full><textarea className="hc-in" rows={4} value={done.result_note} onChange={(e) => setDone({ ...done, result_note: e.target.value })} maxLength={600} autoFocus /></Field>
                        <Field label="Hẹn liên hệ lại (nếu cần)"><input className="hc-in" type="date" min={new Date().toISOString().slice(0, 10)} value={done.follow_up_date} onChange={(e) => setDone({ ...done, follow_up_date: e.target.value })} /></Field></div>
                </Modal>
            )}
        </>
    );
}