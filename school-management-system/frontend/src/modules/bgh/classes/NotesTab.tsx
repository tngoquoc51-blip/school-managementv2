'use client';
import { useCallback, useEffect, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { NOTE_KIND, PRIORITY, fmtDate, fmtDateTime } from './format';
import { Badge, Empty, Icon, Pager, Seg, Skeleton, useUI } from './ui';
import type { Note, Paged } from './types';

const prTone = (p: string) => (p === 'urgent' ? 'bad' : p === 'high' ? 'warn' : 'mute');

export default function NotesTab() {
    const { scope, tick, refresh, openClass } = useBc();
    const { toast, confirm } = useUI();
    const [status, setStatus] = useState('open');
    const [kind, setKind] = useState('');
    const [overdue, setOverdue] = useState(false);
    const [page, setPage] = useState(1);
    const [res, setRes] = useState<Paged<Note> | null>(null);
    const today = new Date().toISOString().slice(0, 10);

    const load = useCallback(async () => {
        try { setRes(await cApi.notes({ year_id: scope.year_id, status, kind, overdue, page, per_page: 20 })); } catch (e) { toast('error', 'Không tải được chỉ đạo', errMsg(e)); }
    }, [scope.year_id, status, kind, overdue, page, toast]);
    useEffect(() => { load(); }, [load, tick]);

    const toggle = async (n: Note) => { try { await cApi.noteStatus(n.id, n.status === 'open' ? 'done' : 'open'); toast('success', n.status === 'open' ? 'Đã hoàn thành' : 'Đã mở lại'); refresh(); } catch (e) { toast('error', 'Chưa cập nhật được', errMsg(e)); } };
    const del = async (n: Note) => { const ok = await confirm({ title: 'Xóa chỉ đạo/ghi chú', message: n.title, okText: 'Xóa', danger: true }); if (!ok.ok) return; try { await cApi.deleteNote(n.id); toast('success', 'Đã xóa'); refresh(); } catch (e) { toast('error', 'Chưa xóa được', errMsg(e)); } };

    return (
        <div>
            <div className="bc-bar2">
                <Seg value={status} label="Trạng thái" onChange={(v) => { setStatus(v); setPage(1); }} options={[{ v: 'open', label: 'Đang mở' }, { v: 'done', label: 'Đã hoàn thành' }, { v: '', label: 'Tất cả' }]} />
                <Seg value={kind} label="Loại" onChange={(v) => { setKind(v); setPage(1); }} options={[{ v: '', label: 'Mọi loại' }, ...Object.entries(NOTE_KIND).map(([v, label]) => ({ v, label }))]} />
                <button className={`bc-chipbtn${overdue ? ' on' : ''}`} onClick={() => { setOverdue((v) => !v); setPage(1); }}>Quá hạn</button>
                <span className="bc-sub" style={{ flex: 1 }}>Giao chỉ đạo mới trong hồ sơ từng lớp (nút “Giao chỉ đạo”).</span>
            </div>
            {!res ? <div className="bc-card"><Skeleton rows={6} /></div> : res.data.length === 0 ? <div className="bc-card"><Empty icon="clipboard" title="Không có chỉ đạo nào" hint="Thử đổi bộ lọc." /></div> : (
                <>
                    <div className="bc-notes">
                        {res.data.map((n) => (
                            <article key={n.id} className={`bc-note ${n.priority} ${n.status}${n.kind === 'praise' ? ' praise' : ''}`}>
                                <div className="top">
                                    <div><h4>{n.title}</h4><div className="bc-sub"><button className="bc-btn link" style={{ padding: 0 }} onClick={() => openClass(n.class_id, 'notes')}>Lớp {n.class_name}</button> · {NOTE_KIND[n.kind]} · {n.created_by} · {fmtDateTime(n.created_at)}</div></div>
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                        <Badge kind={prTone(n.priority)}>{PRIORITY[n.priority]}</Badge>
                                        {n.status === 'done' ? <Badge kind="ok">Hoàn thành</Badge> : n.due_date && n.due_date < today ? <Badge kind="bad">Quá hạn {fmtDate(n.due_date)}</Badge> : n.due_date ? <Badge kind="sky">Hạn {fmtDate(n.due_date)}</Badge> : null}
                                    </div>
                                </div>
                                {n.content && <p>{n.content}</p>}
                                <div style={{ display: 'flex', gap: 8 }}><button className="bc-btn sm" onClick={() => toggle(n)}>{n.status === 'open' ? <><Icon n="check" /> Hoàn thành</> : 'Mở lại'}</button><button className="bc-btn sm bad" onClick={() => del(n)}><Icon n="trash" /> Xóa</button></div>
                            </article>
                        ))}
                    </div>
                    <div className="bc-card flush" style={{ marginTop: 12 }}><Pager page={res.page} last={res.last_page} total={res.total} onPage={setPage} unit="chỉ đạo" /></div>
                </>
            )}
        </div>
    );
}