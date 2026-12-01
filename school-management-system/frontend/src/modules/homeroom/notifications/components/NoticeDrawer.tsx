'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import s from '../notices.module.css';
import { errText, nApi } from '../api';
import { ago, CATS, downloadRecipients, draftFromNotice, dtvn, dvn, pct, PRIOS, STATUS } from '../format';
import { useNotify } from '../../students/notify';
import { Avatar, Badge, Icon, Spinner } from '../../students/ui';
import type { Draft, NoticeDetail, Recipient } from '../types';
import { AckDialog } from './dialogs';

interface Props {
    id: number;
    onClose: () => void;
    onChanged: () => void;
    onEdit: (d: Draft) => void;
    onOpenOther: (id: number) => void;
}

type View = 'content' | 'recipients';
type Filter = 'all' | 'unread' | 'unacked' | 'acked';

export default function NoticeDrawer({ id, onClose, onChanged, onEdit, onOpenOther }: Props) {
    const nt = useNotify();
    const [d, setD] = useState<NoticeDetail | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [view, setView] = useState<View>('content');
    const [wide, setWide] = useState(false);
    const [filter, setFilter] = useState<Filter>('all');
    const [q, setQ] = useState('');
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [busy, setBusy] = useState(false);
    const [ack, setAck] = useState<Recipient | null>(null);
    const seq = useRef(0);

    const load = useCallback(async (silent = false) => {
        const my = ++seq.current;
        if (!silent) setLoading(true);
        setError('');
        try {
            const r = await nApi.show(id);
            if (my === seq.current) setD(r);
        } catch (e) {
            if (my === seq.current) setError(errText(e));
        } finally {
            if (my === seq.current) setLoading(false);
        }
    }, [id]);

    useEffect(() => { setSel(new Set()); load(); }, [load]);

    const changed = useCallback(() => { load(true); onChanged(); }, [load, onChanged]);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', k);
        return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', k); };
    }, [onClose]);

    const n = d?.notice;
    const recips = d?.recipients ?? [];
    const sent = n?.status === 'sent';

    const shown = useMemo(() => {
        const kw = q.trim().toLowerCase();
        return recips.filter((r) => {
            if (filter === 'unread' && r.read_at) return false;
            if (filter === 'unacked' && r.ack_at) return false;
            if (filter === 'acked' && !r.ack_at) return false;
            return !kw || r.full_name.toLowerCase().includes(kw) || r.code.toLowerCase().includes(kw);
        });
    }, [recips, filter, q]);

    const run = async (fn: () => Promise<{ message: string }>, after?: () => void) => {
        setBusy(true);
        try {
            const r = await fn();
            nt.success(r.message);
            changed();
            after?.();
        } catch (e) { nt.error(errText(e)); } finally { setBusy(false); }
    };

    const sendNow = async () => {
        if (!n) return;
        const ok = await nt.confirm({ title: 'Gửi thông báo ngay?', text: `Thông báo sẽ được gửi tới ${n.stats.total} học sinh và không thể thu hồi.`, confirmLabel: 'Gửi ngay' });
        if (ok) run(() => nApi.send(id));
    };
    const cancel = async () => {
        const ok = await nt.confirm({ title: 'Hủy hẹn giờ gửi?', text: 'Thông báo sẽ quay về bản nháp, bạn vẫn sửa và gửi lại được.', confirmLabel: 'Hủy hẹn giờ' });
        if (ok) run(() => nApi.cancel(id));
    };
    const remove = async () => {
        const ok = await nt.confirm({ title: 'Xóa thông báo?', text: 'Thông báo sẽ bị xóa vĩnh viễn và không thể khôi phục.', confirmLabel: 'Xóa thông báo', danger: true });
        if (ok) run(() => nApi.remove(id), onClose);
    };
    const duplicate = async () => {
        setBusy(true);
        try {
            const r = await nApi.duplicate(id);
            nt.success(r.message);
            onChanged();
            onOpenOther(r.id);
        } catch (e) { nt.error(errText(e)); } finally { setBusy(false); }
    };
    const edit = () => {
        if (!n) return;
        onEdit(draftFromNotice(n, recips.map((r) => r.student_id)));
    };

    const remind = async (target: 'unread' | 'unacked' | 'selected') => {
        const ids = target === 'selected' ? [...sel] : [];
        const label = target === 'unread' ? 'học sinh chưa đọc' : target === 'unacked' ? 'học sinh chưa xác nhận' : `${ids.length} học sinh đã chọn`;
        const ok = await nt.confirm({ title: 'Gửi nhắc lại?', text: `Nhắc ${label}. Mỗi em chỉ được nhắc 1 lần mỗi giờ.`, confirmLabel: 'Gửi nhắc' });
        if (ok) run(() => nApi.remind(id, target, ids), () => setSel(new Set()));
    };

    const mark = (r: Recipient, action: 'read' | 'unack') => run(() => nApi.mark(id, r.student_id, action));
    const submitAck = async (note: string) => {
        if (!ack) return;
        setBusy(true);
        try {
            const r = await nApi.mark(id, ack.student_id, 'ack', note);
            nt.success(r.message);
            setAck(null);
            changed();
        } catch (e) { nt.error(errText(e)); } finally { setBusy(false); }
    };

    const toggle = (sid: number) => setSel((p) => { const x = new Set(p); if (x.has(sid)) x.delete(sid); else x.add(sid); return x; });
    const allOn = shown.length > 0 && shown.every((r) => sel.has(r.student_id));
    const toggleAll = (on: boolean) => setSel((p) => { const x = new Set(p); shown.forEach((r) => (on ? x.add(r.student_id) : x.delete(r.student_id))); return x; });

    const counts = {
        all: recips.length,
        unread: recips.filter((r) => !r.read_at).length,
        unacked: recips.filter((r) => !r.ack_at).length,
        acked: recips.filter((r) => r.ack_at).length,
    };

    return (
        <>
            <div className={s.overlay} onClick={onClose} />
            <aside className={`${s.drawer} ${wide ? s.drawerWide : ''}`} role="dialog" aria-modal="true" aria-label="Chi tiết thông báo">
                <header className={s.dHero}>
                    <div className={s.dTop}>
                        <div className={s.dNav}>{n && <Badge tone={STATUS[n.status].tone}>{STATUS[n.status].label}</Badge>}{n?.archived && <Badge tone="mut" icon="archive">Đã lưu trữ</Badge>}</div>
                        <div className={s.dNav}>
                            <button type="button" className={s.dBtn} onClick={() => setWide((w) => !w)} title={wide ? 'Thu nhỏ' : 'Phóng to toàn màn hình'}><Icon name={wide ? 'shrink' : 'expand'} size={17} /></button>
                            <button type="button" className={s.dBtn} onClick={onClose} aria-label="Đóng" title="Đóng (Esc)"><Icon name="close" size={18} /></button>
                        </div>
                    </div>

                    {n ? (
                        <div className={s.dId}>
                            <span className={s.dIcon}><Icon name={CATS[n.category].icon} size={28} /></span>
                            <div className={s.dIdText}>
                                <h2>{n.title}</h2>
                                <p>
                                    {sent ? `Đã gửi ${dtvn(n.sent_at)}` : n.status === 'scheduled' ? `Hẹn gửi lúc ${dtvn(n.scheduled_at)}` : `Soạn ${ago(n.updated_at || n.created_at)}`}
                                    {' · '}{n.stats.total} học sinh nhận
                                </p>
                                <div className={s.dChips}>
                                    <Badge tone={CATS[n.category].tone}>{CATS[n.category].label}</Badge>
                                    <Badge tone={PRIOS[n.priority].tone} icon="alert">{PRIOS[n.priority].label}</Badge>
                                    {n.require_ack && <Badge tone="violet" icon="check">Cần xác nhận{n.deadline ? ` trước ${dvn(n.deadline)}` : ''}</Badge>}
                                </div>
                            </div>
                            <div className={s.dActs}>
                                {(n.status === 'draft' || n.status === 'scheduled' || n.status === 'cancelled') && <button type="button" className={s.dAct} disabled={busy} onClick={edit}><Icon name="edit" size={16} />Sửa</button>}
                                {(n.status === 'draft' || n.status === 'scheduled' || n.status === 'cancelled') && <button type="button" className={`${s.dAct} ${s.dActMain}`} disabled={busy} onClick={sendNow}><Icon name="send" size={16} />Gửi ngay</button>}
                                {n.status === 'scheduled' && <button type="button" className={s.dAct} disabled={busy} onClick={cancel}><Icon name="close" size={16} />Hủy hẹn giờ</button>}
                                <button type="button" className={s.dAct} disabled={busy} onClick={duplicate}><Icon name="copy" size={16} />Nhân bản</button>
                                <button type="button" className={s.dAct} disabled={busy} onClick={() => run(() => nApi.update(id, { pinned: !n.pinned }))}><Icon name="pin" size={16} />{n.pinned ? 'Bỏ ghim' : 'Ghim'}</button>
                                <button type="button" className={s.dAct} disabled={busy} onClick={() => run(() => nApi.update(id, { archived: !n.archived }))}><Icon name="archive" size={16} />{n.archived ? 'Bỏ lưu trữ' : 'Lưu trữ'}</button>
                                {n.status !== 'sent' && <button type="button" className={s.dAct} disabled={busy} onClick={remove}><Icon name="trash" size={16} />Xóa</button>}
                            </div>
                        </div>
                    ) : (
                        <div className={s.dId}><div className={s.dSkel} /></div>
                    )}

                    <nav className={s.dTabs} role="tablist">
                        <button type="button" role="tab" aria-selected={view === 'content'} className={`${s.dTab} ${view === 'content' ? s.dTabOn : ''}`} onClick={() => setView('content')}><Icon name="note" size={15} />Nội dung</button>
                        <button type="button" role="tab" aria-selected={view === 'recipients'} className={`${s.dTab} ${view === 'recipients' ? s.dTabOn : ''}`} onClick={() => setView('recipients')}>
                            <Icon name="users" size={15} />Người nhận{n ? <em>{n.stats.total}</em> : null}
                        </button>
                    </nav>
                </header>

                <div className={s.dBody}>
                    {error && !d ? (
                        <div className={s.errBox}>
                            <Icon name="alert" size={26} />
                            <b>Không tải được thông báo</b>
                            <p>{error}</p>
                            <button type="button" className={s.btnPrimary} onClick={() => load()}>Thử lại</button>
                        </div>
                    ) : !d || !n ? <Spinner label="Đang tải thông báo…" /> : (
                        <div className={loading ? s.dimmed : ''}>
                            {view === 'content' && (
                                <div className={s.tabGrid}>
                                    <section className={s.block}>
                                        <h4><Icon name="megaphone" size={16} />Nội dung thông báo</h4>
                                        <div className={`${s.paper} ${s['p_' + n.priority]}`}>
                                            <h3>{n.title}</h3>
                                            <div className={s.paperBody}>{n.body}</div>
                                        </div>
                                    </section>
                                    <aside className={s.colSide}>
                                        {sent && (
                                            <section className={s.block}>
                                                <h4><Icon name="trend" size={16} />Hiệu quả thông báo</h4>
                                                <div className={s.meter}>
                                                    <span>Đã đọc<b>{n.stats.read}/{n.stats.total} ({pct(n.stats.read, n.stats.total)}%)</b></span>
                                                    <i className={s.track}><u className={s.fillSky} style={{ width: `${pct(n.stats.read, n.stats.total)}%` }} /></i>
                                                </div>
                                                {n.require_ack && (
                                                    <div className={s.meter}>
                                                        <span>Đã xác nhận<b>{n.stats.acked}/{n.stats.total} ({pct(n.stats.acked, n.stats.total)}%)</b></span>
                                                        <i className={s.track}><u className={s.fillViolet} style={{ width: `${pct(n.stats.acked, n.stats.total)}%` }} /></i>
                                                    </div>
                                                )}
                                                {(n.stats.unread > 0 || n.stats.pending_ack > 0) && (
                                                    <div className={s.rowBtns}>
                                                        {n.stats.unread > 0 && <button type="button" className={s.btnGhost} disabled={busy} onClick={() => remind('unread')}><Icon name="bell" size={15} />Nhắc {n.stats.unread} em chưa đọc</button>}
                                                        {n.require_ack && n.stats.pending_ack > 0 && <button type="button" className={s.btnPrimary} disabled={busy} onClick={() => remind('unacked')}><Icon name="bell" size={15} />Nhắc {n.stats.pending_ack} em chưa xác nhận</button>}
                                                    </div>
                                                )}
                                            </section>
                                        )}
                                        <section className={s.block}>
                                            <h4><Icon name="info" size={16} />Thông tin</h4>
                                            <dl className={s.info}>
                                                <div><dt>Trạng thái</dt><dd>{STATUS[n.status].label}</dd></div>
                                                <div><dt>Người nhận</dt><dd>{n.stats.total} học sinh</dd></div>
                                                <div><dt>Tạo lúc</dt><dd>{dtvn(n.created_at)}</dd></div>
                                                {n.sent_at && <div><dt>Gửi lúc</dt><dd>{dtvn(n.sent_at)}</dd></div>}
                                                {n.scheduled_at && <div><dt>Hẹn gửi</dt><dd>{dtvn(n.scheduled_at)}</dd></div>}
                                                {n.deadline && <div><dt>Hạn xác nhận</dt><dd>{dvn(n.deadline)}</dd></div>}
                                            </dl>
                                        </section>
                                    </aside>
                                </div>
                            )}

                            {view === 'recipients' && (
                                <section className={s.block}>
                                    <div className={s.blockHead}>
                                        <h4><Icon name="users" size={16} />Danh sách người nhận <span className={s.count}>{recips.length}</span></h4>
                                        <button type="button" className={s.btnGhost} disabled={!recips.length} onClick={() => downloadRecipients(`nguoi-nhan-thong-bao-${id}.csv`, shown)}><Icon name="download" size={15} />Xuất CSV</button>
                                    </div>

                                    <div className={s.toolRow}>
                                        <label className={s.search}>
                                            <Icon name="search" size={16} />
                                            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên hoặc mã học sinh…" aria-label="Tìm người nhận" />
                                        </label>
                                        <div className={s.chipRow}>
                                            {([['all', 'Tất cả'], ['unread', 'Chưa đọc'], ...(n.require_ack ? [['unacked', 'Chưa xác nhận'], ['acked', 'Đã xác nhận']] : [])] as [Filter, string][]).map(([k, l]) => (
                                                <button key={k} type="button" className={`${s.chip} ${filter === k ? s.chipOn : ''}`} onClick={() => setFilter(k)}>{l}<em>{counts[k]}</em></button>
                                            ))}
                                        </div>
                                    </div>

                                    {sel.size > 0 && sent && (
                                        <div className={s.bulk} role="status">
                                            <b>Đã chọn {sel.size} học sinh</b>
                                            <span>
                                                <button type="button" onClick={() => remind('selected')} disabled={busy}>Nhắc những em đã chọn</button>
                                                <button type="button" onClick={() => setSel(new Set())}>Bỏ chọn</button>
                                            </span>
                                        </div>
                                    )}

                                    {!sent && <p className={s.hint}><Icon name="info" size={15} />Thông báo chưa gửi nên chưa có trạng thái đọc và xác nhận. Danh sách dưới đây là những em sẽ nhận.</p>}

                                    <div className={s.tableWrap}>
                                        <table className={s.table}>
                                            <thead>
                                            <tr>
                                                {sent && <th className={s.cCheck}><input type="checkbox" checked={allOn} onChange={(e) => toggleAll(e.target.checked)} aria-label="Chọn tất cả" /></th>}
                                                <th>Học sinh</th>
                                                {sent && <th>Đã đọc</th>}
                                                {sent && n.require_ack && <th>Xác nhận</th>}
                                                {sent && <th className={s.cAct}>Thao tác</th>}
                                            </tr>
                                            </thead>
                                            <tbody>
                                            {shown.map((r) => (
                                                <tr key={r.student_id}>
                                                    {sent && <td className={s.cCheck}><input type="checkbox" checked={sel.has(r.student_id)} onChange={() => toggle(r.student_id)} aria-label={`Chọn ${r.full_name}`} /></td>}
                                                    <td>
                                                        <div className={s.who}>
                                                            <Avatar name={r.full_name} gender={null} size={34} />
                                                            <div><b>{r.full_name}</b><small>{r.code}{r.remind_count ? ` · đã nhắc ${r.remind_count} lần` : ''}</small></div>
                                                        </div>
                                                    </td>
                                                    {sent && <td>{r.read_at ? <Badge tone="ok" icon="eye">{ago(r.read_at)}</Badge> : <Badge tone="mut">Chưa đọc</Badge>}</td>}
                                                    {sent && n.require_ack && (
                                                        <td>
                                                            {r.ack_at ? (
                                                                <span className={s.ackCell}>
                                                                        <Badge tone="violet" icon="check">{r.ack_by === 'teacher' ? 'GVCN ghi nhận' : r.ack_by === 'parent' ? 'Phụ huynh' : 'Học sinh'}</Badge>
                                                                        <small>{ago(r.ack_at)}{r.ack_note ? ` · ${r.ack_note}` : ''}</small>
                                                                    </span>
                                                            ) : <Badge tone="warn">Chưa xác nhận</Badge>}
                                                        </td>
                                                    )}
                                                    {sent && (
                                                        <td className={s.cAct}>
                                                            <div className={s.acts}>
                                                                {!r.read_at && <button type="button" className={s.actBtn} title="Ghi nhận đã đọc" aria-label="Ghi nhận đã đọc" disabled={busy} onClick={() => mark(r, 'read')}><Icon name="eye" size={15} /></button>}
                                                                {n.require_ack && !r.ack_at && <button type="button" className={s.actBtn} title="Ghi nhận đã xác nhận" aria-label="Ghi nhận đã xác nhận" disabled={busy} onClick={() => setAck(r)}><Icon name="check" size={15} /></button>}
                                                                {n.require_ack && r.ack_at && <button type="button" className={s.actBtn} title="Bỏ xác nhận" aria-label="Bỏ xác nhận" disabled={busy} onClick={() => mark(r, 'unack')}><Icon name="xmark" size={15} /></button>}
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                            {shown.length === 0 && <tr><td colSpan={5} className={s.dim}>Không có học sinh nào phù hợp.</td></tr>}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}
                        </div>
                    )}
                </div>
            </aside>

            {ack && <AckDialog studentName={ack.full_name} busy={busy} onClose={() => setAck(null)} onSubmit={submitAck} />}
        </>
    );
}