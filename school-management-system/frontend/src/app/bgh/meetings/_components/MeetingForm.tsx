'use client';

import { useEffect, useMemo, useState } from 'react';
import { mt } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { Conflicts, Detail, FormAgenda, FormAttendee, FormState, Options } from '../_lib/types';
import { dmy, hm, mins, P, tc, toInput, ymd } from '../_lib/util';
import { Avatar, Icon, Modal } from './ui';

const REMIND = [[0, 'Không nhắc'], [15, '15 phút'], [30, '30 phút'], [60, '1 giờ'], [120, '2 giờ'], [1440, '1 ngày']] as const;
const DURS = [30, 45, 60, 90, 120, 180];

export function blankForm(prefill: Partial<FormState> = {}): FormState {
    const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(Math.min(Math.max(d.getHours() + 1, 7), 19));
    const e = new Date(d); e.setHours(e.getHours() + 1);
    return {
        title: '', type: 'bgh', priority: 'normal', mode: 'offline', date: ymd(d), start: hm(d), end: hm(e), location: '', room_id: '', online_url: '', department: '', plan_id: '',
        chair_name: '', secretary_name: '', description: '', remind_minutes: 30, recurrence: 'none', repeat_count: 4, notify: true, attendees: [], agenda: [], ...prefill,
    };
}

export function formFromDetail(d: Detail): FormState {
    return {
        title: d.title, type: d.type, priority: d.priority, mode: d.mode, date: ymd(P(d.starts_at)), start: hm(d.starts_at), end: hm(d.ends_at), location: d.location ?? '',
        room_id: d.room_id ? String(d.room_id) : '', online_url: d.online_url ?? '', department: d.department ?? '', plan_id: d.plan_id ? String(d.plan_id) : '',
        chair_name: d.chair_name ?? '', secretary_name: d.secretary_name ?? '', description: d.description ?? '', remind_minutes: d.remind_minutes, recurrence: 'none', repeat_count: 4, notify: false,
        attendees: d.attendees.map((a) => ({ staff_id: a.staff_id, name: a.name, position: a.position, role: a.role })),
        agenda: d.agenda.map((a) => ({ title: a.title, presenter: a.presenter ?? '', duration_min: a.duration_min, note: a.note ?? '', status: a.status })),
    };
}

interface Props { opts: Options; initial?: Detail | null; prefill?: Partial<FormState>; onClose: () => void; onSaved: (id: number) => void }

