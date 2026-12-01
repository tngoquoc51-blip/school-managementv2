'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { ACTION, METHOD, MISSING, PART, fmtDate, fmtDateTime, logSummary, money } from './format';
import { CardBadge, CardVisual, Drawer, Empty, Field, Icon, PartBadge, PayBadge, Seg, Skeleton, StateChip, useUI } from './ui';
import CollectModal from './CollectModal';
import type { EnrollmentDetail, Participation } from './types';

interface F {
    participation: Participation; group_id: string; months: string; citizen_id: string; hospital_code: string; hospital_name: string;
    other_card_no: string; other_card_to: string; other_source: string; note: string;
}

export default function EnrollmentDrawer({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
    const { meta, campaign, canWrite } = useBh();
    const { toast, confirm } = useUI();
    const [d, setD] = useState<EnrollmentDetail | null>(null);
    const [f, setF] = useState<F | null>(null);
    const [busy, setBusy] = useState(false);
    const [collect, setCollect] = useState(false);

    const load = useCallback(async () => {
        try {
            const r = await bApi.enrollment(id);
            const e = r.enrollment;
            setD(r);
            setF({
                participation: e.participation, group_id: e.group_id ? String(e.group_id) : '', months: String(e.months), citizen_id: e.citizen_id || '',
                hospital_code: e.hospital_code || '', hospital_name: e.hospital_name || '', other_card_no: e.other_card_no || '', other_card_to: e.other_card_to || '',
                other_source: e.other_source || '', note: e.note || '',
            });
        } catch (er) { toast('error', 'Không tải được hồ sơ', errMsg(er)); onClose(); }
    }, [id, toast, onClose]);
    useEffect(() => { load(); }, [load]);

    if (!d || !f) return <Drawer title="Hồ sơ BHYT" onClose={onClose}><Skeleton rows={9} /></Drawer>;
    const e = d.enrollment;
    const locked = !!e.submission_id;
    const set = <K extends keyof F>(k: K, v: F[K]) => setF((x) => (x ? { ...x, [k]: v } : x));
    const stepNow = e.card_status === 'handed' ? 4 : e.card_status === 'issued' ? 3 : e.card_status !== 'none' ? 2 : ['paid', 'exempt'].includes(e.pay_status) ? 1 : e.participation === 'pending' ? -1 : 0;
    const steps = ['Đăng ký', 'Đóng tiền', 'Nộp BHXH', 'Có thẻ', 'Đã giao'];
    const dirty = JSON.stringify(f) !== JSON.stringify({
        participation: e.participation, group_id: e.group_id ? String(e.group_id) : '', months: String(e.months), citizen_id: e.citizen_id || '', hospital_code: e.hospital_code || '',
        hospital_name: e.hospital_name || '', other_card_no: e.other_card_no || '', other_card_to: e.other_card_to || '', other_source: e.other_source || '', note: e.note || '',
    });

    const save = async () => {
        setBusy(true);
        try {
            await bApi.updateEnrollment(id, {
                participation: f.participation, group_id: f.group_id ? Number(f.group_id) : null, months: Number(f.months), citizen_id: f.citizen_id.trim(),
                hospital_code: f.hospital_code.trim(), hospital_name: f.hospital_name.trim(), other_card_no: f.other_card_no.trim(), other_card_to: f.other_card_to || null,
                other_source: f.other_source.trim(), note: f.note.trim(),
            });
            toast('success', 'Đã lưu hồ sơ', e.full_name);
            await load(); onChanged();
        } catch (er) { toast('error', 'Chưa lưu được', errMsg(er)); } finally { setBusy(false); }
    };

    const cancelPay = async (pid: number, code: string) => {
        const c = await confirm({ title: `Hủy phiếu thu ${code}`, message: 'Phiếu bị hủy sẽ không còn được tính vào số tiền đã đóng. Thao tác được ghi vào nhật ký.', okText: 'Hủy phiếu', danger: true, reason: { label: 'Lý do hủy', required: true, placeholder: 'Ví dụ: nhập sai số tiền' } });
        if (!c.ok) return;
        try { await bApi.cancelPayment(pid, c.text); toast('success', 'Đã hủy phiếu thu'); await load(); onChanged(); }
        catch (er) { toast('error', 'Chưa hủy được phiếu', errMsg(er)); }
    };

    const applySuggest = () => d.suggested_group && set('group_id', String(d.suggested_group.group_id));
    const canCollect = canWrite && e.participation === 'school' && e.due > 0 && campaign?.status === 'open';

    return (
        <Drawer wide title={e.full_name} sub={<>Mã {e.student_code} · Lớp {e.class_name || '—'} · <PartBadge s={e.participation} /></>} onClose={onClose}
                footer={<>
                    <Link className="bh-btn" href={`/accountant/students/${e.student_id}`}><Icon n="link" /> Hồ sơ tài chính</Link>
                    <span style={{ flex: 1 }} />
                    <button className="bh-btn" onClick={onClose}>Đóng</button>
                    {canWrite && <button className="bh-btn pri" disabled={busy || !dirty} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>}
                </>}>
            <CardVisual name={e.full_name} dob={e.birth_date} cardNo={e.card_no} from={e.card_from} to={e.card_to} state={e.card_state} />
            <div style={{ marginTop: 8 }}><StateChip state={e.card_state} days={e.card_days_left} /> {e.card_status !== 'none' && <CardBadge s={e.card_status} />}</div>
            <div className="bh-steps" aria-label="Tiến trình hồ sơ">
                {steps.map((s, i) => <div key={s} className={i <= stepNow ? (i === stepNow ? 'done now' : 'done') : ''}>{s}</div>)}
            </div>

            <div className="bh-sec">Tiền đóng</div>
            <div className="bh-subhead">
                <div><span>Phải đóng</span><b>{money(e.premium)}</b></div>
                <div><span>Đã đóng</span><b>{money(e.paid)}</b></div>
                <div><span>Còn thiếu</span><b style={{ color: e.due ? 'var(--bad)' : 'var(--ok)' }}>{money(e.due)}</b></div>
                <div><span>Tình trạng</span><b><PayBadge s={e.pay_status} /></b></div>
            </div>
            {(e.direct_paid > 0 || e.invoice_share > 0) && <p className="bh-sub">Gồm {money(e.direct_paid)} thu trực tiếp{e.invoice_share > 0 && <> và {money(e.invoice_share)} qua hóa đơn <span className="bh-code">{e.invoice_code}</span></>}.</p>}
            {e.invoice_mismatch && (
                <div className="bh-callout warn"><Icon n="alert" /><div>Hóa đơn đầu năm <span className="bh-code">{e.invoice_code}</span> đang tính BHYT <b>{money(e.invoice_bhyt)}</b>, khác số phải đóng theo hồ sơ <b>{money(e.premium)}</b> ({e.invoice_diff > 0 ? 'thu nhiều hơn' : 'thu ít hơn'} {money(Math.abs(e.invoice_diff))}). Hãy điều chỉnh hóa đơn hoặc hoàn trả ở các mục Miễn giảm / Hoàn trả.</div></div>
            )}
            {canCollect && <button className="bh-btn pri" onClick={() => setCollect(true)}><Icon n="wallet" /> Thu tiền BHYT ({money(e.due)})</button>}

            <div className="bh-sec">Hình thức tham gia</div>
            {locked && <div className="bh-callout"><Icon n="info" /><div>Hồ sơ đang nằm trong bảng kê <b>{d.submission?.code}</b> nên chỉ sửa được thông tin bổ sung, không đổi được hình thức, nhóm đối tượng hay số tháng.</div></div>}
            <div className="bh-form">
                <Field label="Hình thức *" full>
                    <Seg value={f.participation} label="Hình thức tham gia" onChange={(v) => set('participation', v as Participation)}
                         options={(Object.keys(PART) as Participation[]).map((v) => ({ v, label: PART[v] }))} />
                </Field>
                {f.participation === 'school' && (
                    <>
                        <Field label="Nhóm đối tượng" hint={d.suggested_group ? undefined : 'Quyết định mức học sinh phải đóng.'}>
                            <select className="bh-sel" value={f.group_id} disabled={!canWrite || locked} onChange={(ev) => set('group_id', ev.target.value)}>
                                <option value="">— Chọn nhóm —</option>
                                {meta.groups.filter((g) => g.is_active || String(g.id) === f.group_id).map((g) => <option key={g.id} value={g.id}>{g.label} (đóng {g.student_pay_percent}%)</option>)}
                            </select>
                            {d.suggested_group && String(d.suggested_group.group_id) !== f.group_id && canWrite && !locked && (
                                <small>Gợi ý: <b>{d.suggested_group.group_label}</b> vì đang được miễn giảm “{d.suggested_group.because}”. <button type="button" className="bh-btn link" onClick={applySuggest}>Áp dụng</button></small>
                            )}
                        </Field>
                        <Field label="Số tháng"><select className="bh-sel" value={f.months} disabled={!canWrite || locked} onChange={(ev) => set('months', ev.target.value)}>{[3, 6, 9, 12].map((m) => <option key={m} value={m}>{m} tháng</option>)}</select></Field>
                    </>
                )}
                {f.participation === 'other' && (
                    <>
                        <Field label="Số thẻ BHYT hiện có"><input className="bh-input" value={f.other_card_no} maxLength={20} disabled={!canWrite} onChange={(ev) => set('other_card_no', ev.target.value)} /></Field>
                        <Field label="Thẻ có giá trị đến"><input type="date" className="bh-input" value={f.other_card_to} disabled={!canWrite} onChange={(ev) => set('other_card_to', ev.target.value)} /></Field>
                        <Field label="Nguồn tham gia *" full hint="Ví dụ: thẻ hộ gia đình, bố mẹ là cán bộ, thẻ trẻ em dưới 6 tuổi."><input className="bh-input" value={f.other_source} maxLength={120} disabled={!canWrite} onChange={(ev) => set('other_source', ev.target.value)} /></Field>
                    </>
                )}
                {f.participation === 'declined' && <Field label="Lý do không tham gia *" full><input className="bh-input" value={f.other_source} maxLength={120} disabled={!canWrite} onChange={(ev) => set('other_source', ev.target.value)} /></Field>}
            </div>

            <div className="bh-sec">Thông tin cấp thẻ (nộp BHXH)</div>
            {e.missing.length > 0 && <div className="bh-callout bad"><Icon n="alert" /><div>Còn thiếu: <b>{e.missing.map((m) => MISSING[m] || m).join(', ')}</b>. Cần đủ thông tin này mới đưa được vào bảng kê.</div></div>}
            <div className="bh-form">
                <Field label="Số định danh cá nhân / CCCD" hint="9 đến 12 chữ số."><input className="bh-input" inputMode="numeric" value={f.citizen_id} maxLength={12} disabled={!canWrite} onChange={(ev) => set('citizen_id', ev.target.value.replace(/\D/g, ''))} /></Field>
                <Field label="Mã nơi khám chữa bệnh ban đầu"><input className="bh-input" value={f.hospital_code} maxLength={12} disabled={!canWrite} onChange={(ev) => set('hospital_code', ev.target.value)} /></Field>
                <Field label="Tên nơi khám chữa bệnh" full><input className="bh-input" value={f.hospital_name} maxLength={120} disabled={!canWrite} onChange={(ev) => set('hospital_name', ev.target.value)} /></Field>
                <Field label="Ghi chú nội bộ" full><input className="bh-input" value={f.note} maxLength={255} disabled={!canWrite} onChange={(ev) => set('note', ev.target.value)} /></Field>
            </div>

            <div className="bh-sec">Phiếu thu BHYT ({d.payments.length})</div>
            {d.payments.length === 0 ? <p className="bh-sub">Chưa có phiếu thu trực tiếp. Nếu khoản BHYT nằm trong hóa đơn đầu năm, tiền đã đóng được tính theo thanh toán hóa đơn.</p> : (
                <div className="bh-tablewrap"><table className="bh-table" style={{ minWidth: 0 }}><tbody>
                {d.payments.map((p) => (
                    <tr key={p.id} style={p.status === 'cancelled' ? { opacity: .55 } : undefined}>
                        <td><b>{p.receipt_code}</b><div className="bh-sub">{METHOD[p.method] || p.method}{p.reference ? ` · ${p.reference}` : ''}</div></td>
                        <td className="bh-num"><b>{money(p.amount)}</b><div className="bh-sub">{fmtDateTime(p.paid_at)}</div></td>
                        <td className="bh-num">{p.status === 'cancelled' ? <span className="bh-chip expired" title={p.cancel_reason || ''}>Đã hủy</span> : canWrite && <button className="bh-btn bad sm" onClick={() => cancelPay(p.id, p.receipt_code)}>Hủy phiếu</button>}</td>
                    </tr>
                ))}
                </tbody></table></div>
            )}

            {d.previous.length > 0 && (<><div className="bh-sec">Các đợt BHYT trước</div>
                <ul className="bh-hist">{d.previous.map((p) => <li key={p.id}><div><b>{p.name}</b><span>{PART[p.participation]} {p.card_no ? `· thẻ ${p.card_no} · ${fmtDate(p.card_from)} – ${fmtDate(p.card_to)}` : ''}</span></div></li>)}</ul></>)}

            <div className="bh-sec">Lịch sử thao tác</div>
            {d.history.length === 0 ? <Empty icon="list" title="Chưa có thao tác nào" /> : (
                <ul className="bh-hist">{d.history.map((h) => <li key={h.id}><div><b>{ACTION[h.action] || h.action}</b> · {h.actor}<span>{fmtDateTime(h.created_at)}{logSummary(h.detail) ? ` · ${logSummary(h.detail)}` : ''}</span></div></li>)}</ul>
            )}

            {collect && <CollectModal target={{ enrollment_id: e.id, full_name: e.full_name, student_code: e.student_code, class_name: e.class_name, premium: e.premium, due: e.due }} onClose={() => setCollect(false)} onDone={() => { load(); onChanged(); }} />}
        </Drawer>
    );
}