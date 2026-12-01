'use client';
import { ACTION, FLAG_LEVEL, NOTE_KIND, PRIORITY, fmtDate, fmtDateTime, logSummary } from './format';
import { cApi, errMsg } from './api';
import { Badge, Empty, Icon, useUI } from './ui';
import type { Profile } from './types';

const prTone = (p: string) => (p === 'urgent' ? 'bad' : p === 'high' ? 'warn' : 'mute');

export default function ClassNotes({ p, onChanged, onAdd }: { p: Profile; onChanged: () => void; onAdd: () => void }) {
    const { toast, confirm } = useUI();
    const today = new Date().toISOString().slice(0, 10);

    const toggle = async (id: number, status: 'open' | 'done') => {
        try { await cApi.noteStatus(id, status === 'open' ? 'done' : 'open'); toast('success', status === 'open' ? 'Đã đánh dấu hoàn thành' : 'Đã mở lại chỉ đạo'); onChanged(); }
        catch (e) { toast('error', 'Chưa cập nhật được', errMsg(e)); }
    };
    const del = async (id: number, title: string) => {
        const ok = await confirm({ title: 'Xóa chỉ đạo/ghi chú', message: title, okText: 'Xóa', danger: true });
        if (!ok.ok) return;
        try { await cApi.deleteNote(id); toast('success', 'Đã xóa'); onChanged(); } catch (e) { toast('error', 'Chưa xóa được', errMsg(e)); }
    };

    return (
        <div className="bc-grid bc-g32">
            <section>
                <div className="bc-bar2"><h3 style={{ margin: 0, flex: 1 }}>Chỉ đạo & ghi chú của Ban giám hiệu</h3><button className="bc-btn pri" onClick={onAdd}><Icon n="plus" /> Thêm</button></div>
                {p.notes.length === 0 ? <div className="bc-card"><Empty icon="clipboard" title="Chưa có chỉ đạo nào cho lớp này" hint="Giao chỉ đạo để nhắc giáo viên chủ nhiệm; thông báo sẽ gửi tới nhân sự." action={<button className="bc-btn pri" onClick={onAdd}>Giao chỉ đạo</button>} /></div> : (
                    <div className="bc-notes">
                        {p.notes.map((n) => (
                            <article key={n.id} className={`bc-note ${n.priority} ${n.status}${n.kind === 'praise' ? ' praise' : ''}`}>
                                <div className="top">
                                    <div><h4>{n.title}</h4><div className="bc-sub">{NOTE_KIND[n.kind]} · {n.created_by} · {fmtDateTime(n.created_at)}</div></div>
                                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                        <Badge kind={prTone(n.priority)}>{PRIORITY[n.priority]}</Badge>
                                        {n.status === 'done' ? <Badge kind="ok">Hoàn thành</Badge> : n.due_date && n.due_date < today ? <Badge kind="bad">Quá hạn {fmtDate(n.due_date)}</Badge> : n.due_date ? <Badge kind="sky">Hạn {fmtDate(n.due_date)}</Badge> : null}
                                    </div>
                                </div>
                                {n.content && <p>{n.content}</p>}
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <button className="bc-btn sm" onClick={() => toggle(n.id, n.status)}>{n.status === 'open' ? <><Icon n="check" /> Hoàn thành</> : 'Mở lại'}</button>
                                    <button className="bc-btn sm bad" onClick={() => del(n.id, n.title)}><Icon n="trash" /> Xóa</button>
                                    {n.status === 'done' && n.done_by && <span className="bc-sub" style={{ alignSelf: 'center' }}>bởi {n.done_by} · {fmtDateTime(n.done_at)}</span>}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>
            <section className="bc-stack">
                <div className="bc-card">
                    <h3>Chuyển lớp liên quan</h3>
                    {p.transfers.length === 0 ? <p className="bc-sub" style={{ margin: 0 }}>Chưa có học sinh chuyển vào/ra lớp này.</p> : <ul className="bc-hist">{p.transfers.map((t) => <li key={t.id}><div><b>{t.full_name}</b><span>{t.from_name || '—'} → {t.to_name || '—'} · {fmtDate(t.effective_date)} · {t.reason}</span></div></li>)}</ul>}
                </div>
                <div className="bc-card">
                    <h3>Nhật ký thao tác</h3>
                    {p.logs.length === 0 ? <p className="bc-sub" style={{ margin: 0 }}>Chưa có thao tác nào.</p> : <ul className="bc-hist">{p.logs.map((l) => <li key={l.id}><div><b>{ACTION[l.action] || l.action}</b> · {l.actor}<span>{fmtDateTime(l.created_at)}{logSummary(l.detail) ? ` · ${logSummary(l.detail)}` : ''}</span></div></li>)}</ul>}
                </div>
                {p.class.flag && <div className="bc-card"><h3>Cờ theo dõi</h3><p className="bc-sub" style={{ margin: 0 }}>{FLAG_LEVEL[p.class.flag.level]} · {p.class.flag.reason}</p></div>}
            </section>
        </div>
    );
}