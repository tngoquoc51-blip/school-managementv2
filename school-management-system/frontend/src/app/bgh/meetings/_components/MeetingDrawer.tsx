'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { mt } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { Detail, Options } from '../_lib/types';
import { countdown, dmy, durText, hm, mins, P, PRIO_TONE, STATUS_TONE, tc, where, WD_FULL, ymd } from '../_lib/util';
import { Avatar, Badge, Empty, Icon, Modal, Skel } from './ui';

type Tab = 'info' | 'agenda' | 'people' | 'minutes' | 'actions' | 'log';
interface Props { id: number; opts: Options; tick: number; onClose: () => void; onChanged: () => void; onEdit: (d: Detail) => void }

const esc = (s: string | null | undefined) => (s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

function printMinutes(d: Detail, opts: Options) {
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) return;
    const rows = d.attendees.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.name)}</td><td>${esc(a.position)}</td><td>${esc(opts.attendee_roles[a.role])}</td><td>${esc(opts.attendance[a.attendance])}</td></tr>`).join('');
    const ag = d.agenda.map((a, i) => `<li>${esc(a.title)}${a.presenter ? ` – <i>${esc(a.presenter)}</i>` : ''} (${a.duration_min} phút)</li>`).join('');
    const ac = d.actions.map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.title)}</td><td>${esc(a.assignee_name)}</td><td>${a.due_date ? dmy(a.due_date + 'T00:00:00') : ''}</td></tr>`).join('');
    w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Biên bản ${esc(d.code)}</title><style>
