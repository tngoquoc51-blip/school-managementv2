'use client';
import { useState } from 'react';
import { api, LvError, Toast, TYPES, useGet } from '../_lib/lv';

export default function CreateModal({ onClose, onDone, toast }: { onClose: () => void; onDone: () => void; toast: Toast }) {
    const { data: students } = useGet<{ id: number; code: string; full_name: string }[]>('students');
    const today = new Date().toISOString().slice(0, 10);
    const [f, setF] = useState({ student_id: '', leave_type: 'sick', from_date: today, to_date: today, reason: '', auto_approve: true });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!f.student_id || f.reason.trim().length < 3) { toast('Chọn học sinh và nhập lý do (ít nhất 3 ký tự).', 'err', 'Thiếu thông tin'); return; }
        setBusy(true);
        try { await api('', { method: 'POST', body: { ...f, student_id: Number(f.student_id), reason: f.reason.trim() } }); toast(f.auto_approve ? 'Đơn đã được lập và duyệt.' : 'Đơn đã được lập, chờ duyệt.', 'ok', 'Đã lập đơn nghỉ'); onDone(); onClose(); }
        catch (er) { toast((er as LvError).message, 'err', 'Không lập được đơn'); }
        setBusy(false);
    };
    return (
        <div className="lv-ov mid" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <form className="lv-pn lv-f" onSubmit={submit}>
                <div><h2>Lập đơn nghỉ thay phụ huynh</h2><p className="lv-sub">Dùng khi phụ huynh báo nghỉ qua điện thoại hoặc trực tiếp.</p></div>
                <label>Học sinh<select className="lv-sel" value={f.student_id} onChange={(e) => set('student_id', e.target.value)}><option value="">— Chọn học sinh trong lớp —</option>{students?.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.full_name}</option>)}</select></label>
                <label>Loại nghỉ<select className="lv-sel" value={f.leave_type} onChange={(e) => set('leave_type', e.target.value)}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <div className="r2"><label>Từ ngày<input className="lv-in" type="date" value={f.from_date} onChange={(e) => set('from_date', e.target.value)} /></label><label>Đến ngày<input className="lv-in" type="date" min={f.from_date} value={f.to_date} onChange={(e) => set('to_date', e.target.value)} /></label></div>
                <label>Lý do<textarea className="lv-in" style={{ minHeight: 70 }} value={f.reason} maxLength={500} onChange={(e) => set('reason', e.target.value)} /></label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={f.auto_approve} onChange={(e) => set('auto_approve', e.target.checked)} />Duyệt luôn (các buổi vắng không phép trong khoảng ngày sẽ chuyển thành vắng có phép)</label>
                <div className="lv-acts"><button className="lv-btn pri" disabled={busy}>{busy ? 'Đang lưu…' : 'Lập đơn'}</button><button type="button" className="lv-btn" onClick={onClose}>Hủy</button></div>
            </form>
        </div>
    );
}