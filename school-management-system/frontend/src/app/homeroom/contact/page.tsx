'use client';

import { useCallback, useEffect, useState } from 'react';
import { homeroomContact } from '@/services/homeroomContact';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Badge, Empty, Field, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { Av, CtModal, Drawer, NotifyProvider, useNotify } from '@/modules/academic/contact/ui';
import { CHANNELS, KIND_LABEL, STATUS, ago, when } from '@/modules/academic/contact/lib';
import '../../admin/exams/exams.css';
import '../../academic/website/lien-he/contact.css';

const errOf = (e: any) => e?.response?.data?.message || (e?.response?.data?.errors && String(Object.values(e.response.data.errors)[0])) || e?.message || 'Có lỗi xảy ra.';

/** GVCN (cn0001–cn0018): tin nhắn liên hệ do Giáo vụ chuyển – xem, trả lời phụ huynh, ghi chú, trả lại Giáo vụ. Tự cập nhật mỗi 30 giây. */
export default function HomeroomContactPage() {
    return <NotifyProvider><Inner /></NotifyProvider>;
}

function Inner() {
    const notify = useNotify();
    const [status, setStatus] = useState('open');
    const [q, setQ] = useState('');
    const [d, setD] = useState<any>(null);
    const [err, setErr] = useState('');
    const [open, setOpen] = useState<number | null>(null);
    const [tick, setTick] = useState(0);
    const bump = useCallback(() => setTick((t) => t + 1), []);

    useEffect(() => {
        const t = setTimeout(() => homeroomContact.list({ status, q: q || undefined }).then((r) => { setD(r); setErr(''); }).catch((e) => setErr(errOf(e))), q ? 280 : 0);
        return () => clearTimeout(t);
    }, [status, q, tick]);
    useEffect(() => { const t = setInterval(() => { if (!document.hidden) bump(); }, 30000); return () => clearInterval(t); }, [bump]);

    if (err && !d) return <div className="ex"><div className="ex-card"><Empty icon="alert" title="Chưa xem được tin nhắn" text={err} action={<button className="ex-btn pri" onClick={bump}>Thử lại</button>} /></div></div>;
    if (!d) return <div className="ex"><Spinner /></div>;
    const c = d.counts;
    const tabs: [string, string, number][] = [['open', 'Đang xử lý', c.open], ['done', 'Đã trả lời', c.done], ['all', 'Tất cả', c.all]];

    return (
        <div className="ex">
            <header className="ex-hero">
                <div><h1>Tin nhắn liên hệ của lớp</h1><p>Các tin phụ huynh, học sinh gửi qua website do Giáo vụ chuyển cho bạn. Trả lời, ghi chú hoặc trả lại Giáo vụ; mọi thao tác được ghi lại và Giáo vụ thấy ngay.</p></div>
                <div className="ex-hero-r"><button className="ex-btn glass" onClick={bump}><Icon name="history" size={15} />Làm mới</button></div>
            </header>
            <div className="ex-kpis">
                <Kpi tone={c.open ? 'amber' : 'green'} icon="list" label="Đang chờ tôi xử lý" value={c.open} hint={`Thời hạn phản hồi ${d.sla_hours} giờ`} />
                <Kpi tone="green" icon="check" label="Đã trả lời" value={c.done} />
                <Kpi tone="indigo" icon="info" label="Tổng tin được giao" value={c.all} />
            </div>
            <div className="ex-card"><div className="ex-bar-row"><div className="ct-seg">{tabs.map(([k, l, n]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l} ({n})</button>)}</div><div className="ex-grow" /><input className="ex-in" style={{ minWidth: 240 }} placeholder="Tìm tên, số điện thoại, nội dung…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
            {d.items.length === 0 ? <div className="ex-card"><Empty icon="check" title={status === 'open' ? 'Không có tin nào đang chờ' : 'Không có tin nhắn'} text="Khi Giáo vụ chuyển tin liên hệ liên quan đến lớp của bạn, tin sẽ hiện ở đây." /></div> : (
                <div className="ex-list">{d.items.map((m: any) => {
                    const hrs = (Date.now() - new Date(String(m.created_at).replace(' ', 'T')).getTime()) / 3600000;
                    const late = m.status !== 'done' && !m.first_response_at && hrs > d.sla_hours;
                    return (
                        <div key={m.id} className="ex-row" style={{ cursor: 'pointer' }} onClick={() => setOpen(m.id)}>
                            <Av name={m.full_name} /><div className="ex-row-m"><b>{m.full_name}{m.priority ? <span className="ct-flag">Ưu tiên</span> : null}</b><small className="ct-snip" style={{ display: 'block' }}>{m.message}</small>
                            <small style={{ color: 'var(--ex-mut)' }}>{m.phone || m.email || ''} · {ago(m.created_at)}{late ? ' · ' : ''}{late && <span className="ct-late">Quá hạn</span>}</small></div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}><Badge tone="indigo">{m.topic}</Badge><Badge tone={STATUS[m.status]?.tone || 'slate'}>{STATUS[m.status]?.label}</Badge></div>
                        </div>);
                })}</div>
            )}
            {open && <Detail id={open} onClose={() => setOpen(null)} onChanged={bump} />}
        </div>
    );
}

