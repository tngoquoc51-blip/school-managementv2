'use client';

import { useCallback, useEffect, useState } from 'react';
import { hr } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { Employee, Leave, Options, Substitute } from '../_lib/types';
import { dm, dmy, LEAVE_TONE, todayStr } from '../_lib/util';
import FieldsModal from './FieldsModal';
import { Avatar, Badge, Empty, Icon, Modal, Skel } from './ui';

interface Props { opts: Options; people: Employee[]; tick: number; onOpen: (id: number) => void; onChanged: () => void }

function ApproveModal({ leave, opts, onClose, onDone }: { leave: Leave; opts: Options; onClose: () => void; onDone: (sub: number | null, note: string) => Promise<void> }) {
    const [subs, setSubs] = useState<Substitute[] | null>(null);
    const [pick, setPick] = useState<number | null>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { hr.substitutes(leave.id).then(setSubs).catch(() => setSubs([])); }, [leave.id]);
    return (
        <Modal title="Duyệt đơn nghỉ phép" sub={`${leave.full_name} · ${opts.leave_types[leave.type]} · ${dm(leave.from_date)}–${dm(leave.to_date)} (${leave.days} ngày)`} onClose={onClose}
               foot={<><button className="hr-btn ghost" onClick={onClose}>Hủy</button><button className="hr-btn ok" disabled={busy} onClick={async () => { setBusy(true); try { await onDone(pick, note); } finally { setBusy(false); } }}><Icon n="check" s={15} />Duyệt đơn</button></>}>
            {leave.reason && <div className="hr-alert warn"><Icon n="note" s={17} /><div><b>Lý do xin nghỉ</b><p>{leave.reason}</p></div></div>}
            <h5 className="hr-sec">Gợi ý người dạy thay <small>(cùng tổ, không nghỉ trong thời gian này, ít tiết nhất)</small></h5>
            {subs === null ? <Skel rows={3} h={44} /> : subs.length === 0 ? <p className="hr-p"><em>Không có gợi ý – có thể bỏ qua hoặc bố trí thủ công.</em></p> : (
                <div className="hr-subs">
                    <label className={pick === null ? 'on' : ''}><input type="radio" checked={pick === null} onChange={() => setPick(null)} />Không chỉ định người dạy thay</label>
                    {subs.map((s) => <label key={s.id} className={pick === s.id ? 'on' : ''}><input type="radio" checked={pick === s.id} onChange={() => setPick(s.id)} /><Avatar name={s.full_name} size={26} /><span><b>{s.full_name}</b><small>{s.subject_name || s.position}{s.periods !== null ? ` · ${s.periods} tiết/tuần` : ''}</small></span>{s.same_subject && <Badge tone="ok">Cùng bộ môn</Badge>}</label>)}
                </div>
            )}
            <label className="hr-fld">Ghi chú của Ban Giám hiệu<input value={note} placeholder="Tùy chọn" onChange={(e) => setNote(e.target.value)} /></label>
        </Modal>
    );
}

