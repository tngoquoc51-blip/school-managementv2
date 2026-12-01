'use client';
import Link from 'next/link';
import React from 'react';
import { hcSend, useHc, dmy, hm, ago, dow, errText, CHANNEL_ICON } from '@/lib/hr-contact';
import { useHc2 } from './_ctx';
import { Bars, Card, Chip, Columns, Empty, ErrorBox, Kpi, PageLoading } from './_components/ui';

const CH: Record<string, string> = { call: 'Gọi điện', sms: 'SMS', zalo: 'Zalo', message: 'Cổng PH', meeting: 'Gặp mặt', home_visit: 'Thăm nhà', email: 'Email' };

/** Tổng quan: ai cần liên hệ hôm nay, việc đến hạn, lịch hẹn sắp tới, mức độ phủ liên hệ của lớp. */
export default function Overview() {
    const { q, openModal, openStudent, toast, bump, version } = useHc2();
    const { data, error, loading, reload } = useHc<any>('overview', { ...q, v: version });
    if (loading && !data) return <PageLoading />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const { kpi, suggestions, follow_ups, appointments, recent, trend, by_channel, messages } = data;
    const done = async (id: number) => { try { await hcSend('POST', `/logs/${id}/follow-done`, {}, q); toast('Đã hoàn tất liên hệ lại'); bump(); } catch (e) { toast(errText(e), 'err'); } };
    const cov = kpi.coverage ?? 0;

    return (
        <>
            <div className="hc-hero">
                <div className="ring" style={{ ['--p' as any]: cov }}><b>{cov}%</b><small>đã liên hệ<br />30 ngày</small></div>
                <div><h2>{kpi.never > 0 ? `${kpi.never} học sinh chưa từng được liên hệ phụ huynh` : 'Mọi học sinh đã được liên hệ ít nhất một lần'}</h2>
                    <p>{kpi.need_contact > 0 ? `Có ${kpi.need_contact} học sinh nên liên hệ (dấu hiệu học tập, chuyên cần, hẹn liên hệ lại…).` : 'Không có học sinh nào cần ưu tiên.'} {kpi.follow_due > 0 && <b>{kpi.follow_due} việc hẹn liên hệ lại đã đến hạn.</b>}</p>
                    <div className="acts"><Link className="hc-btn light" href="/homeroom/contact/danh-ba">Mở danh bạ</Link><button className="hc-btn glass" onClick={() => openModal({ kind: 'log' })}>Ghi liên hệ</button><Link className="hc-btn glass" href="/homeroom/contact/tin-nhan">Gửi thông báo cả lớp</Link></div></div>
            </div>

            <div className="hc-kpis">
                <Kpi label="Học sinh" value={kpi.students} note={`${kpi.with_phone} có SĐT phụ huynh`} tone={kpi.with_phone < kpi.students ? 'warn' : undefined} />
                <Kpi label="Liên hệ 30 ngày" value={kpi.contacts_30d} note={`${kpi.contacted_30d} học sinh được liên hệ`} />
                <Kpi label="Cần liên hệ" value={kpi.need_contact} note="Theo dữ liệu thật của lớp" tone={kpi.need_contact ? 'warn' : 'ok'} />
                <Kpi label="Hẹn liên hệ lại đến hạn" value={kpi.follow_due} note="Chưa hoàn tất" tone={kpi.follow_due ? 'bad' : 'ok'} />
                <Kpi label="Thông báo đã đọc" value={kpi.msg_read_pct === null ? '—' : `${kpi.msg_read_pct}%`} note={`${kpi.msg_sent_30d} tin gửi trong 30 ngày`} />
            </div>

            <div className="hc-two">
                <Card title="Nên liên hệ ngay" sub="Xếp theo mức ưu tiên từ dữ liệu thật: điểm, vắng học, hạnh kiểm, kỷ luật, học phí, hẹn liên hệ lại" right={<Link className="hc-link" href="/homeroom/contact/danh-ba?need=1">Xem tất cả ({kpi.need_contact})</Link>} flush>
                    {suggestions.length === 0 ? <Empty>Hiện không có học sinh nào cần ưu tiên.</Empty> : <ul className="hc-sug">{suggestions.map((s: any) => (
                        <li key={s.student_id}><button className="who" onClick={() => openStudent(s.student_id)}><b>{s.name}</b><small>{s.code} · {s.last_contact ? `liên hệ ${ago(s.last_contact).toLowerCase()}` : 'chưa liên hệ'}</small></button>
                            <div className="why">{s.reasons.slice(0, 3).map((r: any) => <Chip key={r.key} tone={r.tone}>{r.label}</Chip>)}</div>
                            <div className="go"><button className="hc-btn sm" onClick={() => openModal({ kind: 'log', student_id: s.student_id })}>Ghi</button><button className="hc-btn ghost sm" onClick={() => openModal({ kind: 'msg', student_id: s.student_id, template: s.template })}>Nhắn tin</button></div></li>))}</ul>}
                </Card>
                <div className="hc-stack">
                    <Card title="Hẹn liên hệ lại" sub="7 ngày tới và quá hạn" flush>
                        {follow_ups.length === 0 ? <Empty>Không có việc nào đến hạn.</Empty> : <ul className="hc-list">{follow_ups.map((f: any) => <li key={f.id}><div><b>{f.student}</b><small>{f.topic}</small></div><span className={f.overdue ? 'due bad' : 'due'}>{f.overdue ? 'Quá hạn ' : ''}{dmy(f.follow_up_date)}</span><button className="hc-btn ghost sm" onClick={() => done(f.id)}>Xong</button></li>)}</ul>}
                    </Card>
                    <Card title="Lịch hẹn sắp tới" right={<Link className="hc-link" href="/homeroom/contact/lich-hen">Mở lịch</Link>} flush>
                        {appointments.length === 0 ? <Empty action={<button className="hc-btn sm" onClick={() => openModal({ kind: 'appt' })}>+ Tạo lịch hẹn</button>}>Chưa có lịch hẹn nào.</Empty> : <ul className="hc-list">{appointments.map((a: any) => <li key={a.id}><div><b>{a.student}</b><small>{a.topic}</small></div><span className="due">{dow(a.scheduled_at)} {dmy(a.scheduled_at)} · {hm(a.scheduled_at)}</span></li>)}</ul>}
                    </Card>
                </div>
            </div>

            <div className="hc-three">
                <Card title="Liên hệ 30 ngày gần đây"><Columns height={110} items={trend.map((t: any) => ({ label: t.date.slice(8), value: t.n }))} /></Card>
                <Card title="Hình thức liên hệ (90 ngày)">{Object.keys(by_channel).length === 0 ? <Empty>Chưa có dữ liệu.</Empty> : <Bars items={Object.entries(by_channel).map(([k, v]) => ({ label: CH[k] || k, value: v as number }))} />}</Card>
                <Card title="Thông báo đã gửi" right={<Link className="hc-link" href="/homeroom/contact/tin-nhan">Gửi mới</Link>} flush>
                    {messages.length === 0 ? <Empty>Chưa gửi thông báo nào.</Empty> : <ul className="hc-list">{messages.map((m: any) => <li key={m.id}><div><b>{m.title.length > 38 ? m.title.slice(0, 38) + '…' : m.title}</b><small>{m.recipients} người nhận · {ago(m.created_at)}</small></div></li>)}</ul>}
                </Card>
            </div>

            <Card title="Liên hệ gần đây" right={<Link className="hc-link" href="/homeroom/contact/so-lien-lac">Mở sổ liên lạc</Link>} flush>
                {recent.length === 0 ? <Empty action={<button className="hc-btn sm" onClick={() => openModal({ kind: 'log' })}>+ Ghi liên hệ đầu tiên</button>}>Sổ liên lạc còn trống.</Empty> : <ul className="hc-tl pad">{recent.map((l: any) => <li key={l.id}><span className="ic">{CHANNEL_ICON[l.channel] || '•'}</span><div><b>{l.student}</b> · {l.topic}<p>{l.content}</p><small>{ago(l.created_at)}</small></div></li>)}</ul>}
            </Card>
        </>
    );
}