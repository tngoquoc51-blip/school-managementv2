'use client';
// Tab "Ghi chú": ghi chú / nhắc việc cá nhân – tìm, lọc, ghim, hoàn thành, sửa, xóa.
import React, { useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Ico, Loading, NOTE_COLORS, NoteRow, Pill, Seg, fmtS, qs, sl, useDebounced, useLoad, useSl } from './lib';

export function TabNotes() {
    const { tick, openNote, toast, bump } = useSl(); const [q, setQ] = useState(''); const dq = useDebounced(q); const [st, setSt] = useState<'open' | 'done' | 'all'>('open');
    const L = useLoad<{ data: NoteRow[]; open: number }>(() => sl(`notes${qs({ q: dq, state: st === 'all' ? '' : st })}`), [dq, st, tick]); const d = L.data;
    const act = async (p: string, m: string, ok: string) => { try { await sl(p, { method: m }); toast(ok); bump(); } catch (e: any) { toast(e.message, 'err'); } };
    return (
        <div className="sl-stack-y">
            <Card><div className="sl-filters"><label className="sl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong ghi chú…" /></label>
                <Seg value={st} onChange={setSt} options={[{ v: 'open', t: 'Đang làm' }, { v: 'done', t: 'Đã xong' }, { v: 'all', t: 'Tất cả' }]} /><Btn kind="primary" icon="plus" onClick={() => openNote(null)}>Thêm ghi chú</Btn></div></Card>
            {L.err && !d ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !d ? <Loading rows={4} /> : d.data.length === 0 ? <Card><Empty icon="edit" title="Chưa có ghi chú" hint="Ghi lại việc cần nhớ: đồ cần mang, câu hỏi cho thầy cô, lịch ôn tập…" action={<Btn kind="primary" icon="plus" onClick={() => openNote(null)}>Thêm ghi chú</Btn>} /></Card> : (
                <div className="sl-ngrid">{d.data.map((n) => (
                    <article key={n.id} className={`sl-ncard ${n.done ? 'done' : ''}`} style={{ ['--c' as any]: NOTE_COLORS[n.color] || '#1e88d9' }}>
                        <header><b>{n.pinned ? '📌 ' : ''}{n.title}</b>{n.done ? <Pill c="ok">Đã xong</Pill> : null}</header>
                        {n.content && <p>{n.content}</p>}
                        <footer><small>{n.note_date ? `Ngày ${fmtS(n.note_date)}` : 'Không gắn ngày'}{n.period ? ` · Tiết ${n.period}` : ''}{n.subject ? ` · ${n.subject}` : ''}{n.remind_at ? ` · Nhắc ${n.remind_at.slice(11, 16)} ${fmtS(n.remind_at)}` : ''}</small>
                            <div className="a"><Btn kind="soft" icon="check" onClick={() => act(`notes/${n.id}/toggle`, 'POST', n.done ? 'Đã mở lại ghi chú.' : 'Đã hoàn thành.')} title={n.done ? 'Mở lại' : 'Hoàn thành'} /><Btn kind="soft" icon="edit" onClick={() => openNote(n)} title="Sửa" /><Btn kind="danger" icon="trash" onClick={() => confirm('Xóa ghi chú này?') && act(`notes/${n.id}`, 'DELETE', 'Đã xóa ghi chú.')} title="Xóa" /></div></footer>
                    </article>))}</div>)}
        </div>
    );
}