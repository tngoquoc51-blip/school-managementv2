'use client';

import { useEffect, useState } from 'react';
import { academicContact } from '@/services/academicContact';
import { Badge, Field, Spinner } from '@/modules/admin/exams/ui';
import { Av, CtModal, Drawer, useNotify } from './ui';
import { CHANNELS, KIND_LABEL, STATUS, TOPICS, ago, errMsg, when } from './lib';
import type { CtCtx } from './lib';

/** Chi tiết một tin nhắn: xử lý nhanh, chuyển GVCN, gắn học sinh, trả lời, ghi chú, nhật ký, lịch sử cùng người gửi. */
export default function DetailDrawer({ id, ctx, onClose, onNav, onChanged }: { id: number; ctx: CtCtx; onClose: () => void; onNav: (id: number) => void; onChanged: () => void }) {
    const notify = useNotify();
    const [d, setD] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [tick, setTick] = useState(0);
    const [reply, setReply] = useState({ body: '', channel: 'Điện thoại', close: true });
    const [note, setNote] = useState('');
    const [fw, setFw] = useState({ class_id: '', note: '' });
    const [sq, setSq] = useState('');
    const [found, setFound] = useState<any[]>([]);
    const [del, setDel] = useState(false);

    useEffect(() => {
        setD(null); setReply({ body: '', channel: 'Điện thoại', close: true }); setNote(''); setFw({ class_id: '', note: '' }); setSq(''); setFound([]);
        academicContact.show(id).then((r) => setD(r.data)).catch((e) => { notify('err', 'Không tải được tin nhắn', errMsg(e)); onClose(); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, tick]);
    useEffect(() => {
        if (sq.trim().length < 2) { setFound([]); return; }
        const t = setTimeout(() => academicContact.students(sq).then((r) => setFound(r.data)).catch(() => setFound([])), 250);
        return () => clearTimeout(t);
    }, [sq]);

    const run = async (fn: () => Promise<any>, ok: string, after?: () => void) => {
        setBusy(true);
        try { const r = await fn(); notify('ok', r?.message || ok); setTick((t) => t + 1); onChanged(); after?.(); }
        catch (e: any) { notify('err', 'Không thực hiện được', e?.errors ? Object.values(e.errors as Record<string, string>)[0] : errMsg(e)); }
        setBusy(false);
    };
    const upd = (body: Record<string, any>, ok = 'Đã cập nhật') => run(() => academicContact.update(id, body), ok);

    if (!d) return <Drawer open onClose={onClose}><div className="ct-dh"><b>Đang tải…</b><div style={{ flex: 1 }} /><button className="ex-ibtn" onClick={onClose}>✕</button></div><Spinner /></Drawer>;
    const it = d.item;
    const tpl = (d.templates || []) as any[];

    return (
        <Drawer open onClose={onClose}>
            <div className="ct-dh">
                <Av name={it.full_name} size={46} />
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h3>{it.full_name}{it.priority ? <span className="ct-flag">Ưu tiên</span> : null}</h3>
                    <small>{it.topic} · gửi {when(it.created_at)} ({ago(it.created_at)})</small>
                </div>
                <button className={`ct-star ${it.is_starred ? 'on' : ''}`} title="Đánh dấu sao" onClick={() => upd({ is_starred: !it.is_starred }, it.is_starred ? 'Đã bỏ sao' : 'Đã gắn sao')}>★</button>
                <button className="ex-ibtn" disabled={!d.prev_id} title="Tin trước" onClick={() => d.prev_id && onNav(d.prev_id)}>‹</button>
                <button className="ex-ibtn" disabled={!d.next_id} title="Tin sau" onClick={() => d.next_id && onNav(d.next_id)}>›</button>
                <button className="ex-ibtn" onClick={onClose} aria-label="Đóng">✕</button>
            </div>
            <div className="ct-db">
                <div className="ex-card">
                    <div className="ex-grid2">
                        <div><small style={{ color: 'var(--ex-mut)' }}>Điện thoại</small><div>{it.phone ? <a href={`tel:${it.phone}`}><b>{it.phone}</b></a> : '—'}</div></div>
                        <div><small style={{ color: 'var(--ex-mut)' }}>Email</small><div>{it.email ? <a href={`mailto:${it.email}`}><b>{it.email}</b></a> : '—'}</div></div>
                        <div><small style={{ color: 'var(--ex-mut)' }}>Trạng thái</small><div><Badge tone={STATUS[it.status]?.tone || 'slate'}>{STATUS[it.status]?.label}</Badge>{it.overdue && <span className="ct-late" style={{ marginLeft: 8 }}>Quá hạn {d.sla_hours} giờ</span>}</div></div>
                        <div><small style={{ color: 'var(--ex-mut)' }}>Người phụ trách</small><div><b>{it.assigned_name || 'Chưa giao'}</b></div></div>
                    </div>
                </div>
                <div className="ct-bubble">{it.message}</div>

                <div className="ex-card">
                    <div className="ex-card-h"><h3>Xử lý nhanh</h3></div>
                    <div className="ex-form">
                        <div className="ct-seg">{Object.entries(STATUS).map(([k, v]) => <button key={k} className={it.status === k ? 'on' : ''} disabled={busy} onClick={() => it.status !== k && upd({ status: k }, `Đã chuyển sang “${v.label}”`)}>{v.label}</button>)}</div>
                        <div className="ex-grid3">
                            <Field label="Người phụ trách"><select className="ex-sel" value={it.assigned_to || ''} disabled={busy} onChange={(e) => upd({ assigned_to: e.target.value }, 'Đã phân công')}>
                                <option value="">— Chưa giao —</option><option value="me">Giao cho tôi</option>
                                {ctx.staff.map((s: any) => <option key={s.username} value={s.username}>{s.full_name}{s.role === 'homeroom_teacher' ? ' (GVCN)' : ''}</option>)}</select></Field>
                            <Field label="Chủ đề"><select className="ex-sel" value={it.topic} disabled={busy} onChange={(e) => upd({ topic: e.target.value }, 'Đã đổi chủ đề')}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></Field>
                            <Field label="Ưu tiên"><button className={`ex-btn ${it.priority ? 'dng' : ''}`} style={{ width: '100%' }} disabled={busy} onClick={() => upd({ priority: !it.priority }, it.priority ? 'Đã bỏ ưu tiên' : 'Đã đánh dấu ưu tiên')}>{it.priority ? 'Bỏ ưu tiên cao' : 'Đánh dấu ưu tiên cao'}</button></Field>
                        </div>
                    </div>
                </div>

                <div className="ex-card">
                    <div className="ex-card-h"><h3>Liên kết hệ thống trường</h3><small>GVCN · học sinh</small></div>
                    <div className="ex-form">
                        <Field label="Chuyển cho giáo viên chủ nhiệm" hint="Giao việc cho tài khoản GVCN của lớp (cn0001–cn0018) và ghi vào nhật ký.">
                            <div className="ex-bar-row"><select className="ex-sel" style={{ flex: 1 }} value={fw.class_id} onChange={(e) => setFw({ ...fw, class_id: e.target.value })}><option value="">— Chọn lớp —</option>{ctx.directory.map((c: any) => <option key={c.id} value={c.id} disabled={!c.account}>Lớp {c.name} – {c.teacher || 'chưa có GVCN'}{c.account ? ` (${c.account})` : ''}</option>)}</select>
                                <input className="ex-in" style={{ flex: 1 }} placeholder="Lời nhắn cho GVCN (tùy chọn)" value={fw.note} onChange={(e) => setFw({ ...fw, note: e.target.value })} />
                                <button className="ex-btn pri" disabled={busy || !fw.class_id} onClick={() => run(() => academicContact.forward(id, { class_id: Number(fw.class_id), note: fw.note }), 'Đã chuyển cho GVCN', () => setFw({ class_id: '', note: '' }))}>Chuyển</button></div>
                        </Field>
                        <Field label="Gắn với học sinh" hint="Tra cứu theo tên hoặc mã học sinh trong năm học hiện tại.">
                            <input className="ex-in" placeholder="Nhập tên hoặc mã học sinh…" value={sq} onChange={(e) => setSq(e.target.value)} />
                            {found.length > 0 && <div className="ex-list" style={{ marginTop: 8 }}>{found.map((s: any) => (
                                <div key={s.id} className="ex-row" style={{ cursor: 'pointer' }} onClick={() => run(() => academicContact.linkStudent(id, s.id), 'Đã gắn học sinh', () => { setSq(''); setFound([]); })}>
                                    <div className="ex-row-m"><b>{s.full_name}</b><small>{s.code} · Lớp {s.class_name} · GVCN {s.homeroom || '—'}</small></div><Badge tone="indigo">Gắn</Badge></div>))}</div>}
                        </Field>
                    </div>
                </div>

                <div className="ex-card">
                    <div className="ex-card-h"><h3>Ghi nhận trả lời</h3><small>Ghi lại nội dung đã trả lời người gửi</small></div>
                    <div className="ex-form">
                        <div className="ex-grid2">
                            <Field label="Mẫu trả lời"><select className="ex-sel" value="" onChange={(e) => { const t = tpl.find((x) => String(x.id) === e.target.value); if (t) setReply((r) => ({ ...r, body: t.body.replace(/\{ten\}/gi, it.full_name) + (d.signature ? `\n\n${d.signature}` : '') })); }}><option value="">— Chèn mẫu có sẵn —</option>{tpl.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>
                            <Field label="Kênh đã dùng"><select className="ex-sel" value={reply.channel} onChange={(e) => setReply({ ...reply, channel: e.target.value })}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></Field>
                        </div>
                        <textarea className="ex-in" style={{ height: 130 }} maxLength={2000} placeholder="Nội dung đã trả lời…" value={reply.body} onChange={(e) => setReply({ ...reply, body: e.target.value })} />
                        <label className="ex-check"><input type="checkbox" checked={reply.close} onChange={(e) => setReply({ ...reply, close: e.target.checked })} />Đóng tin (chuyển sang “Đã trả lời”)</label>
                        <div><button className="ex-btn pri" disabled={busy || reply.body.trim().length < 3} onClick={() => run(() => academicContact.addEvent(id, { kind: 'reply', body: reply.body, channel: reply.channel, close: reply.close }), 'Đã ghi nhận trả lời')}>Ghi nhận trả lời</button></div>
                    </div>
                    <div className="ex-form" style={{ marginTop: 18 }}>
                        <Field label="Ghi chú nội bộ (người gửi không thấy)"><div className="ex-bar-row"><input className="ex-in" style={{ flex: 1 }} maxLength={2000} placeholder="Ví dụ: đã gọi lại, hẹn gặp thứ Hai…" value={note} onChange={(e) => setNote(e.target.value)} />
                            <button className="ex-btn" disabled={busy || note.trim().length < 3} onClick={() => run(() => academicContact.addEvent(id, { kind: 'note', body: note }), 'Đã thêm ghi chú', () => setNote(''))}>Thêm ghi chú</button></div></Field>
                    </div>
                </div>

                <div className="ex-card">
                    <div className="ex-card-h"><h3>Nhật ký xử lý</h3><small>{d.events.length} mục</small></div>
                    {d.events.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có thao tác nào.</p> : <div className="ct-tl">{d.events.map((e: any) => (
                        <div key={e.id} className={`ct-ev ${e.kind}`}><i>{(KIND_LABEL[e.kind] || e.kind).slice(0, 1)}</i><div><b>{KIND_LABEL[e.kind] || e.kind}{e.channel ? ` · ${e.channel}` : ''}</b><small>{e.actor_name} · {when(e.created_at)}</small><p>{e.body}</p></div></div>))}</div>}
                </div>

                {(d.same_sender.length > 0 || d.admissions.length > 0) && (
                    <div className="ex-card">
                        <div className="ex-card-h"><h3>Cùng người gửi</h3></div>
                        <div className="ex-list">
                            {d.same_sender.map((s: any) => <div key={s.id} className="ex-row" style={{ cursor: 'pointer' }} onClick={() => onNav(s.id)}><div className="ex-row-m"><b>{s.topic}</b><small className="ct-snip" style={{ display: 'block' }}>{s.message}</small></div><Badge tone={STATUS[s.status]?.tone || 'slate'}>{STATUS[s.status]?.label}</Badge></div>)}
                            {d.admissions.map((a: any) => <div key={`a${a.id}`} className="ex-row"><div className="ex-row-m"><b>Hồ sơ tuyển sinh {a.code}</b><small>{a.full_name} · {when(a.created_at)}</small></div><Badge tone="violet">{a.status}</Badge></div>)}
                        </div>
                    </div>
                )}
                <div><button className="ex-btn dng" onClick={() => setDel(true)}>Xóa tin nhắn này</button></div>
            </div>
            <CtModal open={del} onClose={() => setDel(false)} title="Xóa tin nhắn?" subtitle={it.full_name}
                     footer={<><button className="ex-btn" onClick={() => setDel(false)}>Không</button><button className="ex-btn dng" disabled={busy} onClick={() => run(() => academicContact.destroy(id), 'Đã xóa tin nhắn', () => { setDel(false); onClose(); })}>Xóa vĩnh viễn</button></>}>
                <p>Tin nhắn và toàn bộ nhật ký xử lý sẽ bị xóa, không khôi phục được.</p>
            </CtModal>
        </Drawer>
    );
}