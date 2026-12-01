'use client';

import { useEffect, useState } from 'react';
import { A } from '../_lib/api';
import { ACTION_LABEL, CAT_COLOR, fDateTime, fInt, fPct, PRIORITY_LABEL, PRIORITY_TONE, rate, STATUS_LABEL, STATUS_TONE, USER_TYPE } from '../_lib/format';
import { useFeedback } from '../_lib/feedback';
import { useReport } from '../_lib/useReport';
import { BarChart, Ring } from './charts';
import { useHub } from './context';
import { DataTable } from './DataTable';
import { Badge, Card, Drawer, ErrorBox, Icon, Progress, Seg, Skeleton, Stat } from './ui';
import { useNoticeActions } from './useNoticeActions';

type Tab = 'overview' | 'unread' | 'reads' | 'history';

/** Theo dõi đọc một thông báo: ai đã đọc / chưa đọc, theo nhóm – theo lớp – từng học sinh; nhắc lại, thu hồi, xuất CSV… */
export function NoticeDrawer({ id, onClose }: { id: number | null; onClose: () => void }) {
    return <Drawer open={id != null} onClose={onClose} wide z={80}>{id != null && <Body id={id} onClose={onClose} />}</Drawer>;
}

function Body({ id, onClose }: { id: number; onClose: () => void }) {
    const { version, compose, openRoster, meta } = useHub();
    const { toast } = useFeedback();
    const { run, remove } = useNoticeActions();
    const [tab, setTab] = useState<Tab>('overview');
    const { data: d, loading, error, reload } = useReport(() => A.notice(id), [id, version]);

    if (loading && !d) return <div className="an-dr-body"><div className="an-dr-top"><b>Đang tải thông báo…</b><button className="an-x" onClick={onClose}><Icon n="x" /></button></div><Skeleton rows={3} h={90} /></div>;
    if (error || !d) return <div className="an-dr-body"><div className="an-dr-top"><b>Thông báo</b><button className="an-x" onClick={onClose}><Icon n="x" /></button></div><ErrorBox message={error || 'Không có dữ liệu'} onRetry={reload} /></div>;
    const n = d.notice, st = n.status as string;
    const reads = n.reads_count ?? 0;
    const rt = rate(reads, n.recipients_total);
    const canEdit = ['draft', 'rejected', 'scheduled'].includes(st);

    return (
        <div className="an-dr-body">
            <header className="an-dr-head">
                <button className="an-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button>
                <span className="an-cat-ic" style={{ background: CAT_COLOR[n.category] || '#0284c7' }}><Icon n="bell" s={26} /></span>
                <div className="an-dr-id">
                    <h2>{n.title}</h2>
                    <p><span>{n.code}</span><i>·</i><span>{n.category_label}</span><i>·</i><span>{n.created_by_name}</span><i>·</i><span>{fDateTime(n.sent_at || n.created_at)}</span></p>
                    <div className="an-dr-tags">
                        <Badge tone={STATUS_TONE[st]} dot>{STATUS_LABEL[st]}</Badge>
                        <Badge tone={PRIORITY_TONE[n.priority]}>{PRIORITY_LABEL[n.priority]}</Badge>
                        <Badge tone="sky">{n.audience_label}</Badge>
                        {n.require_ack ? <Badge tone="violet">Yêu cầu xác nhận</Badge> : null}
                        {n.pinned ? <Badge tone="warn">Đã ghim</Badge> : null}
                    </div>
                </div>
                {st === 'sent' && <div className="an-dr-risk"><Ring value={rt} color="#4ade80" size={74}><b>{rt == null ? '—' : `${Math.round(rt)}%`}</b></Ring><small>Đã đọc</small></div>}
            </header>

            <nav className="an-dr-tabs"><Seg small value={tab} onChange={setTab} options={[{ v: 'overview', label: 'Tổng quan' }, { v: 'unread', label: 'Chưa đọc' }, { v: 'reads', label: 'Đã đọc' }, { v: 'history', label: 'Lịch sử' }]} /></nav>

            <div className="an-dr-scroll">
                {tab === 'overview' && (
                    <>
                        <div className="an-stats">
                            <Stat icon="users" label="Người nhận" value={fInt(n.recipients_total || d.audience.total)} sub={`${d.audience.teachers} GV · ${d.audience.students} HS · ${d.audience.parents} PH`} tone="sky" />
                            <Stat icon="eye" label="Đã đọc" value={fInt(reads)} sub={rt == null ? 'Chưa gửi' : fPct(rt)} tone="ok" />
                            <Stat icon="check" label="Đã xác nhận" value={n.require_ack ? fInt(n.ack_count) : '—'} sub={n.require_ack ? 'người đã bấm xác nhận' : 'không yêu cầu'} tone="violet" />
                            <Stat icon="clock" label={st === 'scheduled' ? 'Hẹn gửi' : 'Hết hạn'} value={st === 'scheduled' ? fDateTime(n.scheduled_at) : n.expires_at ? fDateTime(n.expires_at) : 'Không'} tone="warn" />
                        </div>
                        <Card title="Nội dung" icon="note"><div className="an-body-text">{n.body}</div>
                            {n.links.length > 0 && <div className="an-links">{n.links.map((l: any, i: number) => <a key={i} href={l.url} target="_blank" rel="noreferrer"><Icon n="link" s={14} />{l.label}</a>)}</div>}
                            {n.classes?.length > 0 && <p className="an-muted">Lớp nhận: {n.classes.map((c: any) => c.name).join(', ')}</p>}
                            {n.review_note && <p className="an-muted">Ghi chú duyệt: {n.review_note}</p>}
                        </Card>
                        {d.groups.length > 0 && (
                            <Card title="Tỷ lệ đọc theo nhóm" icon="chart">
                                <div className="an-groups">{d.groups.map((g: any) => (
                                    <div key={g.key}><header><b>{g.label}</b><span>{fInt(g.read)} / {fInt(g.total)}</span></header><Progress value={rate(g.read, g.total)} tone={(rate(g.read, g.total) ?? 0) < 50 ? 'warn' : 'ok'} /><small>{fPct(rate(g.read, g.total))}</small></div>
                                ))}</div>
                            </Card>
                        )}
                        {d.by_class.length > 0 && (
                            <Card title="Tỷ lệ đọc theo lớp" icon="users" sub="Bấm một lớp để xem từng học sinh / phụ huynh chưa đọc" flush>
                                <DataTable dense pageSize={10} rows={d.by_class.map((c: any) => ({ ...c, id: c.name, rate: rate(c.read, c.total) }))}
                                           cols={[
                                               { key: 'name', label: 'Lớp', sort: (r: any) => r.name, render: (r: any) => <b className="an-cls">{r.name}</b> },
                                               { key: 'grade', label: 'Khối', align: 'center' },
                                               { key: 'rate', label: 'Đã đọc', width: 220, sort: (r: any) => r.rate, render: (r: any) => <span className="an-fill"><Progress value={r.rate} tone={(r.rate ?? 0) < 50 ? 'bad' : (r.rate ?? 0) < 75 ? 'warn' : 'ok'} /><b>{fPct(r.rate)}</b></span> },
                                               { key: 'read', label: 'Đọc / Tổng', align: 'center', render: (r: any) => `${r.read} / ${r.total}` },
                                               { key: 'act', label: '', align: 'right', render: (r: any) => <button className="an-btn sm ghost" onClick={() => { const cid = meta.classes.find((c) => c.name === r.name)?.id; if (cid) openRoster(cid, id); else setTab('unread'); }}><Icon n="eye" s={13} />Xem lớp</button> },
                                           ]} />
                            </Card>
                        )}
                        {d.timeline.length > 0 && <Card title="Lượt đọc theo ngày" icon="trendUp"><BarChart height={170} color="#0ea5e9" data={d.timeline.map((x: any) => ({ label: x.d.slice(5), value: x.n }))} /></Card>}
                    </>
                )}
                {tab === 'unread' && <UnreadTab id={id} notice={n} groups={d.groups} classes={d.by_class.map((c: any) => c.name)} onRemind={() => run(n, 'remind', reload)} />}
                {tab === 'reads' && <ReadsTab id={id} />}
                {tab === 'history' && (
                    <Card title="Lịch sử thao tác" icon="clock">
                        <ol className="an-timeline">{d.history.map((h: any, i: number) => <li key={i}><span><Icon n="check" s={13} /></span><div><p><b>{ACTION_LABEL[h.action] || h.action}</b>{h.note ? ` – ${h.note}` : ''}</p><small>{h.actor} · {fDateTime(h.created_at)}</small></div></li>)}</ol>
                    </Card>
                )}
            </div>

            <footer className="an-dr-foot">
                {canEdit && <button className="an-btn" onClick={() => { onClose(); compose(undefined, n.id); }}><Icon n="edit" s={15} />Sửa nội dung</button>}
                {canEdit && <button className="an-btn ok" onClick={() => run(n, 'send_now', reload)}><Icon n="send" s={15} />Gửi ngay</button>}
                {st === 'scheduled' && <button className="an-btn ghost" onClick={() => run(n, 'unschedule', reload)}><Icon n="clock" s={15} />Hủy hẹn giờ</button>}
                {st === 'sent' && <button className="an-btn" onClick={() => run(n, 'remind', reload)}><Icon n="bell" s={15} />Nhắc người chưa đọc</button>}
                {st === 'sent' && <button className="an-btn ghost" onClick={() => A.exportReads(n.id, n.code).then(() => toast({ tone: 'success', title: 'Đã xuất danh sách đã đọc' })).catch((e) => toast({ tone: 'error', title: 'Không xuất được', text: e.message }))}><Icon n="download" s={15} />Xuất CSV đã đọc</button>}
                {['sent', 'draft', 'scheduled'].includes(st) && <button className="an-btn ghost" onClick={() => run(n, n.pinned ? 'unpin' : 'pin', reload)}><Icon n="pin" s={15} />{n.pinned ? 'Bỏ ghim' : 'Ghim'}</button>}
                <button className="an-btn ghost" onClick={() => run(n, 'duplicate', () => onClose())}><Icon n="layers" s={15} />Nhân bản</button>
                {st === 'sent' && <button className="an-btn ghost danger" onClick={() => run(n, 'archive', reload)}><Icon n="alert" s={15} />Thu hồi</button>}
                {st === 'archived' && <button className="an-btn ok" onClick={() => run(n, 'restore', reload)}><Icon n="refresh" s={15} />Khôi phục</button>}
                {['draft', 'rejected', 'archived'].includes(st) && <button className="an-btn ghost danger" onClick={() => remove(n, onClose)}><Icon n="trash" s={15} />Xóa</button>}
            </footer>
        </div>
    );

}

