'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { hr } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { EmployeeDetail, Options } from '../_lib/types';
import { CAT_COLOR, CONTRACT_TONE, daysLeftText, daysTone, dm, dmy, hm, LEAVE_TONE, P, RATING_TONE, STATUS_TONE, todayStr } from '../_lib/util';
import FieldsModal, { Field } from './FieldsModal';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';

type Tab = 'info' | 'work' | 'contracts' | 'leaves' | 'quals' | 'eval' | 'log';
interface Props { id: number; opts: Options; tick: number; onClose: () => void; onChanged: () => void; onEdit: (d: EmployeeDetail) => void }

const Row = ({ k, v }: { k: string; v?: string | number | null }) => <div><dt>{k}</dt><dd>{v === null || v === undefined || v === '' ? '—' : v}</dd></div>;

export default function EmployeeDrawer({ id, opts, tick, onClose, onChanged, onEdit }: Props) {
    const { toast, ask } = useFeedback();
    const [d, setD] = useState<EmployeeDetail | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [tab, setTab] = useState<Tab>('info');
    const [form, setForm] = useState<null | { kind: 'contract' | 'leave' | 'cert' | 'eval' | 'record' | 'status' }>(null);
    const [note, setNote] = useState('');

    const load = useCallback(async () => { try { setD(await hr.show(id)); setErr(null); } catch (e: any) { setErr(e.message); } }, [id]);
    useEffect(() => { setD(null); setTab('info'); }, [id]);
    useEffect(() => { load(); }, [load, tick]);
    useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !form) onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose, form]);

    const run = async (fn: () => Promise<unknown>, ok?: string) => {
        try { await fn(); if (ok) toast({ tone: 'success', title: ok }); await load(); onChanged(); return true; }
        catch (e: any) { toast({ tone: 'error', title: 'Không thực hiện được', text: e.message }); return false; }
    };
    const confirmDel = async (title: string, text: string, fn: () => Promise<unknown>, ok: string) => { if ((await ask({ title, text, tone: 'danger', ok: 'Xóa' })) !== null) run(fn, ok); };

    const remove = async () => {
        if (!d) return;
        if ((await ask({ title: `Xóa hồ sơ ${d.full_name}?`, text: 'Hồ sơ sẽ được ẩn khỏi danh sách. Có thể đồng bộ lại từ hệ thống nếu là giáo viên.', tone: 'danger', ok: 'Xóa hồ sơ' })) === null) return;
        if (await run(() => hr.remove(d.id), 'Đã xóa hồ sơ')) onClose();
    };

    const cfg = (kind: string): { title: string; sub?: string; fields: Field[]; initial?: Record<string, string>; ok: string; submit: (v: Record<string, string>) => Promise<unknown>; done: string } | null => {
        if (!d) return null;
        const yr = opts.school_year;
        switch (kind) {
            case 'contract': return { title: 'Lập hợp đồng mới', sub: d.full_name, ok: 'Lập hợp đồng', done: 'Đã lập hợp đồng', initial: { start_date: todayStr(), type: 'fixed_term', salary_coef: d.salary_coef ?? '' },
                fields: [{ key: 'type', label: 'Loại hợp đồng', type: 'select', required: true, options: Object.entries(opts.contract_types) }, { key: 'code', label: 'Số hợp đồng' }, { key: 'start_date', label: 'Ngày bắt đầu', type: 'date', required: true }, { key: 'end_date', label: 'Ngày kết thúc', type: 'date' }, { key: 'salary_coef', label: 'Hệ số lương', type: 'number', step: '0.01' }, { key: 'note', label: 'Ghi chú' }],
                submit: (v) => hr.addContract(d.id, { type: v.type, code: v.code || null, start_date: v.start_date, end_date: v.end_date || null, salary_coef: v.salary_coef || null, note: v.note || null }) };
            case 'leave': return { title: 'Ghi nhận / tạo đơn nghỉ', sub: d.full_name, ok: 'Lưu', done: 'Đã lưu đơn nghỉ', initial: { from_date: todayStr(), to_date: todayStr(), mode: '1' },
                fields: [{ key: 'type', label: 'Loại nghỉ', type: 'select', required: true, options: Object.entries(opts.leave_types) }, { key: 'mode', label: 'Hình thức', type: 'select', required: true, options: [['1', 'Ghi nhận và duyệt luôn'], ['0', 'Tạo đơn chờ duyệt']] }, { key: 'from_date', label: 'Từ ngày', type: 'date', required: true }, { key: 'to_date', label: 'Đến ngày', type: 'date', required: true }, { key: 'reason', label: 'Lý do', type: 'textarea' }],
                submit: (v) => hr.addLeave(d.id, { type: v.type, from_date: v.from_date, to_date: v.to_date, reason: v.reason || null, auto_approve: v.mode === '1' }) };
            case 'cert': return { title: 'Thêm bằng cấp / chứng chỉ', sub: d.full_name, ok: 'Thêm', done: 'Đã thêm chứng chỉ',
                fields: [{ key: 'type', label: 'Loại', type: 'select', required: true, options: Object.entries(opts.cert_types) }, { key: 'issued_year', label: 'Năm cấp', type: 'number' }, { key: 'title', label: 'Tên bằng / chứng chỉ', required: true, full: true }, { key: 'organization', label: 'Nơi cấp', full: true }, { key: 'expires_at', label: 'Hết hạn (nếu có)', type: 'date' }, { key: 'level', label: 'Trình độ (nếu là bằng cấp)', type: 'select', options: opts.degree_levels.map((x) => [x, x] as [string, string]) }],
                submit: (v) => hr.addCert(d.id, { type: v.type, title: v.title, organization: v.organization || null, issued_year: v.issued_year || null, expires_at: v.expires_at || null, level: v.level || null }) };
            case 'eval': return { title: 'Đánh giá / xếp loại', sub: d.full_name, ok: 'Lưu đánh giá', done: 'Đã lưu đánh giá', initial: { school_year: yr, term: 'CN' },
                fields: [{ key: 'school_year', label: 'Năm học', type: 'select', required: true, options: (opts.school_years.length ? opts.school_years : [yr]).map((y) => [y, y] as [string, string]) }, { key: 'term', label: 'Kỳ', type: 'select', required: true, options: Object.entries(opts.terms) }, { key: 'score', label: 'Điểm (0–10)', type: 'number', step: '0.1', required: true, full: true }, { key: 'strengths', label: 'Ưu điểm', type: 'textarea' }, { key: 'improvements', label: 'Cần cải thiện', type: 'textarea' }],
                submit: (v) => hr.saveEvaluation(d.id, { school_year: v.school_year, term: v.term, score: Number(v.score), strengths: v.strengths || null, improvements: v.improvements || null }) };
            case 'record': return { title: 'Khen thưởng / kỷ luật', sub: d.full_name, ok: 'Ghi nhận', done: 'Đã ghi nhận', initial: { kind: 'reward', issued_date: todayStr() },
                fields: [{ key: 'kind', label: 'Loại', type: 'select', required: true, options: Object.entries(opts.record_kinds) }, { key: 'level', label: 'Cấp / hình thức', type: 'select', options: Object.entries({ ...opts.record_levels.reward, ...opts.record_levels.discipline }) }, { key: 'title', label: 'Nội dung', required: true, full: true }, { key: 'issued_date', label: 'Ngày quyết định', type: 'date' }, { key: 'decided_by', label: 'Người ra quyết định' }, { key: 'note', label: 'Ghi chú', type: 'textarea' }],
                submit: (v) => hr.addRecord(d.id, { kind: v.kind, level: v.level || null, title: v.title, issued_date: v.issued_date || null, decided_by: v.decided_by || null, note: v.note || null }) };
            case 'status': return { title: 'Thay đổi trạng thái công tác', sub: d.full_name, ok: 'Cập nhật', done: 'Đã cập nhật trạng thái', initial: { status: d.status === 'working' ? 'leave_long' : 'working', date: todayStr() },
                fields: [{ key: 'status', label: 'Trạng thái mới', type: 'select', required: true, full: true, options: Object.entries(opts.statuses) }, { key: 'date', label: 'Có hiệu lực từ', type: 'date' }, { key: 'note', label: 'Lý do / số quyết định (bắt buộc nếu nghỉ)', full: true }],
                submit: (v) => hr.status(d.id, { status: v.status, date: v.date || null, note: v.note || null }) };
        }
        return null;
    };
    const fc = form ? cfg(form.kind) : null;

    const TABS: [Tab, string, string, number?][] = d ? [['info', 'Hồ sơ', 'id'], ['work', 'Công tác', 'briefcase'], ['contracts', 'Hợp đồng', 'doc', d.contracts.length], ['leaves', 'Nghỉ phép', 'cal', d.leaves.filter((l) => l.status === 'pending').length], ['quals', 'Chứng chỉ', 'book', d.certificates.length], ['eval', 'Đánh giá · Khen thưởng', 'award'], ['log', 'Nhật ký', 'history']] : [];
    const today = todayStr();

    return (
        <div className="hr-veil right" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <aside className="hr-drawer" style={{ ['--c' as string]: d ? CAT_COLOR[d.category] : '#0284c7' }} role="dialog" aria-modal="true">
                {err && <div className="hr-pad"><div className="hr-alert err"><Icon n="alert" s={17} />{err}</div><button className="hr-btn ghost" onClick={onClose}>Đóng</button></div>}
                {!d && !err && <div className="hr-pad"><Skel rows={5} h={70} /></div>}
                {d && <>
                    <header className="hr-dr-head">
                        <div className="hr-dr-top"><span className="hr-code">{d.code}</span><Badge tone="sky">{opts.categories[d.category]}</Badge><Badge tone={STATUS_TONE[d.status]} dot={d.on_leave}>{d.on_leave ? 'Đang nghỉ phép' : opts.statuses[d.status]}</Badge><button className="hr-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button></div>
                        <div className="hr-dr-id"><Avatar name={d.full_name} size={64} /><div><h2>{d.full_name}</h2><p>{d.position || '—'}{d.department ? ` · ${d.department}` : ''}</p>
                            <div className="hr-dr-meta">{d.phone && <span><Icon n="phone" s={14} />{d.phone}</span>}{d.email && <span><Icon n="mail" s={14} />{d.email}</span>}<span><Icon n="clock" s={14} />{d.service_years !== null ? `${d.service_years} năm công tác` : '—'}</span></div></div></div>
                        <div className="hr-dr-btns">
                            <button className="hr-btn" onClick={() => onEdit(d)}><Icon n="edit" s={15} />Sửa hồ sơ</button>
                            <button className="hr-btn ghost" onClick={() => setForm({ kind: 'leave' })}><Icon n="cal" s={15} />Nghỉ phép</button>
                            <button className="hr-btn ghost" onClick={() => setForm({ kind: 'contract' })}><Icon n="doc" s={15} />Hợp đồng</button>
                            <button className="hr-btn ghost" onClick={() => setForm({ kind: 'status' })}><Icon n="logout" s={15} />Trạng thái</button>
                            <span className="hr-sp" /><button className="hr-ibtn red" title="Xóa hồ sơ" onClick={remove}><Icon n="trash" s={17} /></button>
                        </div>
                    </header>

                    <nav className="hr-tabs" role="tablist">{TABS.map(([k, l, ic, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Icon n={ic} s={15} />{l}{n ? <em>{n}</em> : null}</button>)}</nav>

                    <div className="hr-dr-body">
                        {tab === 'info' && <>
                            <div className="hr-comp-box"><div><b>Hồ sơ đầy đủ {d.completeness}%</b><small>{d.completeness < 100 ? 'Còn thiếu thông tin – bấm “Sửa hồ sơ” để bổ sung.' : 'Thông tin đã đầy đủ.'}</small></div><div className="hr-comp lg"><u style={{ width: `${d.completeness}%`, background: d.completeness >= 90 ? '#059669' : d.completeness >= 60 ? '#f59e0b' : '#e11d48' }} /></div></div>
                            <h5 className="hr-h5">Thông tin cá nhân</h5>
                            <dl className="hr-dl"><Row k="Giới tính" v={d.gender} /><Row k="Ngày sinh" v={d.birth_date ? `${dmy(d.birth_date)}${d.age ? ` (${d.age} tuổi)` : ''}` : null} /><Row k="CCCD / CMND" v={d.id_number} /><Row k="Dân tộc · Tôn giáo" v={[d.ethnicity, d.religion].filter(Boolean).join(' · ')} /><Row k="Quê quán" v={d.hometown} /><Row k="Địa chỉ" v={d.address} /></dl>
                            <h5 className="hr-h5">Trình độ & lương</h5>
                            <dl className="hr-dl"><Row k="Trình độ" v={d.degree_level} /><Row k="Chuyên ngành" v={d.major} /><Row k="Hệ số lương" v={d.salary_coef} /><Row k="Bậc lương" v={d.salary_grade} /><Row k="Bắt đầu đi làm" v={d.career_start_year} /><Row k="Dự kiến nghỉ hưu" v={d.retire_date ? dmy(d.retire_date) : null} /></dl>
                            <h5 className="hr-h5">Liên hệ khẩn cấp</h5>
                            <dl className="hr-dl"><Row k="Người liên hệ" v={d.emergency_contact_name} /><Row k="Quan hệ" v={d.emergency_contact_relation} /><Row k="Số điện thoại" v={d.emergency_contact_phone} /></dl>
                            {d.status !== 'working' && <div className="hr-alert warn"><Icon n="alert" s={17} /><div><b>{opts.statuses[d.status]} từ {dmy(d.status_date)}</b><p>{d.status_note}</p></div></div>}
                            {d.note && <><h5 className="hr-h5">Ghi chú</h5><p className="hr-p">{d.note}</p></>}
                        </>}

                        {tab === 'work' && <>
                            <dl className="hr-dl"><Row k="Chức vụ" v={d.position} /><Row k="Tổ / bộ phận" v={d.department} /><Row k="Bộ môn" v={d.subject_name} /><Row k="Hình thức" v={opts.employment_types[d.employment_type]} /><Row k="Ngày vào trường" v={dmy(d.joined_at)} /><Row k="Thâm niên" v={d.service_years !== null ? `${d.service_years} năm` : null} /></dl>
                            {d.teaching && <>
                                <h5 className="hr-h5">Giờ dạy theo phân công</h5>
                                <div className="hr-wl-mini"><div><b>{d.teaching.periods}</b><span>tiết / tuần</span></div><div><b>{d.teaching.quota}</b><span>định mức</span></div><div className={d.teaching.diff > 2 ? 'over' : d.teaching.diff < -2 ? 'under' : 'ok'}><b>{d.teaching.diff > 0 ? '+' : ''}{d.teaching.diff}</b><span>chênh lệch</span></div><div><b>{d.teaching.classes}</b><span>lớp</span></div></div>
                                {d.teaching.homeroom.length > 0 && <p className="hr-p">Chủ nhiệm lớp: <b>{d.teaching.homeroom.join(', ')}</b>{d.teaching.is_head ? ' · Tổ trưởng chuyên môn' : ''}</p>}
                                {d.teaching.assignments.length ? <div className="hr-chips2">{d.teaching.assignments.map((a, i) => <span key={i}><b>{a.class_name}</b> {a.subject} · {a.periods} tiết</span>)}</div> : <Empty icon="book" title="Chưa có phân công giảng dạy" />}
                            </>}
                            <h5 className="hr-h5">Tài khoản hệ thống</h5>
                            {d.account ? <dl className="hr-dl"><Row k="Tên đăng nhập" v={d.account.username} /><Row k="Vai trò" v={d.account.role} /><Row k="Trạng thái" v={d.account.status} /><Row k="Đăng nhập gần nhất" v={d.account.last_login_at ? `${dmy(P(d.account.last_login_at))} ${hm(P(d.account.last_login_at))}` : 'Chưa đăng nhập'} /></dl> : <p className="hr-p"><em>Chưa liên kết tài khoản đăng nhập.</em></p>}
                            <h5 className="hr-h5">Lịch họp sắp tới</h5>
                            {d.meetings.length ? <div className="hr-links">{d.meetings.map((m) => <Link key={m.id} href="/bgh/meetings"><Icon n="cal" s={15} /><span><b>{m.title}</b><small>{dmy(m.starts_at)} {hm(P(m.starts_at))} · {m.room_name || m.location || 'Chưa có địa điểm'}</small></span><Badge tone={m.rsvp === 'accepted' ? 'ok' : 'mut'}>{m.rsvp === 'accepted' ? 'Sẽ dự' : 'Chưa phản hồi'}</Badge></Link>)}</div> : <p className="hr-p"><em>Không có cuộc họp sắp tới.</em></p>}
                            {d.plans.length > 0 && <><h5 className="hr-h5">Kế hoạch phụ trách</h5><div className="hr-links">{d.plans.map((p) => <Link key={p.id} href="/bgh/plans"><Icon n="target" s={15} /><span><b>{p.title}</b><small>{p.code} · tiến độ {p.progress}%</small></span></Link>)}</div></>}
                        </>}

                        {tab === 'contracts' && <>
                            <div className="hr-tabtop"><button className="hr-btn" onClick={() => setForm({ kind: 'contract' })}><Icon n="plus" s={15} />Lập hợp đồng mới</button></div>
                            {d.contracts.length === 0 ? <Empty icon="doc" title="Chưa có hợp đồng" text="Lập hợp đồng để theo dõi thời hạn và nhận cảnh báo." /> : (
                                <div className="hr-tl">{d.contracts.map((c) => (
                                    <div key={c.id} className={`hr-tl-i ${c.status}`}><b>{opts.contract_types[c.type]}</b> <Badge tone={CONTRACT_TONE[c.status]}>{opts.contract_statuses[c.status]}</Badge>{c.status === 'active' && c.end_date && <Badge tone={daysTone(c.days_left)}>{daysLeftText(c.days_left)}</Badge>}
                                        <small>{dmy(c.start_date)} → {c.end_date ? dmy(c.end_date) : 'Không thời hạn'}{c.code ? ` · Số ${c.code}` : ''}{c.salary_coef ? ` · Hệ số ${c.salary_coef}` : ''}</small>{c.note && <small>{c.note}</small>}</div>
                                ))}</div>
                            )}
                        </>}

                        {tab === 'leaves' && <>
                            <div className="hr-people-bar"><Badge tone="ok">Phép năm: đã nghỉ {d.leave_balance.used}/{d.leave_balance.quota} ngày</Badge><Badge tone="sky">Còn {Math.max(0, d.leave_balance.quota - d.leave_balance.used)} ngày</Badge><span className="hr-sp" /><button className="hr-btn" onClick={() => setForm({ kind: 'leave' })}><Icon n="plus" s={15} />Nghỉ phép</button></div>
                            {d.leaves.length === 0 ? <Empty icon="cal" title="Chưa có đơn nghỉ" /> : <div className="hr-tl">{d.leaves.map((l) => (
                                <div key={l.id} className={`hr-tl-i ${l.status}`}><b>{opts.leave_types[l.type]}</b> <Badge tone={LEAVE_TONE[l.status]}>{opts.leave_statuses[l.status]}</Badge><small>{dm(l.from_date)} – {dm(l.to_date)}/{l.to_date.slice(0, 4)} · {l.days} ngày{l.to_date >= today && l.from_date <= today && l.status === 'approved' ? ' · ĐANG NGHỈ' : ''}</small>{l.reason && <small>{l.reason}</small>}{l.review_note && <small>BGH: {l.review_note}</small>}</div>
                            ))}</div>}
                        </>}

                        {tab === 'quals' && <>
                            <div className="hr-tabtop"><button className="hr-btn" onClick={() => setForm({ kind: 'cert' })}><Icon n="plus" s={15} />Thêm bằng cấp / chứng chỉ</button></div>
                            {d.certificates.length === 0 ? <Empty icon="book" title="Chưa có chứng chỉ" /> : <div className="hr-tl">{d.certificates.map((c) => {
                                const left = c.expires_at ? Math.round((+P(c.expires_at) - +P(today)) / 86400000) : null;
                                return <div key={c.id} className="hr-tl-i"><b>{c.title}</b> <Badge tone="sky">{opts.cert_types[c.type]}</Badge>{c.expires_at && <Badge tone={daysTone(left)}>{left !== null && left < 0 ? 'Đã hết hạn' : `Hết hạn ${dmy(c.expires_at)}`}</Badge>}
                                    <small>{c.organization || ''}{c.issued_year ? ` · ${c.issued_year}` : ''}</small><button className="hr-x sm del" onClick={() => confirmDel('Xóa chứng chỉ?', c.title, () => hr.deleteCert(c.id), 'Đã xóa chứng chỉ')} aria-label="Xóa"><Icon n="x" s={14} /></button></div>;
                            })}</div>}
                        </>}

                        {tab === 'eval' && <>
                            <div className="hr-tabtop"><button className="hr-btn" onClick={() => setForm({ kind: 'eval' })}><Icon n="award" s={15} />Đánh giá</button><button className="hr-btn ghost" onClick={() => setForm({ kind: 'record' })}><Icon n="plus" s={15} />Khen thưởng / kỷ luật</button></div>
                            <h5 className="hr-h5">Xếp loại hằng năm</h5>
                            {d.evaluations.length === 0 ? <Empty icon="star" title="Chưa có đánh giá" /> : <div className="hr-tl">{d.evaluations.map((v) => (
                                <div key={v.id} className="hr-tl-i"><b>{v.school_year} · {opts.terms[v.term]}</b> <Badge tone={RATING_TONE[v.rating ?? '']}>{opts.ratings[v.rating ?? ''] ?? '—'}</Badge>{v.score && <Badge tone="mut">{v.score} điểm</Badge>}
                                    {v.strengths && <small>+ {v.strengths}</small>}{v.improvements && <small>→ {v.improvements}</small>}<button className="hr-x sm del" onClick={() => confirmDel('Xóa đánh giá?', v.school_year, () => hr.deleteEvaluation(v.id), 'Đã xóa đánh giá')} aria-label="Xóa"><Icon n="x" s={14} /></button></div>
                            ))}</div>}
                            <h5 className="hr-h5">Khen thưởng · Kỷ luật</h5>
                            {d.records.length === 0 ? <Empty icon="award" title="Chưa có ghi nhận" /> : <div className="hr-tl">{d.records.map((r) => (
                                <div key={r.id} className="hr-tl-i"><b>{r.title}</b> <Badge tone={r.kind === 'reward' ? 'ok' : 'err'}>{opts.record_kinds[r.kind]}</Badge>{r.level && <Badge tone="mut">{opts.record_levels[r.kind]?.[r.level] ?? r.level}</Badge>}
                                    <small>{dmy(r.issued_date)}{r.decided_by ? ` · ${r.decided_by}` : ''}</small>{r.note && <small>{r.note}</small>}<button className="hr-x sm del" onClick={() => confirmDel('Xóa ghi nhận?', r.title, () => hr.deleteRecord(r.id), 'Đã xóa')} aria-label="Xóa"><Icon n="x" s={14} /></button></div>
                            ))}</div>}
                        </>}

                        {tab === 'log' && <>
                            <form className="hr-add" onSubmit={async (e) => { e.preventDefault(); if (!note.trim()) return; if (await run(() => hr.note(d.id, note.trim()))) setNote(''); }}>
                                <input value={note} placeholder="Ghi chú nội bộ (hiện trong nhật ký)…" maxLength={500} onChange={(e) => setNote(e.target.value)} /><button className="hr-btn" type="submit"><Icon n="send" s={15} />Ghi</button>
                            </form>
                            <ul className="hr-feed big">{d.activities.map((a) => <li key={a.id}><Avatar name={a.user_name || 'HT'} size={28} /><div><span>{a.message}</span><small>{a.user_name} · {dmy(P(a.created_at))} {hm(P(a.created_at))}</small></div></li>)}</ul>
                        </>}
                    </div>
                </>}

                {fc && <FieldsModal title={fc.title} sub={fc.sub} fields={fc.fields} initial={fc.initial} ok={fc.ok} onClose={() => setForm(null)} onSubmit={async (v) => { await fc.submit(v); toast({ tone: 'success', title: fc.done }); setForm(null); await load(); onChanged(); }} />}
            </aside>
        </div>
    );
}