body{font:14px/1.6 "Times New Roman",serif;color:#111;padding:36px 48px}h1{text-align:center;font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px;text-transform:uppercase}
.c{text-align:center;color:#444}table{width:100%;border-collapse:collapse;margin:6px 0}td,th{border:1px solid #666;padding:4px 8px;text-align:left;font-size:13px}pre{white-space:pre-wrap;font:inherit}
.sig{display:flex;justify-content:space-around;margin-top:48px;text-align:center}@media print{body{padding:0}}</style></head><body>
<h1>BIÊN BẢN CUỘC HỌP</h1><p class="c">Số: ${esc(d.code)}</p>
<p><b>Nội dung:</b> ${esc(d.title)}<br><b>Thời gian:</b> ${hm(d.starts_at)} – ${hm(d.ends_at)}, ${WD_FULL[P(d.starts_at).getDay()]} ngày ${dmy(d.starts_at)}<br><b>Địa điểm:</b> ${esc(where(d))}<br><b>Chủ trì:</b> ${esc(d.chair_name)} &nbsp; <b>Thư ký:</b> ${esc(d.secretary_name)}</p>
<h2>I. Thành phần tham dự (${d.attendees.length})</h2><table><tr><th>#</th><th>Họ tên</th><th>Chức vụ</th><th>Vai trò</th><th>Tham dự</th></tr>${rows}</table>
${ag ? `<h2>II. Chương trình</h2><ol>${ag}</ol>` : ''}<h2>III. Nội dung và diễn biến</h2><pre>${esc(d.minutes) || '(chưa ghi)'}</pre>
<h2>IV. Kết luận</h2><pre>${esc(d.conclusion) || '(chưa ghi)'}</pre>${ac ? `<h2>V. Nhiệm vụ giao</h2><table><tr><th>#</th><th>Nhiệm vụ</th><th>Người thực hiện</th><th>Hạn</th></tr>${ac}</table>` : ''}
<div class="sig"><div><b>Thư ký</b><br><i>(Ký, ghi rõ họ tên)</i></div><div><b>Chủ trì</b><br><i>(Ký, ghi rõ họ tên)</i></div></div>
<script>window.onload=()=>setTimeout(()=>window.print(),300)</script></body></html>`);
    w.document.close();
}

function TimeModal({ title, sub, d, ok, askReason, onClose, onSubmit }: { title: string; sub?: string; d: Detail; ok: string; askReason?: boolean; onClose: () => void; onSubmit: (s: string, e: string, reason: string) => Promise<void> }) {
    const [date, setDate] = useState(ymd(P(d.starts_at)));
    const [s, setS] = useState(hm(d.starts_at));
    const [e, setE] = useState(hm(d.ends_at));
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const bad = mins(`${date}T${s}`, `${date}T${e}`) <= 0;
    return (
        <Modal title={title} sub={sub} onClose={onClose} foot={<><button className="mt-btn ghost" onClick={onClose}>Hủy</button>
            <button className="mt-btn" disabled={busy || bad} onClick={async () => { setBusy(true); try { await onSubmit(`${date}T${s}:00`, `${date}T${e}:00`, reason); } finally { setBusy(false); } }}>{ok}</button></>}>
            <div className="mt-fs grid3">
                <label className="mt-fld">Ngày<input type="date" value={date} onChange={(x) => setDate(x.target.value)} /></label>
                <label className="mt-fld">Bắt đầu<input type="time" value={s} onChange={(x) => setS(x.target.value)} /></label>
                <label className="mt-fld">Kết thúc<input type="time" value={e} onChange={(x) => setE(x.target.value)} /></label>
                {askReason && <label className="mt-fld full">Lý do<input value={reason} placeholder="Thông báo kèm cho người dự" onChange={(x) => setReason(x.target.value)} /></label>}
            </div>
            {bad && <div className="mt-alert err"><Icon n="alert" s={16} />Giờ kết thúc phải sau giờ bắt đầu.</div>}
        </Modal>
    );
}

export default function MeetingDrawer({ id, opts, tick, onClose, onChanged, onEdit }: Props) {
    const { toast, ask } = useFeedback();
    const [d, setD] = useState<Detail | null>(null);
    const [tab, setTab] = useState<Tab>('info');
    const [err, setErr] = useState<string | null>(null);
    const [time, setTime] = useState<null | 'reschedule' | 'duplicate'>(null);
    const [now, setNow] = useState(new Date());
    const [minutes, setMinutes] = useState('');
    const [concl, setConcl] = useState('');
    const [ag, setAg] = useState({ title: '', presenter: '', duration_min: 15 });
    const [ac, setAc] = useState({ title: '', assignee: '', due_date: '', priority: 'normal' });
    const [pe, setPe] = useState({ staff: '', guest: '' });
    const [note, setNote] = useState('');

    const load = useCallback(async () => {
        try { const r = await mt.show(id); setD(r); setErr(null); setMinutes((c) => (c === '' ? r.minutes ?? '' : c)); setConcl((c) => (c === '' ? r.conclusion ?? '' : c)); }
        catch (e: any) { setErr(e.message); }
    }, [id]);
    useEffect(() => { setD(null); setTab('info'); setMinutes(''); setConcl(''); }, [id]);
    useEffect(() => { load(); }, [load, tick]);
    useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
    useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !time) onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose, time]);

    const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
        try { await fn(); if (okMsg) toast({ tone: 'success', title: okMsg }); await load(); onChanged(); return true; }
        catch (e: any) { toast({ tone: 'error', title: 'Không thực hiện được', text: e.message }); return false; }
    };

    const move = async (to: string) => {
        if (!d) return;
        let note: string | undefined;
        if (to === 'cancelled' || to === 'postponed') {
            const r = await ask({ title: to === 'cancelled' ? 'Hủy cuộc họp này?' : 'Hoãn cuộc họp này?', text: 'Hệ thống sẽ gửi thông báo cho người dự.', tone: 'danger', ok: to === 'cancelled' ? 'Hủy họp' : 'Hoãn họp', reason: { label: 'Lý do', required: true, placeholder: 'VD: Trùng lịch với đoàn kiểm tra của Sở' } });
            if (r === null) return;
            note = r;
        }
        const okMove = await run(() => mt.transition(d.id, to, note), to === 'ongoing' ? 'Đã bắt đầu cuộc họp' : to === 'completed' ? 'Đã kết thúc cuộc họp' : 'Đã cập nhật trạng thái');
        if (okMove && to === 'completed' && !d.has_minutes) { setTab('minutes'); toast({ tone: 'info', title: 'Nhớ ghi biên bản', text: 'Cuộc họp đã kết thúc nhưng chưa có biên bản.' }); }
    };

    const remove = async () => {
        if (!d) return;
        if ((await ask({ title: `Xóa cuộc họp ${d.code}?`, text: 'Cuộc họp sẽ bị gỡ khỏi lịch. Thao tác này không thể hoàn tác trên giao diện.', tone: 'danger', ok: 'Xóa' })) === null) return;
        if (await run(() => mt.remove(d.id), 'Đã xóa cuộc họp')) onClose();
    };

    const notify = async () => {
        if (!d) return;
        if ((await ask({ title: 'Gửi thông báo mời họp?', text: `Gửi vào Trung tâm thông báo cho ${d.attendee_count} người dự.`, ok: 'Gửi thông báo' })) === null) return;
        run(() => mt.notify(d.id), 'Đã gửi thông báo');
    };

    const cd = d ? countdown(d, now) : null;
    const closed = d ? ['completed', 'cancelled'].includes(d.status) : false;
    const TABS: [Tab, string, string, number?][] = d ? [['info', 'Tổng quan', 'info'], ['agenda', 'Chương trình', 'list', d.agenda.length], ['people', 'Người dự', 'users', d.attendees.length], ['minutes', 'Biên bản', 'doc'], ['actions', 'Nhiệm vụ', 'task', d.actions.filter((a) => a.status !== 'done').length], ['log', 'Nhật ký', 'history']] : [];

    return (
        <div className="mt-veil right" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <aside className="mt-drawer" style={{ ['--c' as string]: d ? tc(d.type) : '#0284c7' }} role="dialog" aria-modal="true">
                {err && <div className="mt-pad"><div className="mt-alert err"><Icon n="alert" s={17} />{err}</div><button className="mt-btn ghost" onClick={onClose}>Đóng</button></div>}
                {!d && !err && <div className="mt-pad"><Skel rows={5} h={70} /></div>}
                {d && <>
                    <header className="mt-dr-head">
                        <div className="mt-dr-top">
                            <span className="mt-code">{d.code}</span>
                            <Badge tone={STATUS_TONE[d.status]} dot={d.status === 'ongoing'}>{opts.statuses[d.status]}</Badge>
                            {d.status === 'scheduled' && cd && <Badge tone={cd.tone}>{cd.text}</Badge>}
                            <button className="mt-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button>
                        </div>
                        <h2>{d.title}</h2>
                        <div className="mt-dr-meta">
                            <span><Icon n="cal" s={15} />{WD_FULL[P(d.starts_at).getDay()]}, {dmy(d.starts_at)}</span>
                            <span><Icon n="clock" s={15} />{hm(d.starts_at)} – {hm(d.ends_at)} ({durText(mins(d.starts_at, d.ends_at))})</span>
                            <span><Icon n={d.mode === 'online' ? 'video' : 'pin'} s={15} />{where(d)}</span>
                        </div>
                        <div className="mt-dr-btns">
                            {d.allowed.includes('ongoing') && <button className="mt-btn ok" onClick={() => move('ongoing')}><Icon n="play" s={15} />Bắt đầu họp</button>}
                            {d.allowed.includes('completed') && <button className="mt-btn ok" onClick={() => move('completed')}><Icon n="check" s={15} />Kết thúc họp</button>}
                            {d.status === 'scheduled' && <button className="mt-btn ghost" onClick={() => setTime('reschedule')}><Icon n="clock" s={15} />Dời lịch</button>}
                            {d.status === 'postponed' && <button className="mt-btn" onClick={() => setTime('reschedule')}><Icon n="repeat" s={15} />Lên lịch lại</button>}
                            {d.allowed.includes('postponed') && <button className="mt-btn ghost" onClick={() => move('postponed')}><Icon n="pause" s={15} />Hoãn</button>}
                            {d.status === 'cancelled' && <button className="mt-btn ghost" onClick={() => move('scheduled')}><Icon n="undo" s={15} />Mở lại</button>}
                            {d.allowed.includes('cancelled') && <button className="mt-btn danger" onClick={() => move('cancelled')}><Icon n="stop" s={14} />Hủy họp</button>}
                            <span className="mt-sp" />
                            {!closed && <button className="mt-ibtn" title="Sửa" onClick={() => onEdit(d)}><Icon n="edit" s={17} /></button>}
                            <button className="mt-ibtn" title="Nhân bản sang ngày khác" onClick={() => setTime('duplicate')}><Icon n="copy" s={17} /></button>
                            {!closed && <button className="mt-ibtn" title="Gửi thông báo mời họp" onClick={notify}><Icon n="bell" s={17} /></button>}
                            <button className="mt-ibtn" title="In biên bản" onClick={() => printMinutes(d, opts)}><Icon n="printer" s={17} /></button>
                            <button className="mt-ibtn red" title="Xóa" onClick={remove}><Icon n="trash" s={17} /></button>
                        </div>
                    </header>

                    <nav className="mt-tabs" role="tablist">
                        {TABS.map(([k, l, ic, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Icon n={ic} s={15} />{l}{n ? <em>{n}</em> : null}</button>)}
                    </nav>

                    <div className="mt-dr-body">
                        {tab === 'info' && <>
                            {d.cancel_reason && ['cancelled', 'postponed'].includes(d.status) && <div className="mt-alert warn"><Icon n="alert" s={17} /><div><b>{d.status === 'cancelled' ? 'Lý do hủy' : 'Lý do hoãn'}</b><p>{d.cancel_reason}</p></div></div>}
                            <dl className="mt-dl">
                                <div><dt>Loại cuộc họp</dt><dd><i className="mt-tdot" style={{ background: tc(d.type) }} />{opts.types[d.type]}</dd></div>
                                <div><dt>Mức ưu tiên</dt><dd><Badge tone={PRIO_TONE[d.priority]}>{opts.priorities[d.priority]}</Badge></dd></div>
                                <div><dt>Chủ trì</dt><dd>{d.chair_name || '—'}</dd></div>
                                <div><dt>Thư ký</dt><dd>{d.secretary_name || '—'}</dd></div>
                                <div><dt>Hình thức</dt><dd>{opts.modes[d.mode]}</dd></div>
                                <div><dt>Tổ / bộ phận</dt><dd>{d.department || 'Toàn trường'}</dd></div>
                                <div><dt>Nhắc trước</dt><dd>{d.remind_minutes ? `${d.remind_minutes} phút` : 'Không nhắc'}</dd></div>
                                <div><dt>Lặp lịch</dt><dd>{d.recurrence === 'none' ? 'Không lặp' : `${opts.recurrences[d.recurrence]} (${d.series_total} buổi)`}</dd></div>
                                <div><dt>Người tổ chức</dt><dd>{d.organizer_name || '—'}</dd></div>
                                <div><dt>Biên bản</dt><dd>{d.minutes_status === 'final' ? 'Đã chốt' : d.minutes_status === 'draft' ? 'Bản nháp' : 'Chưa có'}</dd></div>
                            </dl>
                            {d.online_url && <a className="mt-join" href={d.online_url} target="_blank" rel="noreferrer"><Icon n="video" s={18} />Tham gia họp trực tuyến<small>{d.online_url}</small></a>}
                            {d.plan && <Link className="mt-join alt" href="/bgh/plans"><Icon n="target" s={18} />Kế hoạch liên quan: {d.plan.code} · {d.plan.title}</Link>}
                            <h5 className="mt-h5">Mô tả</h5>
                            <p className="mt-p">{d.description || <em>Chưa có mô tả.</em>}</p>
                            <div className="mt-stats3">
                                <div><b>{d.attendee_count}</b><span>Người dự</span></div><div><b>{d.accepted_count}</b><span>Đã xác nhận</span></div><div><b>{d.present_count}</b><span>Có mặt</span></div><div><b>{d.action_open}</b><span>Việc chưa xong</span></div>
                            </div>
                        </>}

                        {tab === 'agenda' && <>
                            {d.agenda.length === 0 ? <Empty icon="list" title="Chưa có chương trình" text="Thêm nội dung bên dưới hoặc dùng mẫu khi chỉnh sửa." /> : (
                                <ol className="mt-agenda">
                                    {d.agenda.map((a) => (
                                        <li key={a.id} className={a.status === 'done' ? 'done' : ''}>
                                            <button className="mt-tick" onClick={() => run(() => mt.updateAgenda(a.id, { status: a.status === 'done' ? 'todo' : 'done' }))} aria-label="Đã bàn xong">{a.status === 'done' && <Icon n="check" s={14} />}</button>
                                            <div><b>{a.title}</b><small>{a.presenter ? `${a.presenter} · ` : ''}{a.duration_min} phút</small></div>
                                            <button className="mt-x sm" onClick={() => run(() => mt.deleteAgenda(a.id))} aria-label="Xóa"><Icon n="x" s={14} /></button>
                                        </li>
                                    ))}
                                    <li className="sum"><span>Tổng thời lượng dự kiến</span><b>{durText(d.agenda_minutes)}</b></li>
                                </ol>
                            )}
                            <form className="mt-add" onSubmit={async (e) => { e.preventDefault(); if (!ag.title.trim()) return; if (await run(() => mt.addAgenda(d.id, ag))) setAg({ title: '', presenter: '', duration_min: 15 }); }}>
                                <input value={ag.title} placeholder="Nội dung mới…" onChange={(e) => setAg({ ...ag, title: e.target.value })} />
                                <input value={ag.presenter} placeholder="Người trình bày" list="mt-dr-names" onChange={(e) => setAg({ ...ag, presenter: e.target.value })} />
                                <input type="number" min={1} value={ag.duration_min} onChange={(e) => setAg({ ...ag, duration_min: Number(e.target.value) })} aria-label="Phút" />
                                <button className="mt-btn" type="submit"><Icon n="plus" s={15} />Thêm</button>
                            </form>
                        </>}

                        {tab === 'people' && <>
                            <div className="mt-people-bar">
                                <Badge tone="ok">{d.attendees.filter((a) => a.rsvp === 'accepted').length} xác nhận</Badge><Badge tone="err">{d.attendees.filter((a) => a.rsvp === 'declined').length} xin vắng</Badge><Badge tone="mut">{d.attendees.filter((a) => a.rsvp === 'pending').length} chưa phản hồi</Badge>
                                <span className="mt-sp" />
                                <button className="mt-btn ghost sm" disabled={!d.attendees.length} onClick={() => run(() => mt.attendance(d.id, { all: 'present' }), 'Đã điểm danh tất cả có mặt')}><Icon n="check" s={14} />Điểm danh tất cả có mặt</button>
                            </div>
                            {d.attendees.length === 0 ? <Empty icon="users" title="Chưa có người dự" /> : (
                                <div className="mt-att">
                                    {d.attendees.map((a) => (
                                        <div key={a.id} className="mt-att-row">
                                            <Avatar name={a.name} size={34} />
                                            <div className="mt-att-n"><b>{a.name}</b><small>{a.position || ''}</small></div>
                                            <select className="mt-sel" value={a.role} onChange={(e) => run(() => mt.updateAttendee(a.id, { role: e.target.value }))}>{Object.entries(opts.attendee_roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                                            <select className="mt-sel" value={a.rsvp} onChange={(e) => run(() => mt.updateAttendee(a.id, { rsvp: e.target.value }))}>{Object.entries(opts.rsvp).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                                            <div className="mt-seg sm">{(['present', 'late', 'absent'] as const).map((k) => <button key={k} className={`${a.attendance === k ? 'on' : ''} ${k}`} onClick={() => run(() => mt.updateAttendee(a.id, { attendance: a.attendance === k ? 'unknown' : k }))}>{opts.attendance[k]}</button>)}</div>
                                            <button className="mt-x sm" onClick={() => run(() => mt.deleteAttendee(a.id))} aria-label="Bỏ người dự"><Icon n="x" s={14} /></button>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className="mt-add">
                                <select value={pe.staff} onChange={(e) => setPe({ ...pe, staff: e.target.value })}><option value="">+ Thêm nhân sự…</option>{opts.staff.filter((s) => !d.attendees.some((a) => a.staff_id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name} · {s.role_label}</option>)}</select>
                                <button className="mt-btn ghost" disabled={!pe.staff} onClick={async () => { const s = opts.staff.find((x) => x.id === Number(pe.staff)); if (s && await run(() => mt.addAttendee(d.id, { staff_id: s.id, name: s.name, position: s.role_label, role: 'member' }))) setPe({ ...pe, staff: '' }); }}>Thêm</button>
                                <input value={pe.guest} placeholder="Khách mời (tên)" onChange={(e) => setPe({ ...pe, guest: e.target.value })} />
                                <button className="mt-btn ghost" disabled={!pe.guest.trim()} onClick={async () => { if (await run(() => mt.addAttendee(d.id, { name: pe.guest.trim(), position: 'Khách mời', role: 'guest' }))) setPe({ ...pe, guest: '' }); }}>Thêm khách</button>
                            </div>
                        </>}

                        {tab === 'minutes' && <>
                            <div className="mt-min-head"><Badge tone={d.minutes_status === 'final' ? 'ok' : d.minutes_status === 'draft' ? 'warn' : 'mut'}>{d.minutes_status === 'final' ? 'Đã chốt' : d.minutes_status === 'draft' ? 'Bản nháp' : 'Chưa có biên bản'}</Badge>
                                <button className="mt-btn ghost sm" onClick={() => printMinutes(d, opts)}><Icon n="printer" s={14} />In biên bản</button></div>
                            <label className="mt-fld">Nội dung & diễn biến cuộc họp
                                <textarea rows={11} value={minutes} disabled={d.minutes_status === 'final'} placeholder={'1. Khai mạc…\n2. Ý kiến thảo luận…\n3. …'} onChange={(e) => setMinutes(e.target.value)} />
                            </label>
                            <label className="mt-fld">Kết luận của chủ trì
                                <textarea rows={4} value={concl} disabled={d.minutes_status === 'final'} placeholder="Các kết luận, quyết định cuối cùng" onChange={(e) => setConcl(e.target.value)} />
                            </label>
                            <div className="mt-min-btns">
                                {d.minutes_status === 'final'
                                    ? <button className="mt-btn ghost" onClick={() => run(() => mt.saveMinutes(d.id, { minutes_status: 'draft' }), 'Đã mở lại biên bản để chỉnh sửa')}><Icon n="undo" s={15} />Mở lại để sửa</button>
                                    : <><button className="mt-btn ghost" onClick={() => run(() => mt.saveMinutes(d.id, { minutes, conclusion: concl, minutes_status: 'draft' }), 'Đã lưu bản nháp')}>Lưu nháp</button>
                                        <button className="mt-btn ok" disabled={!minutes.trim()} onClick={() => run(() => mt.saveMinutes(d.id, { minutes, conclusion: concl, minutes_status: 'final' }), 'Đã chốt biên bản')}><Icon n="check" s={15} />Chốt biên bản</button></>}
                            </div>
                        </>}

                        {tab === 'actions' && <>
                            {d.actions.length === 0 ? <Empty icon="task" title="Chưa có nhiệm vụ" text="Giao việc sau họp để theo dõi tiến độ và hạn hoàn thành." /> : (
                                <div className="mt-act-list in">
                                    {d.actions.map((a) => {
                                        const late = a.status !== 'done' && a.due_date && P(a.due_date + 'T00:00:00') < new Date(new Date().toDateString());
                                        return (
                                            <div key={a.id} className={`mt-act${a.status === 'done' ? ' done' : ''}${late ? ' late' : ''}`}>
                                                <button className="mt-tick" onClick={() => run(() => mt.updateAction(a.id, { status: a.status === 'done' ? 'todo' : 'done' }))} aria-label="Hoàn thành">{a.status === 'done' && <Icon n="check" s={14} />}</button>
                                                <div className="mt-act-main"><b>{a.title}</b><small>{a.assignee_name || 'Chưa giao'}{a.due_date ? ` · hạn ${dmy(a.due_date + 'T00:00:00')}` : ''}{late ? ' · QUÁ HẠN' : ''}</small></div>
                                                <select className="mt-sel" value={a.status} onChange={(e) => run(() => mt.updateAction(a.id, { status: e.target.value }))}>{Object.entries(opts.action_statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                                                <button className="mt-x sm" onClick={() => run(() => mt.deleteAction(a.id))} aria-label="Xóa"><Icon n="x" s={14} /></button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                            <form className="mt-add wrap" onSubmit={async (e) => {
                                e.preventDefault(); if (!ac.title.trim()) return;
                                const s = opts.staff.find((x) => String(x.id) === ac.assignee);
                                const ok = await run(() => mt.addAction(d.id, { title: ac.title.trim(), assignee_id: s?.id ?? null, assignee_name: s?.name ?? (ac.assignee || null), due_date: ac.due_date || null, priority: ac.priority }), 'Đã giao nhiệm vụ');
                                if (ok) setAc({ title: '', assignee: '', due_date: '', priority: 'normal' });
                            }}>
                                <input className="grow" value={ac.title} placeholder="Nhiệm vụ cần giao…" onChange={(e) => setAc({ ...ac, title: e.target.value })} />
                                <select value={ac.assignee} onChange={(e) => setAc({ ...ac, assignee: e.target.value })}><option value="">Người thực hiện…</option>{opts.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                                <input type="date" value={ac.due_date} onChange={(e) => setAc({ ...ac, due_date: e.target.value })} aria-label="Hạn" />
                                <select value={ac.priority} onChange={(e) => setAc({ ...ac, priority: e.target.value })}>{Object.entries(opts.priorities).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                                <button className="mt-btn" type="submit"><Icon n="plus" s={15} />Giao việc</button>
                            </form>
                        </>}

                        {tab === 'log' && <>
                            <form className="mt-add" onSubmit={async (e) => { e.preventDefault(); if (!note.trim()) return; if (await run(() => mt.note(d.id, note.trim()))) setNote(''); }}>
                                <input value={note} placeholder="Ghi chú nội bộ (hiện trong nhật ký)…" maxLength={500} onChange={(e) => setNote(e.target.value)} /><button className="mt-btn" type="submit"><Icon n="send" s={15} />Ghi</button>
                            </form>
                            <ul className="mt-feed big">
                                {d.activities.map((a) => (
                                    <li key={a.id}><Avatar name={a.user_name || 'HT'} size={28} /><div><span>{a.message}</span><small>{a.user_name} · {dmy(P(a.created_at.replace(' ', 'T')))} {hm(P(a.created_at.replace(' ', 'T')))}</small></div></li>
                                ))}
                            </ul>
                        </>}
                    </div>
                    <datalist id="mt-dr-names">{opts.staff.map((s) => <option key={s.id} value={s.name} />)}</datalist>
                </>}

                {d && time && (
                    <TimeModal d={d} title={time === 'reschedule' ? 'Dời lịch cuộc họp' : 'Nhân bản cuộc họp'} sub={time === 'reschedule' ? 'Người dự sẽ nhận thông báo và phải xác nhận lại.' : 'Tạo bản sao (giữ người dự + chương trình) vào ngày mới.'}
                               ok={time === 'reschedule' ? 'Dời lịch' : 'Nhân bản'} askReason={time === 'reschedule'} onClose={() => setTime(null)}
                               onSubmit={async (s, e, reason) => {
                                   if (time === 'reschedule') { if (await run(() => mt.reschedule(d.id, { starts_at: s, ends_at: e, reason: reason || null }), 'Đã dời lịch')) setTime(null); }
                                   else { try { const r: any = await mt.duplicate(d.id, s); toast({ tone: 'success', title: 'Đã nhân bản cuộc họp' }); setTime(null); onChanged(); if (r?.data?.id) onClose(); } catch (x: any) { toast({ tone: 'error', title: 'Không nhân bản được', text: x.message }); } }
                               }} />
                )}
            </aside>
        </div>
    );
}