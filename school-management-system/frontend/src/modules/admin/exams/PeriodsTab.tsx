'use client';

import { useEffect, useState } from 'react';
import { adminExams } from '@/services/adminExams';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { ConfirmDialog, Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Bar, Empty, Field, Spinner } from './ui';
import { STATUS, dmy, errMsg } from './lib';
import type { ExCtx } from './types';

const blank = { code: '', name: '', semester: 1, start_date: '', end_date: '', note: '' };
const NEXT_LABEL: Record<string, string> = { published: 'Công bố', draft: 'Chuyển về nháp', ongoing: 'Bắt đầu thi', closed: 'Kết thúc kỳ thi' };

export default function PeriodsTab({ ctx }: { ctx: ExCtx }) {
    const toast = useToast();
    const [rows, setRows] = useState<any[] | null>(null);
    const [form, setForm] = useState<any | null>(null);
    const [busy, setBusy] = useState(false);
    const [del, setDel] = useState<any | null>(null);
    const [noti, setNoti] = useState<any | null>(null);
    const [msg, setMsg] = useState('');

    useEffect(() => {
        adminExams.periods(ctx.year).then(setRows).catch((e) => { toast.error('Không tải được kỳ thi', errMsg(e)); setRows([]); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ctx.year, ctx.tick]);

    const save = async () => {
        setBusy(true);
        try {
            const body = { ...form, school_year_id: ctx.year, semester: Number(form.semester) };
            form.id ? await adminExams.updatePeriod(form.id, body) : await adminExams.createPeriod(body);
            toast.success(form.id ? 'Đã cập nhật kỳ thi' : 'Đã tạo kỳ thi mới', body.name);
            setForm(null); ctx.bump();
        } catch (e) { toast.error('Không lưu được kỳ thi', errMsg(e)); }
        setBusy(false);
    };

    const move = async (p: any, to: string) => {
        try {
            await adminExams.setStatus(p.id, to);
            toast.success(to === 'published' ? 'Đã công bố kỳ thi' : 'Đã đổi trạng thái', to === 'published' ? 'Giáo viên, GVCN và BGH nhận được thông báo.' : `${p.name} → ${STATUS[to].label}`);
            ctx.bump();
        } catch (e) { toast.error('Không đổi được trạng thái', errMsg(e)); }
    };

    const remove = async () => {
        setBusy(true);
        try { await adminExams.deletePeriod(del.id); toast.success('Đã xóa kỳ thi', del.name); setDel(null); ctx.bump(); }
        catch (e) { toast.error('Không xóa được kỳ thi', errMsg(e)); }
        setBusy(false);
    };

    const sendNoti = async () => {
        setBusy(true);
        try { await adminExams.notify(noti.id, msg || undefined); toast.success('Đã gửi thông báo', 'Hiển thị trong trung tâm thông báo của giáo viên.'); setNoti(null); setMsg(''); }
        catch (e) { toast.error('Không gửi được thông báo', errMsg(e)); }
        setBusy(false);
    };

    if (!rows) return <Spinner />;
    const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-bar-row">
                <div className="ex-grow"><b style={{ fontSize: 16 }}>{rows.length} kỳ thi</b> <span style={{ color: 'var(--ex-mut)' }}>trong năm học đang chọn</span></div>
                <button className="ex-btn pri" onClick={() => setForm({ ...blank })}><Icon name="plus" size={16} />Tạo kỳ thi</button>
            </div>

            {rows.length === 0 ? (
                <div className="ex-card"><Empty icon="layers" title="Chưa có kỳ thi nào" text="Tạo kỳ thi (giữa kỳ, cuối kỳ…), sau đó thêm lịch thi cho từng khối và phân công giám thị."
                                                action={<button className="ex-btn pri" onClick={() => setForm({ ...blank })}><Icon name="plus" size={15} />Tạo kỳ thi đầu tiên</button>} /></div>
            ) : (
                <div className="ex-pcards">
                    {rows.map((p) => (
                        <div key={p.id} className={`ex-pcard s-${p.status}`}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                                <div><Badge tone="indigo">{p.code} · HK{p.semester}</Badge><h3 style={{ marginTop: 8 }}>{p.name}</h3></div>
                                <Badge tone={STATUS[p.status]?.tone || 'slate'}>{STATUS[p.status]?.label}</Badge>
                            </div>
                            <div className="ex-pmeta">
                                <span><Icon name="calendar" size={14} />{dmy(p.start_date)} → {dmy(p.end_date)}</span>
                                <span><Icon name="list" size={14} />{p.schedule_count} lịch thi</span>
                                <span><Icon name="layers" size={14} />{p.grade_count} khối</span>
                            </div>
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}><span style={{ color: 'var(--ex-mut)' }}>Phân phòng & giám thị</span><b>{p.done}/{p.need}</b></div>
                                <Bar value={p.coverage} tone={p.coverage >= 90 ? 'green' : p.coverage > 0 ? 'amber' : 'red'} />
                            </div>
                            <div className="ex-pfoot">
                                <button className="ex-btn sm" onClick={() => { ctx.setPeriodId(p.id); ctx.go('schedule'); }}><Icon name="calendar" size={14} />Lịch thi</button>
                                <button className="ex-btn sm" onClick={() => { ctx.setPeriodId(p.id); ctx.go('assign'); }}><Icon name="door" size={14} />Phân công</button>
                                {(ctx.meta.flow[p.status] || []).map((to: string) => (
                                    <button key={to} className={`ex-btn sm ${to === 'published' ? 'ok' : ''}`} onClick={() => move(p, to)}>{NEXT_LABEL[to]}</button>
                                ))}
                                {p.status !== 'draft' && <button className="ex-ibtn" title="Gửi thông báo" onClick={() => setNoti(p)}><Icon name="info" size={16} /></button>}
                                {p.status !== 'closed' && <button className="ex-ibtn" title="Sửa" onClick={() => setForm({ ...p, note: p.note || '' })}><Icon name="edit" size={16} /></button>}
                                {p.status === 'draft' && <button className="ex-ibtn dng" title="Xóa" onClick={() => setDel(p)}><Icon name="trash" size={16} /></button>}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Sửa kỳ thi' : 'Tạo kỳ thi mới'} subtitle="Kỳ thi mới ở trạng thái bản nháp, chưa hiển thị với giáo viên."
                   footer={<><button className="a-btn" onClick={() => setForm(null)}>Hủy</button><button className="a-btn pri" onClick={save} disabled={busy || !form?.code || !form?.name || !form?.start_date || !form?.end_date}>{busy ? 'Đang lưu…' : 'Lưu kỳ thi'}</button></>}>
                {form && (
                    <div className="ex ex-form" style={{ minHeight: 0 }}>
                        <div className="ex-grid2">
                            <Field label="Mã kỳ thi" hint="Ví dụ: GK1, CK1, GK2, CK2"><input className="ex-in" maxLength={6} value={form.code} onChange={(e) => set('code', e.target.value.toUpperCase())} /></Field>
                            <Field label="Học kỳ"><select className="ex-sel" value={form.semester} onChange={(e) => set('semester', e.target.value)}><option value={1}>Học kỳ 1</option><option value={2}>Học kỳ 2</option></select></Field>
                        </div>
                        <Field label="Tên kỳ thi"><input className="ex-in" maxLength={60} placeholder="Kiểm tra giữa học kỳ 1" value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
                        <div className="ex-grid2">
                            <Field label="Từ ngày"><input type="date" className="ex-in" value={form.start_date} onChange={(e) => set('start_date', e.target.value)} /></Field>
                            <Field label="Đến ngày"><input type="date" className="ex-in" min={form.start_date} value={form.end_date} onChange={(e) => set('end_date', e.target.value)} /></Field>
                        </div>
                        <Field label="Ghi chú nội bộ"><textarea className="ex-in" maxLength={255} value={form.note} onChange={(e) => set('note', e.target.value)} /></Field>
                    </div>
                )}
            </Modal>

            <Modal open={!!noti} onClose={() => setNoti(null)} title="Gửi thông báo kỳ thi" subtitle={noti?.name}
                   footer={<><button className="a-btn" onClick={() => setNoti(null)}>Hủy</button><button className="a-btn pri" onClick={sendNoti} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi thông báo'}</button></>}>
                <div className="ex ex-form" style={{ minHeight: 0 }}>
                    <Field label="Nội dung (bỏ trống để dùng nội dung tự động)" hint="Thông báo hiển thị cho toàn bộ giáo viên, gồm GVCN cn0001–cn0018."><textarea className="ex-in" maxLength={500} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
                </div>
            </Modal>

            <ConfirmDialog open={!!del} danger loading={busy} title="Xóa kỳ thi?" confirmText="Xóa kỳ thi" message={<>Kỳ thi <b>{del?.name}</b> sẽ bị xóa vĩnh viễn. Chỉ xóa được khi kỳ thi không còn lịch thi.</>} onConfirm={remove} onClose={() => setDel(null)} />
        </div>
    );
}