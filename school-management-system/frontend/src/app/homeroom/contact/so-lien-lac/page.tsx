'use client';
import React, { useEffect, useState } from 'react';
import { hcSend, useHc, dmy, hm, errText, CHANNEL_ICON } from '@/lib/hr-contact';
import { useHc2 } from '../_ctx';
import { outcomeLabel } from '../_components/StudentDrawer';
import { Card, Chip, Empty, ErrorBox, Modal, PageLoading, Pager, Field } from '../_components/ui';

const OUT_TONE: Record<string, any> = { success: 'ok', promised: 'ok', callback: 'info', no_answer: 'warn', wrong_number: 'bad', refused: 'bad' };

export default function ContactLog() {
    const { q, openModal, openStudent, toast, bump, version } = useHc2(); const meta = useHc<any>('meta', q).data;
    const [f, setF] = useState({ q: '', channel: '', outcome: '', follow: '', page: 1 }); const [text, setText] = useState(''); const [edit, setEdit] = useState<any>(null); const [busy, setBusy] = useState(false);
    useEffect(() => { const t = setTimeout(() => setF((o) => ({ ...o, q: text, page: 1 })), 300); return () => clearTimeout(t); }, [text]);
    const { data, error, loading, reload } = useHc<any>('logs', { ...q, ...f, v: version });
    const act = async (fn: () => Promise<any>, ok: string) => { setBusy(true); try { await fn(); toast(ok); bump(); setEdit(null); } catch (e) { toast(errText(e), 'err'); } finally { setBusy(false); } };
    if (loading && !data) return <PageLoading />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    return (
        <>
            <div className="hc-filters"><input className="hc-in" placeholder="Tìm tên học sinh, chủ đề, nội dung…" value={text} onChange={(e) => setText(e.target.value)} />
                <select className="hc-in" value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value, page: 1 })}><option value="">Mọi hình thức</option>{meta && Object.entries(meta.channels).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}</select>
                <select className="hc-in" value={f.outcome} onChange={(e) => setF({ ...f, outcome: e.target.value, page: 1 })}><option value="">Mọi kết quả</option>{meta && Object.entries(meta.outcomes).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}</select>
                <select className="hc-in" value={f.follow} onChange={(e) => setF({ ...f, follow: e.target.value, page: 1 })}><option value="">Hẹn liên hệ lại: tất cả</option><option value="overdue">Quá hạn</option><option value="open">Chưa hoàn tất</option><option value="done">Đã hoàn tất</option></select>
                <button className="hc-btn" onClick={() => openModal({ kind: 'log' })}>+ Ghi liên hệ</button></div>
            <Card flush>
                {data.items.length === 0 ? <Empty action={<button className="hc-btn sm" onClick={() => openModal({ kind: 'log' })}>+ Ghi liên hệ</button>}>Không có bản ghi phù hợp.</Empty> : (
                    <>
                        <ul className="hc-tl pad">{data.items.map((l: any) => (
                            <li key={l.id}><span className="ic">{CHANNEL_ICON[l.channel]}</span>
                                <div><div className="head"><button className="who link" onClick={() => openStudent(l.student_id)}><b>{l.student}</b></button><small>{l.student_code}</small><span className="dot">·</span><b>{l.topic}</b>{l.outcome && <Chip tone={OUT_TONE[l.outcome]}>{outcomeLabel(l.outcome)}</Chip>}
                                    {l.follow_up_date && (l.follow_up_done ? <Chip tone="ok">Đã liên hệ lại</Chip> : <Chip tone={l.follow_up_date < new Date().toISOString().slice(0, 10) ? 'bad' : 'info'}>Hẹn lại {dmy(l.follow_up_date)}</Chip>)}{l.source !== 'manual' && <Chip tone="gray">{l.source === 'appointment' ? 'Từ lịch hẹn' : 'Từ tin nhắn'}</Chip>}</div>
                                    <p>{l.content}</p><small>{dmy(l.created_at)} {hm(l.created_at)}{l.parent_name ? ` · với ${l.parent_name}` : ''}{l.duration_min ? ` · ${l.duration_min} phút` : ''}</small></div>
                                <div className="rowact">{l.follow_up_date && !l.follow_up_done && <button className="hc-btn ghost sm" disabled={busy} onClick={() => act(() => hcSend('POST', `/logs/${l.id}/follow-done`, {}, q), 'Đã hoàn tất liên hệ lại')}>Đã liên hệ lại</button>}
                                    <button className="hc-btn ghost sm" onClick={() => setEdit({ ...l, follow_up_date: l.follow_up_date?.slice(0, 10) || '' })}>Sửa</button>
                                    <button className="hc-btn ghost sm danger" onClick={() => confirm('Xóa bản ghi liên hệ này?') && act(() => hcSend('DELETE', `/logs/${l.id}`, undefined, q), 'Đã xóa bản ghi')}>Xóa</button></div></li>))}</ul>
                        <Pager page={data.page} pages={data.pages} total={data.total} onPage={(p) => setF({ ...f, page: p })} />
                    </>
                )}
            </Card>
            {edit && meta && (
                <Modal title="Sửa bản ghi liên hệ" onClose={() => setEdit(null)} foot={<><button className="hc-btn ghost" onClick={() => setEdit(null)}>Hủy</button><button className="hc-btn" disabled={busy || edit.content.trim().length < 5} onClick={() => act(() => hcSend('PUT', `/logs/${edit.id}`, { student_id: edit.student_id, contact_with: edit.contact_with, channel: edit.channel, topic: edit.topic, content: edit.content, outcome: edit.outcome || null, follow_up_date: edit.follow_up_date || null, duration_min: edit.duration_min || null, parent_name: edit.parent_name || null }, q), 'Đã cập nhật')}>Lưu</button></>}>
                    <div className="hc-form">
                        <Field label="Hình thức"><select className="hc-in" value={edit.channel} onChange={(e) => setEdit({ ...edit, channel: e.target.value })}>{Object.entries(meta.channels).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}</select></Field>
                        <Field label="Kết quả"><select className="hc-in" value={edit.outcome || ''} onChange={(e) => setEdit({ ...edit, outcome: e.target.value })}><option value="">—</option>{Object.entries(meta.outcomes).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}</select></Field>
                        <Field label="Chủ đề" full><input className="hc-in" value={edit.topic} onChange={(e) => setEdit({ ...edit, topic: e.target.value })} maxLength={80} /></Field>
                        <Field label="Nội dung" full><textarea className="hc-in" rows={4} value={edit.content} onChange={(e) => setEdit({ ...edit, content: e.target.value })} maxLength={2000} /></Field>
                        <Field label="Hẹn liên hệ lại"><input className="hc-in" type="date" value={edit.follow_up_date} onChange={(e) => setEdit({ ...edit, follow_up_date: e.target.value })} /></Field>
                    </div>
                </Modal>
            )}
        </>
    );
}