export default function Leaves({ opts, people, tick, onOpen, onChanged }: Props) {
    const { toast, ask } = useFeedback();
    const [status, setStatus] = useState('pending');
    const [type, setType] = useState('');
    const [q, setQ] = useState('');
    const [rows, setRows] = useState<Leave[] | null>(null);
    const [sum, setSum] = useState<Record<string, number>>({});
    const [approve, setApprove] = useState<Leave | null>(null);
    const [form, setForm] = useState(false);

    const load = useCallback(() => {
        hr.leaves({ status, type, q }).then((r) => { setRows(r.rows); setSum(r.summary); }).catch((e) => { setRows([]); toast({ tone: 'error', title: 'Không tải được đơn nghỉ', text: e.message }); });
    }, [status, type, q, toast]);
    useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load, tick]);

    const done = () => { load(); onChanged(); };
    const reject = async (l: Leave) => {
        const r = await ask({ title: 'Từ chối đơn nghỉ?', text: `${l.full_name} · ${dm(l.from_date)}–${dm(l.to_date)}`, tone: 'danger', ok: 'Từ chối', reason: { label: 'Lý do từ chối', required: true, placeholder: 'VD: Trùng tuần kiểm tra giữa kỳ' } });
        if (r === null) return;
        try { await hr.reviewLeave(l.id, { action: 'reject', note: r }); toast({ tone: 'success', title: 'Đã từ chối đơn nghỉ' }); done(); } catch (e: any) { toast({ tone: 'error', title: 'Không thực hiện được', text: e.message }); }
    };
    const cancel = async (l: Leave) => {
        if ((await ask({ title: 'Hủy đơn nghỉ này?', text: `${l.full_name} · ${dm(l.from_date)}–${dm(l.to_date)}`, tone: 'danger', ok: 'Hủy đơn' })) === null) return;
        try { await hr.cancelLeave(l.id); toast({ tone: 'success', title: 'Đã hủy đơn nghỉ' }); done(); } catch (e: any) { toast({ tone: 'error', title: 'Không hủy được', text: e.message }); }
    };
    const today = todayStr();
    const total = Object.values(sum).reduce((a, b) => a + Number(b), 0);

    return (
        <div className="hr-card hr-leaves">
            <div className="hr-rooms-bar">
                <div className="hr-seg">{([['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['', 'Tất cả']] as const).map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}{k && sum[k] !== undefined ? ` (${sum[k]})` : k === '' ? ` (${total})` : ''}</button>)}</div>
                <select className="hr-sel" value={type} onChange={(e) => setType(e.target.value)}><option value="">Mọi loại nghỉ</option>{Object.entries(opts.leave_types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <label className="hr-search sm"><Icon n="search" s={15} /><input value={q} placeholder="Tìm theo tên…" onChange={(e) => setQ(e.target.value)} /></label>
                <button className="hr-btn" style={{ marginLeft: 'auto' }} onClick={() => setForm(true)}><Icon n="plus" s={16} />Ghi nhận / tạo đơn nghỉ</button>
            </div>
            {rows === null ? <Skel rows={4} h={64} /> : !rows.length ? <Empty icon="cal" title="Không có đơn nghỉ" text={status === 'pending' ? 'Không có đơn nào đang chờ Ban Giám hiệu duyệt.' : 'Chưa có dữ liệu phù hợp bộ lọc.'} /> : (
                <div className="hr-lv-list">
                    {rows.map((l) => {
                        const now = l.status === 'approved' && l.from_date <= today && l.to_date >= today;
                        return (
                            <div key={l.id} className={`hr-lv st-${l.status}`}>
                                <button className="hr-lv-who" onClick={() => onOpen(l.employee_id)}><Avatar name={l.full_name ?? '?'} size={38} /><span><b>{l.full_name}</b><small>{l.department || l.emp_position}</small></span></button>
                                <div className="hr-lv-info"><Badge tone="sky">{opts.leave_types[l.type]}</Badge><b>{dm(l.from_date)} – {dm(l.to_date)}</b><span>{l.days} ngày</span>{now && <Badge tone="live" dot>Đang nghỉ</Badge>}</div>
                                <div className="hr-lv-reason">{l.reason || <em>Không ghi lý do</em>}{l.review_note && <small>BGH: {l.review_note}</small>}{l.substitute_name && <small>Dạy thay: <b>{l.substitute_name}</b></small>}</div>
                                <div className="hr-lv-act">
                                    <Badge tone={LEAVE_TONE[l.status]}>{opts.leave_statuses[l.status]}</Badge>
                                    {l.status === 'pending' && <><button className="hr-btn ok sm" onClick={() => setApprove(l)}><Icon n="check" s={14} />Duyệt</button><button className="hr-btn danger sm" onClick={() => reject(l)}>Từ chối</button></>}
                                    {l.status === 'approved' && l.to_date >= today && <button className="hr-btn ghost sm" onClick={() => cancel(l)}>Hủy</button>}
                                    {l.reviewer_name && l.status !== 'pending' && <small>{l.reviewer_name}</small>}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            {approve && <ApproveModal leave={approve} opts={opts} onClose={() => setApprove(null)} onDone={async (sub, note) => {
                try { await hr.reviewLeave(approve.id, { action: 'approve', note: note || null, substitute_id: sub }); toast({ tone: 'success', title: 'Đã duyệt đơn nghỉ', text: sub ? 'Đã chỉ định người dạy thay.' : undefined }); setApprove(null); done(); } catch (e: any) { toast({ tone: 'error', title: 'Không duyệt được', text: e.message }); }
            }} />}
            {form && <FieldsModal title="Ghi nhận / tạo đơn nghỉ phép" sub="Chọn nhân sự và khoảng thời gian nghỉ. Hệ thống kiểm tra trùng đơn." ok="Lưu" onClose={() => setForm(false)}
                                  fields={[
                                      { key: 'employee_id', label: 'Nhân sự', type: 'select', required: true, full: true, options: people.map((p) => [String(p.id), `${p.full_name} — ${p.department ?? p.position ?? ''}`] as [string, string]) },
                                      { key: 'type', label: 'Loại nghỉ', type: 'select', required: true, options: Object.entries(opts.leave_types) },
                                      { key: 'mode', label: 'Hình thức', type: 'select', required: true, options: [['1', 'Ghi nhận và duyệt luôn'], ['0', 'Tạo đơn chờ duyệt']] },
                                      { key: 'from_date', label: 'Từ ngày', type: 'date', required: true }, { key: 'to_date', label: 'Đến ngày', type: 'date', required: true },
                                      { key: 'reason', label: 'Lý do', type: 'textarea', max: 500 },
                                  ]} initial={{ from_date: today, to_date: today, mode: '1' }}
                                  onSubmit={async (v) => { await hr.addLeave(Number(v.employee_id), { type: v.type, from_date: v.from_date, to_date: v.to_date, reason: v.reason || null, auto_approve: v.mode === '1' }); toast({ tone: 'success', title: v.mode === '1' ? 'Đã ghi nhận nghỉ phép' : 'Đã tạo đơn nghỉ, chờ duyệt' }); setForm(false); done(); }} />}
        </div>
    );
}