'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { download, errMsg, get, send } from '@/modules/admissions-desk/api';
import { Detail, STUDENT_FINANCE } from '@/modules/admissions-desk/Detail';
import { age, ago, fdate, fdt, initials, num, until } from '@/modules/admissions-desk/format';
import { AdFrame, Empty, Icon, Pager, Skeleton, StatusChip, useToast } from '@/modules/admissions-desk/kit';
import { AdmFormModal, EnrollModal, StatusModal, SyncModal, TemplatesPanel } from '@/modules/admissions-desk/modals';
import type { Adm, AdmDetail, AdmList, Meta, Overview, Status, SyncPreview, TaskList } from '@/modules/admissions-desk/types';

type Tab = 'overview' | 'list' | 'board' | 'tasks' | 'templates';
const LANES: Status[] = ['new', 'contacted', 'invited', 'enrolled', 'rejected'];
const PRIO_TAG: Record<string, string> = { urgent: 'r', high: 'w', normal: '' };

function Cell({ a }: { a: Adm }) {
    return (
        <div className="ad-who"><div className={`ad-ava ${a.gender === 'Nữ' ? 'f' : ''}`}>{initials(a.full_name)}</div>
            <div><b>{a.is_starred && <span style={{ color: '#f59e0b' }}>★ </span>}{a.full_name}</b><small>{a.code} · {a.gender} · {age(a.dob)}</small></div></div>
    );
}

