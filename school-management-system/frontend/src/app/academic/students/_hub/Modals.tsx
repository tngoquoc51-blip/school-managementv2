'use client';
import { useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Modal } from '../../_components/ui';
import { hub } from './hubApi';

type Cls = { id: number; name: string; grade: number; capacity: number; count: number };

/* ---------- Xác nhận thao tác ---------- */
export function Confirm({ title, text, okText = 'Xác nhận', danger, onOk, onClose }: { title: string; text: string; okText?: string; danger?: boolean; onOk: () => Promise<void>; onClose: () => void }) {
    const [busy, setBusy] = useState(false);
    return (
        <Modal title={title} onClose={onClose} foot={<><button className="ac-btn ghost" onClick={onClose}>Hủy</button>
            <button className={`ac-btn ${danger ? 'danger' : ''}`} disabled={busy} onClick={async () => { setBusy(true); try { await onOk(); } finally { setBusy(false); } }}>{busy ? 'Đang xử lý…' : okText}</button></>}>
            <p style={{ margin: 0, lineHeight: 1.6 }}>{text}</p>
        </Modal>
    );
}

/* ---------- Chuyển lớp ---------- */
export function TransferModal({ student, classes, onClose, onDone, fail }: { student: { code: string; full_name: string; class_id: number; class_name: string; grade: number }; classes: Cls[]; onClose: () => void; onDone: (msg: string) => void; fail: (m: string) => void }) {
    const [to, setTo] = useState(''); const [busy, setBusy] = useState(false);
    const opts = classes.filter((c) => c.id !== student.class_id);
    const sel = classes.find((c) => String(c.id) === to);
    const submit = async () => {
        if (!to) return;
        setBusy(true);
        try { const r = await hub.transfer(student.code, Number(to)); onDone(r.message); } catch (e: any) { fail(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal title="Chuyển lớp" onClose={onClose} foot={<><button className="ac-btn ghost" onClick={onClose}>Hủy</button><button className="ac-btn" disabled={!to || busy} onClick={submit}>{busy ? 'Đang chuyển…' : 'Chuyển lớp'}</button></>}>
            <div className="sh-form">
                <p style={{ margin: 0 }}><b>{student.full_name}</b> ({student.code}) đang học lớp <b>{student.class_name}</b>.</p>
                <label>Chuyển sang lớp
                    <select className="ac-sel" value={to} onChange={(e) => setTo(e.target.value)} autoFocus>
                        <option value="">— Chọn lớp —</option>
                        {[10, 11, 12].map((g) => <optgroup key={g} label={`Khối ${g}`}>{opts.filter((c) => c.grade === g).map((c) => <option key={c.id} value={c.id} disabled={c.count >= c.capacity}>{c.name} ({c.count}/{c.capacity}){c.count >= c.capacity ? ' – đã đủ' : ''}</option>)}</optgroup>)}
                    </select>
                </label>
                {sel && sel.grade !== student.grade && <div className="sh-note warn">Lớp đích khác khối ({sel.grade}) với lớp hiện tại ({student.grade}). Hãy chắc chắn đây là chuyển khối có chủ đích.</div>}
                <div className="sh-note">Điểm số đã nhập của học sinh sẽ được chuyển theo lớp mới. Thao tác được ghi vào nhật ký hồ sơ.</div>
            </div>
        </Modal>
    );
}

/* ---------- Thêm học sinh ---------- */
export function CreateModal({ classes, onClose, onDone, fail }: { classes: Cls[]; onClose: () => void; onDone: (r: any) => void; fail: (m: string) => void }) {
    const [f, setF] = useState({ full_name: '', gender: 'Nam', birth_date: '', class_id: '', phone: '' });
    const [err, setErr] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
    const set = (k: string, v: string) => { setF((p) => ({ ...p, [k]: v })); setErr((p) => ({ ...p, [k]: '' })); };
    const submit = async () => {
        const e: Record<string, string> = {};
        if (f.full_name.trim().split(/\s+/).length < 2) e.full_name = 'Nhập đầy đủ họ và tên (ít nhất 2 từ).';
        if (!f.birth_date) e.birth_date = 'Chọn ngày sinh.';
        if (!f.class_id) e.class_id = 'Chọn lớp.';
        if (f.phone && !/^0\d{9}$/.test(f.phone)) e.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.';
        setErr(e); if (Object.keys(e).length) return;
        setBusy(true);
        try { const r = await hub.create({ ...f, class_id: Number(f.class_id), phone: f.phone || null }); onDone(r); }
        catch (x: any) { if (x instanceof ApiError && x.errors) setErr(x.errors); fail(x.message); } finally { setBusy(false); }
    };
    const fld = (k: string, label: string, el: React.ReactNode) => <label>{label}{el}{err[k] && <small className="sh-err">{err[k]}</small>}</label>;
    return (
        <Modal title="Thêm học sinh mới" onClose={onClose} foot={<><button className="ac-btn ghost" onClick={onClose}>Hủy</button><button className="ac-btn" disabled={busy} onClick={submit}>{busy ? 'Đang lưu…' : 'Tạo hồ sơ'}</button></>}>
            <div className="sh-form">
                {fld('full_name', 'Họ và tên *', <input className="ac-in" value={f.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="VD: Nguyễn Minh Anh" autoFocus />)}
                <div className="sh-row2">
                    {fld('gender', 'Giới tính *', <select className="ac-sel" value={f.gender} onChange={(e) => set('gender', e.target.value)}><option>Nam</option><option>Nữ</option></select>)}
                    {fld('birth_date', 'Ngày sinh *', <input className="ac-in" type="date" value={f.birth_date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set('birth_date', e.target.value)} />)}
                </div>
                {fld('class_id', 'Lớp *', <select className="ac-sel" value={f.class_id} onChange={(e) => set('class_id', e.target.value)}>
                    <option value="">— Chọn lớp —</option>
                    {[10, 11, 12].map((g) => <optgroup key={g} label={`Khối ${g}`}>{classes.filter((c) => c.grade === g).map((c) => <option key={c.id} value={c.id} disabled={c.count >= c.capacity}>{c.name} ({c.count}/{c.capacity})</option>)}</optgroup>)}
                </select>)}
                {fld('phone', 'Số điện thoại (không bắt buộc)', <input className="ac-in" inputMode="numeric" maxLength={10} value={f.phone} onChange={(e) => set('phone', e.target.value.replace(/\D/g, ''))} placeholder="0xxxxxxxxx" />)}
                <div className="sh-note">Hệ thống tự sinh mã học sinh, tạo tài khoản đăng nhập (tên đăng nhập = mã học sinh) với mật khẩu mặc định; học sinh phải đổi mật khẩu ở lần đăng nhập đầu.</div>
            </div>
        </Modal>
    );
}