function Detail({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
    const notify = useNotify();
    const [d, setD] = useState<any>(null);
    const [tick, setTick] = useState(0);
    const [reply, setReply] = useState({ body: '', channel: 'Điện thoại', close: true });
    const [note, setNote] = useState('');
    const [back, setBack] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => { setD(null); homeroomContact.show(id).then(setD).catch((e) => { notify('err', 'Không tải được tin nhắn', errOf(e)); onClose(); }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id, tick]);
    const run = async (fn: () => Promise<any>, ok: string, after?: () => void) => {
        setBusy(true);
        try { const r = await fn(); notify('ok', r?.message || ok); setTick((t) => t + 1); onChanged(); after?.(); } catch (e) { notify('err', 'Không thực hiện được', errOf(e)); }
        setBusy(false);
    };

    if (!d) return <Drawer open onClose={onClose}><div className="ct-dh"><b>Đang tải…</b></div><Spinner /></Drawer>;
    const it = d.item;
    return (
        <Drawer open onClose={onClose}>
            <div className="ct-dh"><Av name={it.full_name} size={46} /><div style={{ flex: 1 }}><h3>{it.full_name}</h3><small>{it.topic} · gửi {when(it.created_at)} ({ago(it.created_at)})</small></div><Badge tone={STATUS[it.status]?.tone || 'slate'}>{STATUS[it.status]?.label}</Badge><button className="ex-ibtn" onClick={onClose} aria-label="Đóng">✕</button></div>
            <div className="ct-db">
                <div className="ex-card"><div className="ex-grid2"><div><small style={{ color: 'var(--ex-mut)' }}>Điện thoại</small><div>{it.phone ? <a href={`tel:${it.phone}`}><b>{it.phone}</b></a> : '—'}</div></div><div><small style={{ color: 'var(--ex-mut)' }}>Email</small><div>{it.email ? <a href={`mailto:${it.email}`}><b>{it.email}</b></a> : '—'}</div></div></div></div>
                <div className="ct-bubble">{it.message}</div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Ghi nhận trả lời phụ huynh</h3></div>
                    <div className="ex-form">
                        <Field label="Kênh đã liên hệ"><select className="ex-sel" value={reply.channel} onChange={(e) => setReply({ ...reply, channel: e.target.value })}>{CHANNELS.map((x) => <option key={x}>{x}</option>)}</select></Field>
                        <textarea className="ex-in" style={{ height: 120 }} maxLength={2000} placeholder="Nội dung đã trao đổi / trả lời…" value={reply.body} onChange={(e) => setReply({ ...reply, body: e.target.value })} />
                        <label className="ex-check"><input type="checkbox" checked={reply.close} onChange={(e) => setReply({ ...reply, close: e.target.checked })} />Đóng tin (đã trả lời xong)</label>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                            <button className="ex-btn pri" disabled={busy || reply.body.trim().length < 3} onClick={() => run(() => homeroomContact.reply(id, reply), 'Đã ghi nhận trả lời', () => setReply({ body: '', channel: reply.channel, close: true }))}>Ghi nhận trả lời</button>
                            <button className="ex-btn" disabled={busy} onClick={() => setBack('')}>Trả lại Giáo vụ</button>
                        </div>
                    </div>
                    <div className="ex-form" style={{ marginTop: 16 }}><Field label="Ghi chú nội bộ"><div className="ex-bar-row"><input className="ex-in" style={{ flex: 1 }} maxLength={2000} placeholder="Ví dụ: đã hẹn gặp phụ huynh thứ Hai…" value={note} onChange={(e) => setNote(e.target.value)} /><button className="ex-btn" disabled={busy || note.trim().length < 3} onClick={() => run(() => homeroomContact.note(id, note), 'Đã thêm ghi chú', () => setNote(''))}>Thêm ghi chú</button></div></Field></div>
                </div>
                <div className="ex-card"><div className="ex-card-h"><h3>Nhật ký xử lý</h3><small>{d.events.length} mục</small></div>
                    {d.events.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có thao tác nào.</p> : <div className="ct-tl">{d.events.map((e: any) => <div key={e.id} className={`ct-ev ${e.kind}`}><i>{(KIND_LABEL[e.kind] || e.kind).slice(0, 1)}</i><div><b>{KIND_LABEL[e.kind] || e.kind}{e.channel ? ` · ${e.channel}` : ''}</b><small>{e.actor_name} · {when(e.created_at)}</small><p>{e.body}</p></div></div>)}</div>}</div>
            </div>
            <CtModal open={back !== null} onClose={() => setBack(null)} title="Trả lại Giáo vụ" subtitle="Tin sẽ về hộp thư Giáo vụ ở trạng thái “Mới”." footer={<><button className="ex-btn" onClick={() => setBack(null)}>Hủy</button><button className="ex-btn pri" disabled={busy || (back || '').trim().length < 3} onClick={() => run(() => homeroomContact.giveBack(id, back || ''), 'Đã trả lại Giáo vụ', () => { setBack(null); onClose(); })}>Trả lại</button></>}>
                <div className="ex ex-form" style={{ minHeight: 0 }}><Field label="Lý do (bắt buộc)"><textarea className="ex-in" maxLength={500} value={back || ''} onChange={(e) => setBack(e.target.value)} /></Field></div>
            </CtModal>
        </Drawer>
    );
}