'use client';
import React, { useState } from 'react';
import { hcGet, hcSend, useHc, dmy, hm, ago, errText, CHANNEL_ICON } from '@/lib/hr-contact';
import { useHc2 } from '../_ctx';
import { Avatar, Chip, Drawer, Empty, ErrorBox, PageLoading, Tabs } from './ui';

const OUT_TONE: Record<string, any> = { success: 'ok', promised: 'ok', callback: 'info', no_answer: 'warn', wrong_number: 'bad', refused: 'bad' };
const APT: Record<string, [string, any]> = { scheduled: ['Chờ diễn ra', 'info'], done: ['Đã hoàn thành', 'ok'], cancelled: ['Đã hủy', 'gray'], no_show: ['Vắng mặt', 'bad'] };

/** Hồ sơ liên hệ của một học sinh: phụ huynh, lịch sử, lịch hẹn, tin đã gửi, dấu hiệu cần chú ý. */
export function StudentDrawer() {
    const { studentId, openStudent, q, openModal, toast, version } = useHc2();
    if (studentId === null) return null;
    return <Drawer title="Hồ sơ liên hệ phụ huynh" onClose={() => openStudent(null)}><Profile id={studentId} q={q} v={version} openModal={openModal} toast={toast} /></Drawer>;
}

function Profile({ id, q, v, openModal, toast }: any) {
    const { data, error, loading, reload } = useHc<any>(`students/${id}`, { ...q, v });
    const [tab, setTab] = useState<'logs' | 'apt' | 'msg'>('logs'); const [phones, setPhones] = useState<any[] | null>(null);
    if (loading && !data) return <PageLoading />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const s = data.student, a = data.academic, sug = data.suggestion;
    const reveal = async () => { try { setPhones(await hcGet<any[]>(`/students/${id}/phones`, q)); toast('Đã hiện số điện thoại (lượt xem được ghi vào nhật ký hệ thống)'); } catch (e) { toast(errText(e), 'err'); } };
    const parents = phones || data.parents;
    return (
        <div>
            <div className="hc-prof"><Avatar name={s.name} size={54} /><div><h3>{s.name}</h3><p>{s.code} · Lớp {s.class} · {s.gender}</p></div>
                <div className="acts"><button className="hc-btn sm" onClick={() => openModal({ kind: 'log', student_id: id })}>Ghi liên hệ</button><button className="hc-btn ghost sm" onClick={() => openModal({ kind: 'appt', student_id: id })}>Hẹn gặp</button><button className="hc-btn ghost sm" onClick={() => openModal({ kind: 'msg', student_id: id })}>Nhắn tin</button></div></div>

            {sug && <div className="hc-why"><b>Nên liên hệ vì:</b>{sug.reasons.map((r: any) => <Chip key={r.key} tone={r.tone}>{r.label}</Chip>)}<button className="hc-btn sm" onClick={() => openModal({ kind: 'msg', student_id: id, template: sug.template })}>Soạn tin gợi ý</button></div>}

            <div className="hc-grid2">
                <div className="hc-box"><h4>Phụ huynh <button className="hc-link" onClick={reveal} disabled={!!phones}>{phones ? 'Đã hiện số' : 'Hiện số đầy đủ'}</button></h4>
                    {parents.length === 0 ? <p className="hc-muted">Chưa có thông tin phụ huynh.</p> : parents.map((p: any) => (
                        <div key={p.kind} className="hc-par"><div><b>{p.name || '—'}</b><small>{p.label}{p.job ? ` · ${p.job}` : ''}{p.birth_year ? ` · sinh ${p.birth_year}` : ''}</small></div>
                            {p.phone ? <a href={phones ? `tel:${p.phone}` : undefined} className="ph">{p.phone}</a> : <Chip tone="bad">Thiếu SĐT</Chip>}</div>))}</div>
                <div className="hc-box"><h4>Tình hình học tập</h4>
                    {a ? <dl className="hc-kv"><dt>Điểm TB</dt><dd>{a.avg ?? '—'} {a.level && <Chip tone="info">{a.level}</Chip>}</dd><dt>Chuyên cần</dt><dd>{a.att_rate ?? '—'}%</dd><dt>Vắng không phép</dt><dd>{a.unexcused}</dd><dt>Hạnh kiểm</dt><dd>{a.conduct || '—'}</dd><dt>Còn nợ học phí</dt><dd>{a.debt ? a.debt.toLocaleString('vi-VN') + ' đ' : '—'}</dd></dl> : <p className="hc-muted">Chưa có dữ liệu.</p>}</div>
            </div>

            <Tabs value={tab} onChange={setTab} items={[{ id: 'logs', label: `Sổ liên lạc (${data.logs.length})` }, { id: 'apt', label: `Lịch hẹn (${data.appointments.length})` }, { id: 'msg', label: `Tin đã gửi (${data.messages.length})` }]} />
            <div className="hc-tabbody">
                {tab === 'logs' && (data.logs.length === 0 ? <Empty>Chưa liên hệ phụ huynh lần nào.</Empty> : <ul className="hc-tl">{data.logs.map((l: any) => (
                    <li key={l.id}><span className="ic">{CHANNEL_ICON[l.channel] || '•'}</span><div><b>{l.topic}</b> {l.outcome && <Chip tone={OUT_TONE[l.outcome]}>{outcomeLabel(l.outcome)}</Chip>}<p>{l.content}</p>
                        <small>{dmy(l.created_at)} {hm(l.created_at)}{l.parent_name ? ` · với ${l.parent_name}` : ''}{l.follow_up_date && !l.follow_up_done ? ` · hẹn liên hệ lại ${dmy(l.follow_up_date)}` : ''}</small></div></li>))}</ul>)}
                {tab === 'apt' && (data.appointments.length === 0 ? <Empty>Chưa có lịch hẹn.</Empty> : <ul className="hc-tl">{data.appointments.map((x: any) => <li key={x.id}><span className="ic">📅</span><div><b>{x.topic}</b> <Chip tone={APT[x.status][1]}>{APT[x.status][0]}</Chip><p>{dmy(x.scheduled_at)} {hm(x.scheduled_at)} · {x.place || '—'}</p>{x.result_note && <small>Kết quả: {x.result_note}</small>}</div></li>)}</ul>)}
                {tab === 'msg' && (data.messages.length === 0 ? <Empty>Chưa gửi thông báo nào.</Empty> : <ul className="hc-tl">{data.messages.map((m: any) => <li key={m.id}><span className="ic">🔔</span><div><b>{m.title}</b> {!m.delivered ? <Chip tone="bad">Chưa có tài khoản</Chip> : m.is_read ? <Chip tone="ok">Đã đọc</Chip> : <Chip tone="warn">Chưa đọc</Chip>}<p>{m.body}</p><small>{dmy(m.created_at)} {hm(m.created_at)}</small></div></li>)}</ul>)}
            </div>
        </div>
    );
}
const OUTCOME_LABEL: Record<string, string> = { success: 'Thành công', no_answer: 'Không liên lạc được', promised: 'Hứa phối hợp', callback: 'Hẹn gọi lại', refused: 'Không hợp tác', wrong_number: 'Sai số' };
export const outcomeLabel = (k: string) => OUTCOME_LABEL[k] || k;