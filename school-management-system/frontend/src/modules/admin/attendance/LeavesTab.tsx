'use client';

import { useEffect, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Empty, Field, Spinner } from '@/modules/admin/exams/ui';
import { dmy, errMsg } from '@/modules/admin/exams/lib';
import { LEAVE_STATUS } from './lib';
import type { AtCtx } from './types';

const KINDS: Record<string, string> = { sick: 'Ốm đau', family: 'Việc gia đình', other: 'Lý do khác' };

export default function LeavesTab({ ctx }: { ctx: AtCtx }) {
    const toast = useToast();
    const [status, setStatus] = useState('pending');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [d, setD] = useState<any>(null);
    const [act, setAct] = useState<any>(null);
    const [form, setForm] = useState<any>(null);
    const [found, setFound] = useState<any[]>([]);
    const [busy, setBusy] = useState(false);

    useEffect(() => { setPage(1); }, [status, q]);
    useEffect(() => {
        const t = setTimeout(() => {
            setD(null);
            adminAttendance.leaves({ status, q: q || undefined, page, per: 12 }).then(setD)
                .catch((e) => { toast.error('Không tải được đơn nghỉ', errMsg(e)); setD({ data: [], counts: {}, meta: { pages: 1, total: 0 } }); });
        }, 250);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status, q, page, ctx.tick]);
    useEffect(() => {
        if (!form || form.student || (form.search || '').length < 2) { setFound([]); return; }
        const t = setTimeout(() => adminAttendance.lookup(form.search).then((r) => setFound(r.data)).catch(() => setFound([])), 250);
        return () => clearTimeout(t);
    }, [form?.search, form?.student]);

    const run = async () => {
        setBusy(true);
        try { const r = await adminAttendance.leaveAction(act.row.id, { action: act.action, note: act.note }); toast.success(r.message || 'Đã xử lý'); setAct(null); ctx.bump(); }
        catch (e) { toast.error('Không thực hiện được', errMsg(e)); }
        setBusy(false);
    };
    const create = async () => {
        setBusy(true);
        try {
            const r = await adminAttendance.leaveStore({ student_id: form.student.id, from_date: form.from_date, to_date: form.to_date, kind: form.kind, reason: form.reason, approve: form.approve });
            toast.success(r.message || 'Đã tạo đơn nghỉ'); setForm(null); ctx.bump();
        } catch (e: any) { toast.error('Không tạo được đơn', errMsg(e)); }
        setBusy(false);
    };

    const c = d?.counts || {};
    const tabs: [string, string][] = [['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['cancelled', 'Đã hủy'], ['all', 'Tất cả']];
    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card">
                <div className="ex-bar-row">
                    <div className="at-sub">{tabs.map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}{c[k] != null ? ` (${c[k]})` : ''}</button>)}</div>
                    <div className="ex-grow" />
                    <input className="ex-in" style={{ minWidth: 220 }} placeholder="Tìm học sinh, lớp…" value={q} onChange={(e) => setQ(e.target.value)} />
                    <button className="ex-btn pri" onClick={() => setForm({ search: '', student: null, from_date: ctx.date, to_date: ctx.date, kind: 'sick', reason: '', approve: true })}><Icon name="plus" size={15} />Tạo đơn nghỉ</button>
                </div>
            </div>
            {!d ? <Spinner /> : d.data.length === 0 ? <div className="ex-card"><Empty icon="list" title="Không có đơn nghỉ" text="Đơn do học sinh gửi từ cổng học sinh, GVCN và Ban giám hiệu cùng duyệt tại đây." /></div> : (
                <>
                    <div className="ex-tw"><table className="ex-t"><thead><tr><th>Học sinh</th><th>Thời gian nghỉ</th><th>Lý do</th><th>Trạng thái</th><th /></tr></thead><tbody>
                    {d.data.map((l: any) => (
                        <tr key={l.id}>
                            <td><b>{l.name}</b><small>{l.code} · Lớp {l.class_name}</small></td>
                            <td><b>{dmy(l.from_date)} → {dmy(l.to_date)}</b><small>{l.days} ngày · {l.kind_label}</small></td>
                            <td>{l.reason}{l.review_note && <small>Phản hồi: {l.review_note}</small>}</td>
                            <td><Badge tone={LEAVE_STATUS[l.status]?.tone || 'slate'}>{LEAVE_STATUS[l.status]?.label}</Badge>{l.reviewed_by && <small>{l.reviewed_by}</small>}</td>
                            <td><div className="ex-acts">
                                {l.status === 'pending' && <><button className="ex-btn sm ok" onClick={() => setAct({ row: l, action: 'approve', note: '' })}>Duyệt</button><button className="ex-btn sm dng" onClick={() => setAct({ row: l, action: 'reject', note: '' })}>Từ chối</button></>}
                                {(l.status === 'approved') && <button className="ex-btn sm" onClick={() => setAct({ row: l, action: 'cancel', note: '' })}>Hủy đơn</button>}
                            </div></td>
                        </tr>
                    ))}
                    </tbody></table></div>
                    <div className="at-pager"><span>{d.meta.total} đơn · Trang {d.meta.page}/{d.meta.pages}</span>
                        <button className="ex-btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button className="ex-btn sm" disabled={page >= d.meta.pages} onClick={() => setPage(page + 1)}>Sau</button></div>
                </>
            )}

            <Modal open={!!act} onClose={() => setAct(null)} title={act?.action === 'approve' ? 'Duyệt đơn nghỉ' : act?.action === 'reject' ? 'Từ chối đơn nghỉ' : 'Hủy đơn nghỉ'} subtitle={act ? `${act.row.name} · ${dmy(act.row.from_date)} → ${dmy(act.row.to_date)}` : ''}
                   footer={<><button className="a-btn" onClick={() => setAct(null)}>Đóng</button><button className="a-btn pri" onClick={run} disabled={busy || (act?.action === 'reject' && (act?.note || '').trim().length < 3)}>{busy ? 'Đang xử lý…' : 'Xác nhận'}</button></>}>
                <div className="ex ex-form" style={{ minHeight: 0 }}><Field label={act?.action === 'reject' ? 'Lý do từ chối (bắt buộc)' : 'Ghi chú'} hint={act?.action === 'approve' ? 'Duyệt đơn sẽ chuyển các buổi vắng trong khoảng này thành vắng có phép.' : undefined}><textarea className="ex-in" maxLength={255} value={act?.note || ''} onChange={(e) => setAct({ ...act, note: e.target.value })} /></Field></div>
            </Modal>

            <Modal open={!!form} onClose={() => setForm(null)} title="Tạo đơn nghỉ cho học sinh" subtitle="Ban giám hiệu / Quản trị ghi nhận thay phụ huynh"
                   footer={<><button className="a-btn" onClick={() => setForm(null)}>Hủy</button><button className="a-btn pri" onClick={create} disabled={busy || !form?.student || !form?.reason?.trim()}>{busy ? 'Đang lưu…' : 'Tạo đơn'}</button></>}>
                {form && (
                    <div className="ex ex-form" style={{ minHeight: 0 }}>
                        <Field label="Học sinh">
                            {form.student ? <div className="ex-row"><div className="ex-row-m"><b>{form.student.name}</b><small>{form.student.code} · Lớp {form.student.class_name}</small></div><button className="ex-btn sm" onClick={() => setForm({ ...form, student: null, search: '' })}>Đổi</button></div> : (
                                <><input className="ex-in" placeholder="Nhập tên hoặc mã học sinh (từ 2 ký tự)…" value={form.search} onChange={(e) => setForm({ ...form, search: e.target.value })} />
                                    {found.length > 0 && <div className="ex-list" style={{ marginTop: 8, maxHeight: 200, overflowY: 'auto' }}>{found.map((s) => <div key={s.id} className="ex-row" style={{ cursor: 'pointer' }} onClick={() => setForm({ ...form, student: s })}><div className="ex-row-m"><b>{s.name}</b><small>{s.code} · Lớp {s.class_name}</small></div></div>)}</div>}</>
                            )}
                        </Field>
                        <div className="ex-grid3">
                            <Field label="Từ ngày"><input type="date" className="ex-in" value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} /></Field>
                            <Field label="Đến ngày"><input type="date" className="ex-in" min={form.from_date} value={form.to_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} /></Field>
                            <Field label="Loại"><select className="ex-sel" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                        </div>
                        <Field label="Lý do"><textarea className="ex-in" maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
                        <label className="ex-check"><input type="checkbox" checked={form.approve} onChange={(e) => setForm({ ...form, approve: e.target.checked })} />Duyệt ngay (chuyển buổi vắng thành có phép)</label>
                    </div>
                )}
            </Modal>
        </div>
    );
}