export default function MeetingForm({ opts, initial, prefill, onClose, onSaved }: Props) {
    const { toast } = useFeedback();
    const edit = !!initial;
    const [f, setF] = useState<FormState>(() => (initial ? formFromDetail(initial) : blankForm(prefill)));
    const [busy, setBusy] = useState(false);
    const [q, setQ] = useState('');
    const [guest, setGuest] = useState('');
    const [cf, setCf] = useState<Conflicts | null>(null);
    const [force, setForce] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

    const length = f.start && f.end ? mins(`${f.date}T${f.start}`, `${f.date}T${f.end}`) : 0;
    const agendaMin = f.agenda.reduce((a, b) => a + (Number(b.duration_min) || 0), 0);
    const staffKey = f.attendees.map((a) => a.staff_id ?? '').join(',');

    /* kiểm tra trùng phòng / trùng người dự (debounce) */
    useEffect(() => {
        setCf(null); setForce(false);
        if (!f.date || !f.start || !f.end || length <= 0) return;
        const t = setTimeout(() => {
            mt.conflicts({ starts_at: `${f.date}T${f.start}:00`, ends_at: `${f.date}T${f.end}:00`, room_id: f.room_id ? Number(f.room_id) : null, attendees: f.attendees.filter((a) => a.staff_id).map((a) => ({ staff_id: a.staff_id })), exclude_id: initial?.id ?? null })
                .then(setCf).catch(() => setCf(null));
        }, 450);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [f.date, f.start, f.end, f.room_id, staffKey, initial?.id]);

    const setDuration = (m: number) => {
        const [h, mi] = f.start.split(':').map(Number);
        const e = new Date(2000, 0, 1, h, mi + m);
        set('end', `${String(e.getHours()).padStart(2, '0')}:${String(e.getMinutes()).padStart(2, '0')}`);
    };
    const onStart = (v: string) => {
        const keep = length > 0 ? length : 60;
        const [h, mi] = v.split(':').map(Number);
        const e = new Date(2000, 0, 1, h, mi + keep);
        setF((s) => ({ ...s, start: v, end: `${String(e.getHours()).padStart(2, '0')}:${String(e.getMinutes()).padStart(2, '0')}` }));
    };

    const addStaff = (id: number) => {
        const s = opts.staff.find((x) => x.id === id);
        if (!s || f.attendees.some((a) => a.staff_id === id)) return;
        set('attendees', [...f.attendees, { staff_id: s.id, name: s.name, position: s.role_label, role: f.attendees.length === 0 ? 'chair' : 'member' }]);
        setQ('');
    };
    const addBgh = () => {
        const add = opts.staff.filter((s) => ['principal', 'vice_principal'].includes(s.role) && !f.attendees.some((a) => a.staff_id === s.id))
            .map<FormAttendee>((s, i) => ({ staff_id: s.id, name: s.name, position: s.role_label, role: f.attendees.length + i === 0 ? 'chair' : 'member' }));
        if (!add.length) return toast({ tone: 'info', title: 'Đã có đủ Ban Giám hiệu trong danh sách' });
        set('attendees', [...f.attendees, ...add]);
    };
    const addGuest = () => {
        const n = guest.trim();
        if (!n) return;
        set('attendees', [...f.attendees, { staff_id: null, name: n, position: 'Khách mời', role: 'guest' }]);
        setGuest('');
    };
    const hits = useMemo(() => {
        const k = q.trim().toLowerCase();
        return opts.staff.filter((s) => !f.attendees.some((a) => a.staff_id === s.id) && (!k || s.name.toLowerCase().includes(k) || s.role_label.toLowerCase().includes(k))).slice(0, 8);
    }, [q, opts.staff, f.attendees]);

    const useTemplate = () => {
        const tpl = opts.agenda_templates[f.type] ?? [];
        if (!tpl.length) return;
        set('agenda', tpl.map(([title, d]) => ({ title, presenter: '', duration_min: d })));
    };
    const setAg = (i: number, p: Partial<FormAgenda>) => set('agenda', f.agenda.map((a, k) => (k === i ? { ...a, ...p } : a)));

    const submit = async () => {
        setErr(null);
        if (!f.title.trim()) return setErr('Vui lòng nhập nội dung / tên cuộc họp.');
        if (length <= 0) return setErr('Giờ kết thúc phải sau giờ bắt đầu.');
        if (f.mode !== 'online' && !f.room_id && !f.location.trim()) return setErr('Chọn phòng họp hoặc nhập địa điểm.');
        if (f.mode !== 'offline' && !f.online_url.trim()) return setErr('Nhập đường dẫn họp trực tuyến.');
        if (cf?.has && !force) return setErr('Lịch đang bị trùng – hãy đổi giờ/phòng hoặc tích "Vẫn lưu dù trùng lịch".');
        setBusy(true);
        const body: Record<string, unknown> = {
            title: f.title.trim(), type: f.type, priority: f.priority, mode: f.mode, starts_at: `${f.date}T${f.start}:00`, ends_at: `${f.date}T${f.end}:00`,
            location: f.location.trim() || null, room_id: f.room_id ? Number(f.room_id) : null, online_url: f.online_url.trim() || null, department: f.department || null,
            plan_id: f.plan_id ? Number(f.plan_id) : null, chair_name: f.chair_name.trim() || null, secretary_name: f.secretary_name.trim() || null,
            description: f.description.trim() || null, remind_minutes: f.remind_minutes, attendees: f.attendees, agenda: f.agenda.filter((a) => a.title.trim()), force,
        };
        try {
            if (edit && initial) {
                await mt.update(initial.id, body);
                toast({ tone: 'success', title: 'Đã lưu thay đổi', text: f.title });
                onSaved(initial.id);
            } else {
                Object.assign(body, { recurrence: f.recurrence, repeat_count: f.recurrence === 'none' ? null : f.repeat_count, notify: f.notify });
                const r = await mt.create(body);
                toast({ tone: 'success', title: r.message || 'Đã tạo cuộc họp', text: f.notify ? 'Đã gửi thông báo mời họp.' : undefined });
                onSaved(r.data.id);
            }
        } catch (e: any) {
            setErr(e.message);
            toast({ tone: 'error', title: 'Không lưu được', text: e.message });
        } finally { setBusy(false); }
    };

    return (
        <Modal wide title={edit ? 'Chỉnh sửa cuộc họp' : 'Tạo cuộc họp / lịch công tác'} sub={edit ? initial?.code : 'Điền thông tin, hệ thống tự kiểm tra trùng phòng và trùng lịch người dự.'} onClose={onClose}
               foot={<>
                   <span className="mt-foot-note">{length > 0 ? `Thời lượng ${length} phút` : ''}</span>
                   <button className="mt-btn ghost" onClick={onClose}>Hủy</button>
                   <button className="mt-btn" disabled={busy} onClick={submit}>{busy ? 'Đang lưu…' : edit ? 'Lưu thay đổi' : 'Tạo cuộc họp'}</button>
               </>}>
            {err && <div className="mt-alert err"><Icon n="alert" s={17} />{err}</div>}

            <fieldset className="mt-fs"><legend>1 · Thông tin chung</legend>
                <label className="mt-fld full">Nội dung / tên cuộc họp<em>*</em><input autoFocus value={f.title} maxLength={255} placeholder="VD: Họp Hội đồng sư phạm tháng 12" onChange={(e) => set('title', e.target.value)} /></label>
                <div className="mt-fld full">Loại cuộc họp
                    <div className="mt-types">{Object.entries(opts.types).map(([k, v]) => (
                        <button type="button" key={k} className={f.type === k ? 'on' : ''} style={{ ['--c' as string]: tc(k) }} onClick={() => set('type', k)}><i />{v}</button>
                    ))}</div>
                </div>
                <label className="mt-fld">Mức ưu tiên<select value={f.priority} onChange={(e) => set('priority', e.target.value)}>{Object.entries(opts.priorities).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="mt-fld">Hình thức<select value={f.mode} onChange={(e) => set('mode', e.target.value)}>{Object.entries(opts.modes).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="mt-fld">Tổ / bộ phận liên quan<select value={f.department} onChange={(e) => set('department', e.target.value)}><option value="">— Toàn trường —</option>{opts.departments.map((d) => <option key={d}>{d}</option>)}</select></label>
                <label className="mt-fld">Liên kết kế hoạch<select value={f.plan_id} onChange={(e) => set('plan_id', e.target.value)}><option value="">— Không liên kết —</option>{opts.plans.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.title}</option>)}</select></label>
            </fieldset>

            <fieldset className="mt-fs"><legend>2 · Thời gian & địa điểm</legend>
                <label className="mt-fld">Ngày<em>*</em><input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} /></label>
                <label className="mt-fld">Bắt đầu<em>*</em><input type="time" value={f.start} onChange={(e) => onStart(e.target.value)} /></label>
                <label className="mt-fld">Kết thúc<em>*</em><input type="time" value={f.end} onChange={(e) => set('end', e.target.value)} /></label>
                <div className="mt-fld">Thời lượng nhanh<div className="mt-pills">{DURS.map((m) => <button type="button" key={m} className={length === m ? 'on' : ''} onClick={() => setDuration(m)}>{m >= 60 ? `${m / 60}h` : `${m}p`}</button>)}</div></div>
                {f.mode !== 'online' && <>
                    <label className="mt-fld">Phòng họp<select value={f.room_id} onChange={(e) => set('room_id', e.target.value)}><option value="">— Chọn phòng —</option>{opts.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}{r.building ? ` (${r.building})` : ''}{r.capacity ? ` · ${r.capacity} chỗ` : ''}</option>)}</select></label>
                    <label className="mt-fld">Hoặc địa điểm khác<input value={f.location} placeholder="VD: Hội trường A, UBND phường…" onChange={(e) => set('location', e.target.value)} /></label>
                </>}
                {f.mode !== 'offline' && <label className="mt-fld full">Đường dẫn họp trực tuyến<input value={f.online_url} placeholder="https://meet.google.com/…" onChange={(e) => set('online_url', e.target.value)} /></label>}
                {!edit && <>
                    <label className="mt-fld">Lặp lịch<select value={f.recurrence} onChange={(e) => set('recurrence', e.target.value)}>{Object.entries(opts.recurrences).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                    {f.recurrence !== 'none' && <label className="mt-fld">Số lần lặp<input type="number" min={2} max={26} value={f.repeat_count} onChange={(e) => set('repeat_count', Math.max(2, Math.min(26, Number(e.target.value) || 2)))} /></label>}
                </>}
                <label className="mt-fld">Nhắc trước<select value={f.remind_minutes} onChange={(e) => set('remind_minutes', Number(e.target.value))}>{REMIND.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                {cf?.has && (
                    <div className="mt-alert warn full">
                        <Icon n="alert" s={17} />
                        <div>
                            <b>Phát hiện trùng lịch</b>
                            {cf.room.map((r) => <p key={'r' + r.id}>Phòng “{r.room_name}” đang có: {r.title} ({hm(r.starts_at)}–{hm(r.ends_at)}, {dmy(r.starts_at)})</p>)}
                            {Array.from(new Set(cf.people.map((p) => p.name))).slice(0, 4).map((n) => <p key={n}>{n} bận họp: {cf.people.find((p) => p.name === n)?.title}</p>)}
                            <label className="mt-check"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />Vẫn lưu dù trùng lịch</label>
                        </div>
                    </div>
                )}
            </fieldset>

            <fieldset className="mt-fs"><legend>3 · Thành phần tham dự <small>({f.attendees.length} người)</small></legend>
                <label className="mt-fld">Chủ trì<input list="mt-names" value={f.chair_name} onChange={(e) => set('chair_name', e.target.value)} placeholder="VD: Hiệu trưởng" /></label>
                <label className="mt-fld">Thư ký<input list="mt-names" value={f.secretary_name} onChange={(e) => set('secretary_name', e.target.value)} /></label>
                <datalist id="mt-names">{opts.staff.map((s) => <option key={s.id} value={s.name} />)}</datalist>
                <div className="mt-fld full">Thêm người dự
                    <div className="mt-pick">
                        <div className="mt-pick-in"><Icon n="search" s={16} /><input value={q} placeholder="Tìm theo tên hoặc chức vụ…" onChange={(e) => setQ(e.target.value)} /><button type="button" className="mt-btn ghost sm" onClick={addBgh}><Icon n="users" s={14} />Cả BGH</button></div>
                        {(q || hits.length > 0) && <div className="mt-pick-list">{hits.length ? hits.map((s) => <button type="button" key={s.id} onClick={() => addStaff(s.id)}><Avatar name={s.name} size={24} /><span>{s.name}</span><small>{s.role_label}</small></button>) : <p>Không có nhân sự phù hợp.</p>}</div>}
                    </div>
                    <div className="mt-pick-in guest"><Icon n="plus" s={16} /><input value={guest} placeholder="Khách mời ngoài trường – nhập tên rồi Enter" onChange={(e) => setGuest(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGuest(); } }} /></div>
                </div>
                {f.attendees.length > 0 && (
                    <div className="mt-people full">
                        {f.attendees.map((a, i) => (
                            <div key={(a.staff_id ?? 'g') + a.name + i}><Avatar name={a.name} size={28} /><span>{a.name}<small>{a.position}</small></span>
                                <select value={a.role} onChange={(e) => set('attendees', f.attendees.map((x, k) => (k === i ? { ...x, role: e.target.value } : x)))}>{Object.entries(opts.attendee_roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                                <button type="button" className="mt-x sm" onClick={() => set('attendees', f.attendees.filter((_, k) => k !== i))} aria-label="Bỏ"><Icon n="x" s={14} /></button></div>
                        ))}
                    </div>
                )}
            </fieldset>

            <fieldset className="mt-fs"><legend>4 · Chương trình họp <small>({agendaMin} phút{length > 0 && agendaMin > length ? ` – vượt ${agendaMin - length} phút so với thời lượng` : ''})</small></legend>
                <div className="mt-ag full">
                    {f.agenda.map((a, i) => (
                        <div key={i} className="mt-ag-row">
                            <b>{i + 1}</b>
                            <input value={a.title} placeholder="Nội dung" onChange={(e) => setAg(i, { title: e.target.value })} />
                            <input value={a.presenter} placeholder="Người trình bày" list="mt-names" onChange={(e) => setAg(i, { presenter: e.target.value })} />
                            <input type="number" min={1} max={600} value={a.duration_min} onChange={(e) => setAg(i, { duration_min: Number(e.target.value) })} aria-label="Phút" /><span>phút</span>
                            <button type="button" className="mt-x sm" onClick={() => set('agenda', f.agenda.filter((_, k) => k !== i))} aria-label="Xóa"><Icon n="x" s={14} /></button>
                        </div>
                    ))}
                    <div className="mt-ag-btns">
                        <button type="button" className="mt-btn ghost sm" onClick={() => set('agenda', [...f.agenda, { title: '', presenter: '', duration_min: 15 }])}><Icon n="plus" s={14} />Thêm nội dung</button>
                        <button type="button" className="mt-btn ghost sm" onClick={useTemplate}><Icon n="sparkle" s={14} />Dùng mẫu “{opts.types[f.type]}”</button>
                    </div>
                </div>
                <label className="mt-fld full">Ghi chú / mô tả<textarea rows={3} value={f.description} maxLength={5000} placeholder="Mục đích, tài liệu cần chuẩn bị…" onChange={(e) => set('description', e.target.value)} /></label>
                {!edit && <label className="mt-check full"><input type="checkbox" checked={f.notify} onChange={(e) => set('notify', e.target.checked)} />Gửi thông báo mời họp vào Trung tâm thông báo ngay sau khi tạo</label>}
            </fieldset>
        </Modal>
    );
}