function UnreadTab({ id, notice, groups, classes, onRemind }: { id: number; notice: any; groups: any[]; classes: string[]; onRemind: () => void }) {
    const types = groups.map((g) => g.key).filter((k) => ['student', 'parent', 'teacher'].includes(k));
    const [type, setType] = useState<string>(types[0] || 'student');
    const [cls, setCls] = useState('');
    const { data, loading, error, reload } = useReport(() => A.unread(id, { type, class: cls || undefined }), [id, type, cls]);
    useEffect(() => { setCls(''); }, [type]);
    if (!types.length) return <Card title="Chưa đọc" icon="eye"><p className="an-muted">Thông báo này không có nhóm người nhận học sinh / phụ huynh / giáo viên.</p></Card>;
    const list = data || [];
    return (
        <Card title="Danh sách chưa đọc" icon="eye" sub={notice.status === 'sent' ? 'Tính từ danh sách người nhận thật của hệ thống' : 'Thông báo chưa gửi nên chưa có lượt đọc'}
              actions={<>
                  <Seg small value={type} onChange={setType} options={types.map((t) => ({ v: t, label: USER_TYPE[t] }))} />
                  {type !== 'teacher' && <select className="an-miniselect" value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Tất cả lớp</option>{classes.map((c) => <option key={c} value={c}>Lớp {c}</option>)}</select>}
                  {notice.status === 'sent' && <button className="an-btn sm" onClick={onRemind}><Icon n="bell" s={14} />Nhắc lại</button>}
              </>} flush>
            {error ? <ErrorBox message={error} onRetry={reload} /> : (
                <DataTable dense pageSize={12} rows={list.map((x) => ({ ...x, id: x.code }))} empty={loading ? 'Đang tải…' : 'Tất cả đều đã đọc 🎉'} search={(r: any) => `${r.name} ${r.code} ${r.class_name || ''}`} searchPlaceholder="Tìm tên, mã…" cols={[
                    { key: 'name', label: 'Họ tên', sort: (r: any) => r.name, render: (r: any) => <b>{r.name}</b> }, { key: 'code', label: 'Mã' },
                    { key: 'class_name', label: 'Lớp', align: 'center', render: (r: any) => r.class_name || '—' },
                ]} />
            )}
        </Card>
    );
}