function Page() {
    const toast = useToast();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [ov, setOv] = useState<Overview | null>(null);
    const [tab, setTab] = useState<Tab>('overview');
    const [error, setError] = useState('');
    const [rk, setRk] = useState(0);
    const refresh = () => setRk((k) => k + 1);
    const poll = useRef(false);
    const [synced, setSynced] = useState('');

    // Khi mở trang: tự đồng bộ học sinh thật của khóa mới nhất (nếu còn học sinh chưa có hồ sơ)
    useEffect(() => {
        get<SyncPreview>('/sync/preview').then(async (pv) => {
            const c = pv.cohorts.find((x) => x.year === pv.latest);
            if (c && c.pending > 0) { const r = await send('post', '/sync', { years: [c.year] }); toast.success('Đã đồng bộ hồ sơ học sinh', r.message); setRk((k) => k + 1); }
        }).catch(() => { /* không chặn trang nếu chưa có API đồng bộ */ });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Tự cập nhật từ CSDL: 30 giây/lần khi đang mở trang, và ngay khi quay lại tab
    useEffect(() => {
        const tick = () => { if (document.visibilityState === 'visible') { poll.current = true; setRk((k) => k + 1); } };
        const t = setInterval(tick, 30000);
        document.addEventListener('visibilitychange', tick);
        return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
    }, []);

    // bộ lọc danh sách
    const [status, setStatus] = useState('');
    const [track, setTrack] = useState('');
    const [assigned, setAssigned] = useState('');
    const [priority, setPriority] = useState('');
    const [flag, setFlag] = useState('');           // '', starred, overdue, interview
    const [sort, setSort] = useState('new');
    const [qText, setQText] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [list, setList] = useState<AdmList | null>(null);
    const [loading, setLoading] = useState(false);
    const [sel, setSel] = useState<number[]>([]);
    // kanban
    const [board, setBoard] = useState<Adm[] | null>(null);
    const [over, setOver] = useState<Status | null>(null);
    // nhắc việc
    const [scope, setScope] = useState('open');
    const [tasks, setTasks] = useState<TaskList | null>(null);
    const [tpage, setTpage] = useState(1);
    // hộp thoại
    const [detail, setDetail] = useState<number | null>(null);
    const [form, setForm] = useState<{ edit?: Adm | null } | null>(null);
    const [statusFor, setStatusFor] = useState<{ ids: number[]; current?: Status; names: string } | null>(null);
    const [enrollFor, setEnrollFor] = useState<Adm | null>(null);
    const [assignOpen, setAssignOpen] = useState(false);
    const [syncOpen, setSyncOpen] = useState(false);
    const canWrite = true;

    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => { clearTimeout(timer.current); timer.current = setTimeout(() => { setQ(qText.trim()); setPage(1); }, 350); return () => clearTimeout(timer.current); }, [qText]);

    useEffect(() => {
        setError('');
        get<Meta>('/meta').then(setMeta).catch((e) => setError(errMsg(e)));
        get<Overview>('/overview').then((o) => { setOv(o); setSynced(new Date().toLocaleTimeString('vi-VN')); }).catch((e) => setError(errMsg(e)));
    }, [rk]);

    const filters = { status, track, assigned, priority, q, starred: flag === 'starred', overdue: flag === 'overdue', interview: flag === 'interview', sort };
    useEffect(() => {
        if (tab !== 'list') return;
        if (!poll.current) setLoading(true);
        get<AdmList>('/admissions', { ...filters, page, per_page: 20 }).then((r) => { setList(r); setSel((x) => x.filter((id) => r.items.some((a) => a.id === id))); }).catch((e) => toast.error('Không tải được danh sách', errMsg(e))).finally(() => { setLoading(false); poll.current = false; });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, status, track, assigned, priority, flag, sort, q, page, rk]);
    useEffect(() => {
        if (tab !== 'board') return;
        get<AdmList>('/admissions', { q, track, assigned, priority, per_page: 300, sort: 'new' }).then((r) => setBoard(r.items)).catch((e) => toast.error('Không tải được bảng', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, q, track, assigned, priority, rk]);
    useEffect(() => {
        if (tab !== 'tasks') return;
        get<TaskList>('/tasks', { scope, page: tpage, per_page: 30 }).then(setTasks).catch((e) => toast.error('Không tải được nhắc việc', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, scope, tpage, rk]);

    const changed = useCallback(() => refresh(), []);
    const exportCsv = async () => { try { await download({ ...filters }, 'ho-so-tuyen-sinh.csv'); toast.success('Đã xuất file hồ sơ tuyển sinh'); } catch (e) { toast.error('Không xuất được', errMsg(e)); } };
    const bulk = async (action: string, value?: string, title = 'Đã xử lý') => {
        try { const r = await send('post', '/admissions/bulk', { ids: sel, action, value }); toast.success(title, r.message); setAssignOpen(false); refresh(); }
        catch (e) { toast.error('Không thực hiện được', errMsg(e)); }
    };
    const star = async (a: Adm) => { try { await send('put', `/admissions/${a.id}/meta`, { is_starred: !a.is_starred }); refresh(); } catch (e) { toast.error('Không lưu được', errMsg(e)); } };
    const doTask = async (id: number, done: boolean) => { try { const r = await send('post', `/tasks/${id}/${done ? 'done' : 'reopen'}`); toast.success(done ? 'Hoàn thành' : 'Mở lại', r.message); refresh(); } catch (e) { toast.error('Không cập nhật được', errMsg(e)); } };

    const drop = (lane: Status, id: number) => {
        setOver(null);
        const a = board?.find((x) => x.id === id);
        if (!a || a.status === lane || a.student_id) return;
        if (lane === 'enrolled') setEnrollFor(a);
        else setStatusFor({ ids: [a.id], current: lane, names: `${a.full_name} · ${a.code}` });
    };

    const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    const allOn = !!list && list.items.length > 0 && list.items.every((a) => sel.includes(a.id));

    const by = ov?.by_status;
    const funnelMax = Math.max(1, ov?.total || 1);
    const trend = ov ? ov.new_7d - ov.new_prev_7d : 0;
    const maxDay = Math.max(1, ...(ov?.daily.map((d) => d.count) || [0]));

    const goList = (o: { status?: string; flag?: string } = {}) => { setStatus(o.status || ''); setFlag(o.flag || ''); setPage(1); setTab('list'); };

    return (
        <>
            <div className="ad-between">
                <div><h1 className="ad-h1">Hồ sơ tuyển sinh</h1>
                    <p className="ad-sub">Tiếp nhận đăng ký từ website · tư vấn phụ huynh · xét tuyển · nhập học và xếp lớp{synced && <span className="ad-tag g" style={{ marginLeft: 10 }}>● Tự cập nhật · {synced}</span>}</p></div>
                <div className="ad-row">
                    <button className="ad-btn" onClick={refresh}><Icon name="refresh" /> Làm mới</button>
                    <button className="ad-btn" onClick={() => setSyncOpen(true)}><Icon name="school" /> Đồng bộ học sinh</button>
                    <button className="ad-btn" onClick={exportCsv}><Icon name="download" /> Xuất Excel</button>
                    {canWrite && <button className="ad-btn pri" onClick={() => setForm({})}><Icon name="plus" /> Thêm hồ sơ</button>}
                </div>
            </div>

            {error && <div className="ad-alert bad"><Icon name="alert" /><div className="ad-grow"><b>Không tải được dữ liệu.</b> {error}</div><button className="ad-btn sm" onClick={refresh}>Thử lại</button></div>}

            <div className="ad-tabs">
                {([['overview', 'Tổng quan', 0], ['list', 'Danh sách hồ sơ', ov?.total ?? 0], ['board', 'Bảng xử lý', 0], ['tasks', 'Nhắc việc', (ov?.tasks.overdue ?? 0) + (ov?.tasks.due_today ?? 0)], ['templates', 'Mẫu tin nhắn', 0]] as [Tab, string, number][]).map(([k, l, n]) => (
                    <button key={k} className={`ad-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}{n ? <b className={k === 'tasks' && ov?.tasks.overdue ? 'hot' : ''}>{n}</b> : null}</button>
                ))}
            </div>

            {/* ============================================================ TỔNG QUAN */}
            {tab === 'overview' && (
                <>
                    <div className="ad-kpis">
                        {[
                            { l: 'Tổng hồ sơ', v: ov ? num(ov.total) : '', s: ov ? `${num(ov.new_today)} hồ sơ mới hôm nay` : '', i: 'users', c: '#0284c7', t: 'rgba(2,132,199,.13)', go: () => goList() },
                            { l: 'Đăng ký 7 ngày qua', v: ov ? num(ov.new_7d) : '', s: ov ? (trend === 0 ? 'bằng tuần trước' : `${trend > 0 ? '▲' : '▼'} ${Math.abs(trend)} so với tuần trước`) : '', i: 'trend', c: '#059669', t: 'rgba(5,150,105,.14)', go: () => goList() },
                            { l: 'Chưa gọi sau 24 giờ', v: ov ? num(ov.no_contact_24h) : '', s: 'hồ sơ mới cần liên hệ gấp', i: 'phone', c: '#e11d48', t: 'rgba(225,29,72,.12)', go: () => goList({ status: 'new' }) },
                            { l: 'Nhắc việc đến hạn', v: ov ? num(ov.tasks.overdue + ov.tasks.due_today) : '', s: ov ? `${ov.tasks.overdue} quá hạn · ${ov.tasks.due_today} hôm nay` : '', i: 'bell', c: '#d97706', t: 'rgba(217,119,6,.15)', go: () => setTab('tasks') },
                            { l: 'Tỉ lệ nhập học', v: ov ? `${ov.conversion}%` : '', s: ov ? `${num(by?.enrolled)} học sinh đã nhập học` : '', i: 'school', c: '#7c3aed', t: 'rgba(124,58,237,.13)', go: () => goList({ status: 'enrolled' }) },
                            { l: 'Chỉ tiêu lớp 10', v: ov ? `${ov.seats.filled}/${ov.seats.capacity}` : '', s: ov ? `còn ${Math.max(0, ov.seats.capacity - ov.seats.filled)} chỗ trống` : '', i: 'flag', c: '#0891b2', t: 'rgba(8,145,178,.14)', go: () => setTab('board') },
                        ].map((x) => (
                            <div key={x.l} className="ad-card ad-kpi" style={{ ['--tint' as string]: x.t, ['--c' as string]: x.c }} onClick={x.go}>
                                <small><span className="ic"><Icon name={x.i} size={16} /></span>{x.l}</small>
                                {ov ? <div className="v">{x.v}</div> : <Skeleton h={30} w="55%" style={{ margin: '10px 0' }} />}<div className="s">{x.s}</div>
                            </div>
                        ))}
                    </div>

                    {ov && (ov.no_contact_24h > 0 || ov.tasks.overdue > 0) && (
                        <div className="ad-col" style={{ gap: 8 }}>
                            {ov.no_contact_24h > 0 && <div className="ad-alert bad"><Icon name="phone" /><div className="ad-grow"><b>{ov.no_contact_24h}</b> hồ sơ mới đăng ký hơn 24 giờ mà chưa được liên hệ.</div><button className="ad-btn sm" onClick={() => goList({ status: 'new' })}>Xử lý ngay</button></div>}
                            {ov.tasks.overdue > 0 && <div className="ad-alert warn"><Icon name="bell" /><div className="ad-grow"><b>{ov.tasks.overdue}</b> nhắc việc đã quá hạn.</div><button className="ad-btn sm" onClick={() => { setScope('overdue'); setTab('tasks'); }}>Xem</button></div>}
                        </div>
                    )}

                    <div className="ad-grid ad-g-main">
                        <div className="ad-card ad-pad">
                            <div className="ad-between"><span className="ad-h2">Hồ sơ đăng ký 14 ngày gần nhất</span><span className="ad-muted ad-small">{ov?.avg_first_contact_hours != null ? `Trung bình ${ov.avg_first_contact_hours} giờ để liên hệ lần đầu` : ''}</span></div>
                            {ov ? <div className="ad-bars">{ov.daily.map((d) => <div key={d.date} title={`${fdate(d.date)}: ${d.count} hồ sơ`}><b>{d.count || ''}</b><i style={{ height: `${Math.max(3, (d.count / maxDay) * 80)}%`, opacity: d.count ? 1 : 0.25 }} /><small>{d.label}</small></div>)}</div> : <Skeleton h={140} />}
                        </div>
                        <div className="ad-card ad-pad ad-col">
                            <span className="ad-h2">Phễu tuyển sinh</span>
                            <div className="ad-funnel">
                                {ov && ([['new', '#0284c7'], ['contacted', '#d97706'], ['invited', '#7c3aed'], ['enrolled', '#059669']] as [Status, string][]).map(([k, c]) => (
                                    <div key={k}><span>{meta?.statuses[k]}</span><i style={{ width: `${Math.max(8, ((by?.[k] || 0) / funnelMax) * 100)}%`, background: c }}>{by?.[k] || 0}</i></div>
                                ))}
                                {ov && <div><span className="ad-muted">Chưa phù hợp</span><i style={{ width: `${Math.max(8, ((by?.rejected || 0) / funnelMax) * 100)}%`, background: '#6b7a90' }}>{by?.rejected || 0}</i></div>}
                            </div>
                        </div>
                    </div>

                    <div className="ad-grid ad-g3">
                        <div className="ad-card ad-pad ad-col"><span className="ad-h2">Theo tổ hợp quan tâm</span>
                            {ov?.tracks.map((t) => <div key={t.label} className="ad-hbar"><span>{t.label}</span><div className="ad-bar"><i style={{ width: `${(t.count / Math.max(1, ov.total)) * 100}%` }} /></div><b>{t.count}</b></div>)}</div>
                        <div className="ad-card ad-pad ad-col"><span className="ad-h2">Trường THCS đăng ký nhiều</span>
                            {ov?.schools.map((t) => <div key={t.label} className="ad-hbar"><span>{t.label}</span><div className="ad-bar ok"><i style={{ width: `${(t.count / Math.max(1, ov.schools[0].count)) * 100}%` }} /></div><b>{t.count}</b></div>)}</div>
                        <div className="ad-card ad-pad ad-col"><span className="ad-h2">Lịch phỏng vấn sắp tới</span>
                            {ov && ov.interviews.length === 0 && <span className="ad-muted">Chưa có lịch phỏng vấn nào.</span>}
                            {ov?.interviews.map((i) => <button key={i.id} className="ad-pick" onClick={() => setDetail(i.id)}><Icon name="calendar" /><div className="ad-grow"><b>{i.full_name}</b><div className="ad-muted ad-small">{fdt(i.interview_at)} · {until(i.interview_at)}</div></div></button>)}</div>
                    </div>
                </>
            )}

            {/* ============================================================ DANH SÁCH */}
            {tab === 'list' && (
                <>
                    <div className="ad-card ad-pad ad-col">
                        <div className="ad-row">
                            <div className="ad-search"><Icon name="search" /><input className="ad-in" placeholder="Tìm tên, mã hồ sơ, số điện thoại, phụ huynh, trường THCS…" value={qText} onChange={(e) => setQText(e.target.value)} /></div>
                            <select className="ad-sel" style={{ width: 190 }} value={track} onChange={(e) => { setTrack(e.target.value); setPage(1); }}><option value="">Mọi tổ hợp</option>{meta?.tracks.map((t) => <option key={t}>{t}</option>)}</select>
                            <select className="ad-sel" style={{ width: 190 }} value={assigned} onChange={(e) => { setAssigned(e.target.value); setPage(1); }}><option value="">Mọi người phụ trách</option><option value="__none">Chưa giao</option>{meta?.staff.map((t) => <option key={t}>{t}</option>)}</select>
                            <select className="ad-sel" style={{ width: 160 }} value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }}><option value="">Mọi mức ưu tiên</option>{meta && Object.entries(meta.priorities).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                            <select className="ad-sel" style={{ width: 170 }} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="new">Ưu tiên + mới nhất</option><option value="old">Cũ nhất</option><option value="name">Theo tên</option><option value="score">Điểm cao nhất</option><option value="contact">Lịch phỏng vấn gần nhất</option></select>
                        </div>
                        <div className="ad-seg">
                            {[{ v: '', l: 'Tất cả' }, ...LANES.map((k) => ({ v: k, l: meta?.statuses[k] || k }))].map((p) => (
                                <button key={p.v} className={`ad-pill ${status === p.v ? 'on' : ''}`} onClick={() => { setStatus(p.v); setPage(1); }}>{p.l}{p.v && by ? <b>{by[p.v as Status]}</b> : !p.v && ov ? <b>{ov.total}</b> : null}</button>
                            ))}
                            <span style={{ width: 12 }} />
                            {[['starred', '★ Quan tâm'], ['overdue', 'Có việc quá hạn'], ['interview', 'Sắp phỏng vấn']].map(([k, l]) => <button key={k} className={`ad-pill ${flag === k ? 'on' : ''}`} onClick={() => { setFlag(flag === k ? '' : k); setPage(1); }}>{l}</button>)}
                        </div>
                    </div>

                    {sel.length > 0 && canWrite && (
                        <div className="ad-bulk"><b>Đã chọn {sel.length} hồ sơ</b><span style={{ flex: 1 }} />
                            <button className="ad-btn sm" onClick={() => setStatusFor({ ids: sel, names: `${sel.length} hồ sơ đã chọn` })}>Đổi trạng thái</button>
                            <button className="ad-btn sm" onClick={() => setAssignOpen((v) => !v)}>Giao người phụ trách</button>
                            <button className="ad-btn sm" onClick={() => bulk('priority', 'high', 'Đã đặt ưu tiên')}>Đánh dấu ưu tiên</button>
                            <button className="ad-btn sm" onClick={() => bulk('star', '1', 'Đã đánh dấu quan tâm')}>★ Quan tâm</button>
                            <button className="ad-btn sm" onClick={() => { if (confirm(`Xóa ${sel.length} hồ sơ đã chọn? Không thể khôi phục.`)) bulk('delete', undefined, 'Đã xóa'); }}>Xóa</button>
                            <button className="ad-btn sm" onClick={() => setSel([])}>Bỏ chọn</button>
                            {assignOpen && <div className="ad-row" style={{ width: '100%' }}>{meta?.staff.map((s) => <button key={s} className="ad-btn sm" onClick={() => bulk('assign', s, 'Đã giao hồ sơ')}>{s}</button>)}<button className="ad-btn sm" onClick={() => bulk('assign', '', 'Đã bỏ phụ trách')}>Bỏ phụ trách</button></div>}
                        </div>
                    )}

                    <div className="ad-card" style={{ overflow: 'hidden' }}>
                        <div className="ad-tw"><table className="ad-table">
                            <thead><tr><th style={{ width: 36 }}><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? [] : (list?.items.map((a) => a.id) || []))} /></th><th>Học sinh</th><th>Phụ huynh</th><th>Tổ hợp / Trường</th><th>Trạng thái</th><th>Tiến độ</th><th>Phụ trách</th><th /></tr></thead>
                            <tbody>
                            {loading && !list && Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={8}><Skeleton h={38} /></td></tr>)}
                            {list?.items.map((a) => (
                                <tr key={a.id} className="click" style={{ opacity: loading ? 0.55 : 1 }} onClick={() => setDetail(a.id)}>
                                    <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(a.id)} onChange={() => toggle(a.id)} /></td>
                                    <td><Cell a={a} /></td>
                                    <td>{a.parent_name}<div className="ad-muted ad-small"><a href={`tel:${a.phone}`} onClick={(e) => e.stopPropagation()} style={{ color: 'var(--brand)' }}>{a.phone}</a></div></td>
                                    <td>{a.track}<div className="ad-muted ad-small">{a.middle_school}</div></td>
                                    <td><StatusChip s={a.status} label={a.status_label} />{a.priority !== 'normal' && <div style={{ marginTop: 4 }}><span className={`ad-tag ${PRIO_TAG[a.priority]}`}>{meta?.priorities[a.priority]}</span></div>}</td>
                                    <td className="ad-small">
                                        <div>Giấy tờ {a.docs_count}/{a.docs_total}</div>
                                        {a.score_total != null && <div>Điểm <b>{a.score_total}</b></div>}
                                        {a.interview_at && <div className="ad-tag v">PV {fdt(a.interview_at)}</div>}
                                        {a.tasks_overdue > 0 ? <div className="ad-tag r">{a.tasks_overdue} việc quá hạn</div> : a.tasks_open > 0 ? <div className="ad-tag w">{a.tasks_open} việc</div> : null}
                                        <div className="ad-muted">{a.last_contact_at ? `Liên hệ ${ago(a.last_contact_at)}` : `Đăng ký ${ago(a.created_at)}`}</div>
                                    </td>
                                    <td>{a.assigned_to || <span className="ad-muted">—</span>}</td>
                                    <td className="ad-r" onClick={(e) => e.stopPropagation()}>
                                        <div className="ad-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                                            <button className={`ad-ibtn ${a.is_starred ? 'on' : ''}`} title="Quan tâm" onClick={() => star(a)}><Icon name="star" size={16} /></button>
                                            {canWrite && a.status !== 'enrolled' && a.status !== 'rejected' && <button className="ad-btn sm pri" onClick={() => setEnrollFor(a)}>Nhập học</button>}
                                            {a.student_id && <Link className="ad-btn sm" href={`${STUDENT_FINANCE}/${a.student_id}`}>Tài chính</Link>}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                            {list && list.items.length === 0 && <Empty icon="users" title="Chưa có hồ sơ nào phù hợp" text="Đổi bộ lọc, hoặc thêm hồ sơ mới khi phụ huynh đến trực tiếp." action={canWrite ? <button className="ad-btn pri" onClick={() => setForm({})}>Thêm hồ sơ</button> : undefined} />}
                        </div>
                        {list && <Pager m={list.meta} onPage={setPage} />}
                    </div>
                </>
            )}

            {/* ============================================================ KANBAN */}
            {tab === 'board' && (
                <>
                    <div className="ad-card ad-pad ad-row">
                        <div className="ad-search"><Icon name="search" /><input className="ad-in" placeholder="Lọc nhanh theo tên, mã, số điện thoại…" value={qText} onChange={(e) => setQText(e.target.value)} /></div>
                        <select className="ad-sel" style={{ width: 190 }} value={track} onChange={(e) => setTrack(e.target.value)}><option value="">Mọi tổ hợp</option>{meta?.tracks.map((t) => <option key={t}>{t}</option>)}</select>
                        <select className="ad-sel" style={{ width: 190 }} value={assigned} onChange={(e) => setAssigned(e.target.value)}><option value="">Mọi người phụ trách</option><option value="__none">Chưa giao</option>{meta?.staff.map((t) => <option key={t}>{t}</option>)}</select>
                        <span className="ad-muted ad-small">Kéo thẻ sang cột khác để đổi trạng thái. Kéo vào “Đã nhập học” để xếp lớp.</span>
                    </div>
                    <div className="ad-board">
                        {LANES.map((lane) => {
                            const cards = (board || []).filter((a) => a.status === lane);
                            return (
                                <div key={lane} className={`ad-lane ${over === lane ? 'over' : ''}`}
                                     onDragOver={(e) => { e.preventDefault(); setOver(lane); }} onDragLeave={() => setOver((o) => (o === lane ? null : o))}
                                     onDrop={(e) => { e.preventDefault(); drop(lane, Number(e.dataTransfer.getData('text/plain'))); }}>
                                    <h4><StatusChip s={lane} label={meta?.statuses[lane] || lane} /><b>{cards.length}</b></h4>
                                    {!board && <Skeleton h={90} />}
                                    {cards.map((a) => (
                                        <div key={a.id} className={`ad-kcard ${a.priority}`} draggable={canWrite && !a.student_id} onDragStart={(e) => e.dataTransfer.setData('text/plain', String(a.id))} onClick={() => setDetail(a.id)}>
                                            <div className="ad-between" style={{ gap: 6 }}><b>{a.is_starred && <span style={{ color: '#f59e0b' }}>★ </span>}{a.full_name}</b><span className="ad-muted ad-small">{ago(a.created_at)}</span></div>
                                            <div className="ad-muted ad-small">{a.code} · {a.middle_school}</div>
                                            <div className="ad-row" style={{ gap: 5 }}>
                                                <span className="ad-tag">{a.track === 'Chưa xác định' ? 'Chưa chọn tổ hợp' : a.track}</span>
                                                {a.priority !== 'normal' && <span className={`ad-tag ${PRIO_TAG[a.priority]}`}>{meta?.priorities[a.priority]}</span>}
                                                {a.tasks_overdue > 0 && <span className="ad-tag r">Quá hạn</span>}
                                                {a.interview_at && <span className="ad-tag v">PV {fdate(a.interview_at).slice(0, 5)}</span>}
                                            </div>
                                            <div className="ad-row ad-small ad-muted" style={{ gap: 10 }}><span>Giấy tờ {a.docs_count}/{a.docs_total}</span>{a.score_total != null && <span>Điểm {a.score_total}</span>}{a.class_name && <span>Lớp {a.class_name}</span>}</div>
                                        </div>
                                    ))}
                                    {board && cards.length === 0 && <div className="ad-muted ad-small" style={{ textAlign: 'center', padding: 20 }}>Trống</div>}
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            {/* ============================================================ NHẮC VIỆC */}
            {tab === 'tasks' && (
                <>
                    <div className="ad-seg">{[['open', 'Chưa xong'], ['overdue', 'Quá hạn'], ['today', 'Hôm nay'], ['done', 'Đã xong']].map(([k, l]) => (
                        <button key={k} className={`ad-pill ${scope === k ? 'on' : ''}`} onClick={() => { setScope(k); setTpage(1); }}>{l}{k === 'overdue' && ov?.tasks.overdue ? <b>{ov.tasks.overdue}</b> : k === 'today' && ov?.tasks.due_today ? <b>{ov.tasks.due_today}</b> : null}</button>
                    ))}</div>
                    <div className="ad-card" style={{ overflow: 'hidden' }}>
                        <div className="ad-tw"><table className="ad-table">
                            <thead><tr><th>Việc cần làm</th><th>Hồ sơ</th><th>Hạn</th><th /></tr></thead>
                            <tbody>
                            {!tasks && Array.from({ length: 5 }).map((_, i) => <tr key={i}><td colSpan={4}><Skeleton h={34} /></td></tr>)}
                            {tasks?.items.map((t) => (
                                <tr key={t.id} className="click" onClick={() => setDetail(t.admission_id)}>
                                    <td style={{ opacity: t.done ? 0.6 : 1, textDecoration: t.done ? 'line-through' : 'none' }}><b>{t.title}</b></td>
                                    <td>{t.full_name}<div className="ad-muted ad-small">{t.code} · {t.phone}</div></td>
                                    <td className="ad-num" style={{ color: t.overdue ? 'var(--bad)' : undefined, fontWeight: 700 }}>{fdt(t.due_at)}{!t.done && <div className="ad-small">{until(t.due_at)}</div>}</td>
                                    <td className="ad-r" onClick={(e) => e.stopPropagation()}><div className="ad-row" style={{ justifyContent: 'flex-end' }}>
                                        <a className="ad-btn sm" href={`tel:${t.phone}`}><Icon name="phone" size={14} /> Gọi</a>
                                        {canWrite && (t.done ? <button className="ad-btn sm" onClick={() => doTask(t.id, false)}>Mở lại</button> : <button className="ad-btn sm ok" onClick={() => doTask(t.id, true)}><Icon name="check" size={14} /> Xong</button>)}</div></td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                            {tasks && tasks.items.length === 0 && <Empty icon="check" title="Không có nhắc việc" text="Mở một hồ sơ → thẻ Nhắc việc để đặt lịch gọi lại phụ huynh." />}
                        </div>
                        {tasks && <Pager m={tasks.meta} onPage={setTpage} />}
                    </div>
                </>
            )}

            {tab === 'templates' && <TemplatesPanel canWrite={canWrite} />}

            {/* ============================================================ HỘP THOẠI */}
            {syncOpen && <SyncModal onClose={() => setSyncOpen(false)} onDone={() => { setSyncOpen(false); refresh(); }} />}
            {meta && detail && <Detail id={detail} meta={meta} canWrite={canWrite} onClose={() => setDetail(null)} onChanged={changed} onEdit={(d: AdmDetail) => setForm({ edit: d })} />}
            {meta && form && <AdmFormModal meta={meta} edit={form.edit} onClose={() => setForm(null)} onDone={(id) => { setForm(null); refresh(); if (id && !form.edit) setDetail(id); }} />}
            {meta && statusFor && <StatusModal ids={statusFor.ids} current={statusFor.current} names={statusFor.names} meta={meta} onClose={() => setStatusFor(null)} onDone={() => { setStatusFor(null); refresh(); }} />}
            {meta && enrollFor && <EnrollModal adm={enrollFor} meta={meta} onClose={() => setEnrollFor(null)} onDone={() => { setEnrollFor(null); refresh(); }} />}
        </>
    );
}

export default function AdmissionsPage() {
    return <AdFrame><Page /></AdFrame>;
}