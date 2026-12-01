'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { getErrorMessage } from '@/modules/admin/categories/catalogApi';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Badge, Drawer, ErrorState, Pagination, formatDateTime } from '@/modules/admin/categories/components/ui';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../notices.module.css';
import { noticeApi } from '../noticeApi';
import { PRIORITY_META, STATUS_META, categoryOf } from '../constants';
import type { Meta, NoticeDetail, Recipient } from '../types';
import NIcon from './NIcon';
import { RateBar } from './Charts';

interface Props { noticeId: number | null; onClose: () => void; onChanged: () => void; onEdit: (n: NoticeDetail) => void }

type State = '' | 'read' | 'unread' | 'ack' | 'noack';

export default function NoticeDrawer({ noticeId, onClose, onChanged, onEdit }: Props) {
    const fb = useFeedback();
    const [n, setN] = useState<NoticeDetail | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [rows, setRows] = useState<Recipient[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [state, setState] = useState<State>('');
    const [type, setType] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [per, setPer] = useState(10);
    const [busy, setBusy] = useState(false);
    const dq = useDebounce(q, 300);

    const loadNotice = useCallback(() => {
        if (!noticeId) return;
        setErr(null);
        noticeApi.notice(noticeId).then(setN).catch((e) => setErr(getErrorMessage(e)));
    }, [noticeId]);

    const loadRecipients = useCallback(() => {
        if (!noticeId) return;
        noticeApi.recipients(noticeId, { state, type, search: dq, page, per_page: per })
            .then((r) => { setRows(r.items); setMeta(r.meta); }).catch(() => undefined);
    }, [noticeId, state, type, dq, page, per]);

    useEffect(() => { setN(null); setState(''); setType(''); setQ(''); setPage(1); loadNotice(); }, [noticeId, loadNotice]);
    useEffect(() => { if (n?.status === 'sent' || n?.status === 'recalled') loadRecipients(); }, [n?.status, loadRecipients]);

    const run = async (fn: () => Promise<unknown>, ok: string) => {
        setBusy(true);
        try { await fn(); fb.success(ok); loadNotice(); loadRecipients(); onChanged(); }
        catch (e) { fb.error('Không thực hiện được', getErrorMessage(e)); }
        finally { setBusy(false); }
    };

    const id = n?.id ?? 0;
    const m = n ? categoryOf(n.category) : null;
    const delivered = n && (n.status === 'sent' || n.status === 'recalled');

    const footer = n && (
        <div className={s.actionRow}>
            {n.status === 'draft' && <>
                <button className={c.btnPrimary} disabled={busy} onClick={async () => { if (await fb.confirm({ title: 'Gửi thông báo ngay?', message: 'Thông báo sẽ được gửi tới toàn bộ người nhận đã chọn.', confirmLabel: 'Gửi ngay' })) run(() => noticeApi.send(id), 'Đã gửi thông báo'); }}><NIcon name="send" size={16} /> Gửi ngay</button>
                <button className={c.btnSoft} onClick={() => onEdit(n)}>Chỉnh sửa</button>
                <button className={c.btnDangerSoft} disabled={busy} onClick={async () => { if (await fb.confirm({ title: 'Xóa bản nháp?', tone: 'danger', confirmLabel: 'Xóa' })) { await run(() => noticeApi.remove(id), 'Đã xóa bản nháp'); onClose(); } }}>Xóa</button>
            </>}
            {n.status === 'scheduled' && <>
                <button className={c.btnPrimary} disabled={busy} onClick={() => run(() => noticeApi.send(id), 'Đã gửi thông báo')}><NIcon name="send" size={16} /> Gửi ngay</button>
                <button className={c.btnSoft} onClick={() => onEdit(n)}>Sửa lịch</button>
                <button className={c.btnSoft} disabled={busy} onClick={() => run(() => noticeApi.unschedule(id), 'Đã hủy lịch, chuyển về nháp')}>Hủy lịch</button>
            </>}
            {n.status === 'sent' && <>
                <button className={c.btnPrimary} disabled={busy} onClick={async () => { if (await fb.confirm({ title: 'Nhắc lại người chưa đọc?', message: 'Gửi nhắc tới những người chưa đọc thông báo này.', confirmLabel: 'Nhắc lại' })) run(() => noticeApi.remind(id), 'Đã gửi nhắc'); }}><NIcon name="bell" size={16} /> Nhắc người chưa đọc</button>
                <button className={c.btnSoft} disabled={busy} onClick={() => run(() => noticeApi.pin(id), n.is_pinned ? 'Đã bỏ ghim' : 'Đã ghim lên đầu')}><NIcon name="pin" size={16} /> {n.is_pinned ? 'Bỏ ghim' : 'Ghim'}</button>
                <button className={c.btnDangerSoft} disabled={busy} onClick={async () => { if (await fb.confirm({ title: 'Thu hồi thông báo?', message: 'Người nhận sẽ không còn thấy thông báo này.', tone: 'danger', confirmLabel: 'Thu hồi' })) run(() => noticeApi.recall(id), 'Đã thu hồi'); }}><NIcon name="undo" size={16} /> Thu hồi</button>
            </>}
            <button className={c.btnSoft} disabled={busy} onClick={() => run(async () => { await noticeApi.duplicate(id); }, 'Đã nhân bản thành bản nháp mới')}><NIcon name="copy" size={16} /> Nhân bản</button>
        </div>
    );

    return (
        <Drawer open={noticeId !== null} title={n?.title ?? 'Chi tiết thông báo'} subtitle={n ? `${n.code} · ${m?.label}` : undefined} onClose={onClose} footer={footer}>
            {err && <ErrorState message={err} onRetry={loadNotice} />}
            {!n && !err && <div className={s.empty}>Đang tải…</div>}
            {n && (
                <>
                    <div className={s.actionRow}>
                        <Badge tone={STATUS_META[n.status].tone} dot>{STATUS_META[n.status].label}</Badge>
                        <Badge tone={PRIORITY_META[n.priority].tone}>{PRIORITY_META[n.priority].label}</Badge>
                        {n.is_pinned && <Badge tone="warning">Đã ghim</Badge>}
                        {n.require_ack && <Badge tone="violet">Yêu cầu xác nhận</Badge>}
                    </div>
                    <p className={s.muted}>
                        Người gửi: <b>{n.sender_name ?? '—'}</b> · {n.sent_at ? `Gửi ${formatDateTime(n.sent_at)}` : n.scheduled_at ? `Hẹn gửi ${formatDateTime(n.scheduled_at)}` : `Tạo ${formatDateTime(n.created_at)}`}
                        {n.expires_at && <> · Hết hạn {formatDateTime(n.expires_at)}</>}
                    </p>
                    <div className={s.bodyText}>{n.body}</div>

                    {delivered && (
                        <>
                            <div className={s.dStats}>
                                <div className={s.dStat}><small>Người nhận</small><b>{n.recipients_count.toLocaleString('vi-VN')}</b></div>
                                <div className={s.dStat}><small>Đã đọc</small><b>{n.read_count.toLocaleString('vi-VN')} <span className={s.muted}>({n.read_rate}%)</span></b></div>
                                <div className={s.dStat}><small>Đã xác nhận</small><b>{n.require_ack ? n.ack_count.toLocaleString('vi-VN') : '—'}</b></div>
                            </div>
                            <RateBar value={n.read_rate} color="#059669" />

                            {n.by_class.length > 0 && (
                                <>
                                    <div className={s.sectionTitle}><NIcon name="building" size={18} /> Tình hình đọc theo lớp</div>
                                    {n.by_class.map((x) => (
                                        <div key={x.class_id} className={s.hbar}><span>Lớp {x.class_name}</span><RateBar value={x.total ? (x.read / x.total) * 100 : 0} /><b>{x.read}/{x.total}</b></div>
                                    ))}
                                </>
                            )}

                            <div className={s.sectionTitle}><NIcon name="users" size={18} /> Danh sách người nhận</div>
                            <div className={c.toolbar} style={{ padding: 0, border: 0 }}>
                                <label className={c.search}><NIcon name="search" size={16} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Tìm tên, mã…" /></label>
                                <select className={c.select} value={state} onChange={(e) => { setState(e.target.value as State); setPage(1); }}>
                                    <option value="">Tất cả trạng thái</option><option value="read">Đã đọc</option><option value="unread">Chưa đọc</option>
                                    {n.require_ack && <><option value="ack">Đã xác nhận</option><option value="noack">Chưa xác nhận</option></>}
                                </select>
                                <select className={c.select} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
                                    <option value="">HS + GV</option><option value="student">Học sinh</option><option value="teacher">Giáo viên</option>
                                </select>
                                <button className={c.btnSoft} onClick={() => noticeApi.exportRecipients(id, { state, type, search: dq }).catch((e) => fb.error('Không xuất được', getErrorMessage(e)))}><NIcon name="download" size={16} /> CSV</button>
                            </div>
                            <div className={c.tableWrap}>
                                <table className={c.table} style={{ minWidth: 520 }}>
                                    <thead><tr><th>Người nhận</th><th>Lớp</th><th>Đã đọc</th>{n.require_ack && <th>Xác nhận</th>}</tr></thead>
                                    <tbody>
                                    {rows.map((r) => (
                                        <tr key={r.id}>
                                            <td><b>{r.name}</b><br /><small className={s.muted}>{r.code} · {r.recipient_type === 'student' ? 'Học sinh' : 'Giáo viên'}</small></td>
                                            <td>{r.class_name ?? '—'}</td>
                                            <td>{r.read_at ? <Badge tone="success">{formatDateTime(r.read_at)}</Badge> : <Badge>Chưa đọc</Badge>}</td>
                                            {n.require_ack && <td>{r.ack_at ? <Badge tone="violet">Đã xác nhận</Badge> : <Badge>Chưa</Badge>}</td>}
                                        </tr>
                                    ))}
                                    {rows.length === 0 && <tr><td colSpan={4} className={s.empty}>Không có người nhận phù hợp.</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                            {meta && <Pagination meta={meta} onPage={setPage} onPerPage={(v) => { setPer(v); setPage(1); }} />}
                            {n.status === 'sent' && (
                                <div className={s.actionRow} style={{ marginTop: 10 }}>
                                    <button className={c.btnSoft} disabled={busy} onClick={() => run(() => noticeApi.receipts(id, 'read').then(() => undefined), 'Đã đánh dấu tất cả là đã đọc')}>Đánh dấu tất cả đã đọc</button>
                                    {n.require_ack && <button className={c.btnSoft} disabled={busy} onClick={() => run(() => noticeApi.receipts(id, 'ack').then(() => undefined), 'Đã đánh dấu tất cả đã xác nhận')}>Đánh dấu tất cả đã xác nhận</button>}
                                </div>
                            )}
                            {n.remind_count > 0 && <p className={s.muted}>Đã nhắc {n.remind_count} lần{n.last_reminded_at && ` · lần cuối ${formatDateTime(n.last_reminded_at)}`}.</p>}
                        </>
                    )}
                </>
            )}
        </Drawer>
    );
}