function ReadsTab({ id }: { id: number }) {
    const [type, setType] = useState('');
    const { data, loading, error, reload } = useReport(() => A.reads(id, { type: type || undefined, per: 100 }), [id, type]);
    return (
        <Card title="Đã đọc" icon="check" actions={<Seg small value={type} onChange={setType} options={[{ v: '', label: 'Tất cả' }, { v: 'student', label: 'Học sinh' }, { v: 'parent', label: 'Phụ huynh' }, { v: 'teacher', label: 'Giáo viên' }]} />} flush>
            {error ? <ErrorBox message={error} onRetry={reload} /> : (
                <DataTable dense pageSize={12} rows={(data || []).map((x: any, i: number) => ({ ...x, id: i }))} empty={loading ? 'Đang tải…' : 'Chưa có ai đọc'} search={(r: any) => `${r.user_name} ${r.user_key} ${r.class_name || ''}`} cols={[
                    { key: 'user_name', label: 'Họ tên', render: (r: any) => <b>{r.user_name}</b> }, { key: 'type', label: 'Đối tượng', render: (r: any) => <Badge tone="sky">{USER_TYPE[r.user_type] || r.user_type}</Badge> },
                    { key: 'class_name', label: 'Lớp', align: 'center', render: (r: any) => r.class_name || '—' }, { key: 'read_at', label: 'Đọc lúc', sort: (r: any) => r.read_at, render: (r: any) => fDateTime(r.read_at) },
                    { key: 'ack_at', label: 'Xác nhận', render: (r: any) => (r.ack_at ? <Badge tone="ok" dot>{fDateTime(r.ack_at)}</Badge> : '—') },
                ]} />
            )}
        </Card>
    );
}