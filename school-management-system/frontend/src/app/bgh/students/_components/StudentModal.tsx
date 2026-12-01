'use client';
import { useState } from 'react';
import { api, ApiError, Hub } from '../_lib/api';

type Done = { code: string; class_name: string; reserve: boolean; username: string | null; temporary_password: string | null };

export default function StudentModal({ hub, onClose, onDone, toast }: { hub: Hub; onClose: () => void; onDone: () => void; toast: (m: string, k?: 'ok' | 'err', t?: string) => void }) {
    const [f, setF] = useState({ full_name: '', gender: 'Nam', birth_date: '', type: 'admission', grade: '10', note: '', create_account: true });
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<Done | null>(null);
    const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));
    const grade = f.type === 'admission' ? 10 : Number(f.grade);
    const left = hub.classes.filter((c) => c.grade === grade).reduce((a, c) => a + Math.max(0, c.capacity - c.students), 0);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (f.full_name.trim().length < 2 || !f.birth_date) { toast('Nhập đủ họ tên và ngày sinh.', 'err', 'Thiếu thông tin'); return; }
        setBusy(true);
        try {
            const r = await api<Done>('', { method: 'POST', body: { ...f, grade } });
            setDone(r.data); toast(`Xếp vào lớp ${r.data.class_name}`, 'ok', `Đã thêm ${f.full_name}`); onDone();
        } catch (er) { toast((er as ApiError).message, 'err', 'Không thêm được'); }
        setBusy(false);
    };

    return (
        <div className="sh-ov mid" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="sh-pn">
                {done ? (
                    <>
                        <h2>✅ Đã thêm học sinh</h2>
                        <p className="sh-sub">Mã học sinh được cấp tự động theo năm {hub.year.start}.</p>
                        <dl className="sh-kv"><dt>Mã học sinh</dt><dd>{done.code}</dd><dt>Lớp được xếp</dt><dd>{done.class_name}{done.reserve ? ' (lớp dự phòng)' : ''}</dd>
                            {done.username && <><dt>Tài khoản</dt><dd>{done.username}</dd><dt>Mật khẩu tạm</dt><dd>{done.temporary_password}</dd></>}</dl>
                        {done.temporary_password && <div className="sh-note w">Hãy ghi lại mật khẩu tạm này — hệ thống sẽ không hiển thị lại. Học sinh phải đổi mật khẩu khi đăng nhập lần đầu.</div>}
                        <div className="sh-acts"><button className="sh-btn pri" onClick={onClose}>Xong</button></div>
                    </>
                ) : (
                    <form className="sh-f" onSubmit={submit}>
                        <div><h2>Thêm học sinh</h2><p className="sh-sub">Mã tiếp theo dự kiến: <b>{hub.next_code}</b> · Năm học {hub.year.label}</p></div>
                        <label>Họ và tên<input className="sh-in" value={f.full_name} onChange={(e) => set('full_name', e.target.value)} autoFocus /></label>
                        <div className="r2">
                            <label>Giới tính<select className="sh-sel" value={f.gender} onChange={(e) => set('gender', e.target.value)}><option>Nam</option><option>Nữ</option></select></label>
                            <label>Ngày sinh<input className="sh-in" type="date" value={f.birth_date} onChange={(e) => set('birth_date', e.target.value)} /></label>
                        </div>
                        <div className="r2">
                            <label>Hình thức<select className="sh-sel" value={f.type} onChange={(e) => set('type', e.target.value)}>
                                <option value="admission">Nhập học lớp 10</option><option value="transfer_in">Chuyển đến</option><option value="repeat">Học lại (lưu ban)</option></select></label>
                            <label>Khối<select className="sh-sel" value={grade} disabled={f.type === 'admission'} onChange={(e) => set('grade', e.target.value)}><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select></label>
                        </div>
                        <label>Ghi chú<input className="sh-in" value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="Trường cũ, lý do chuyển…" /></label>
                        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={f.create_account} onChange={(e) => set('create_account', e.target.checked)} />Tạo tài khoản cổng học sinh</label>
                        <div className={`sh-note ${left === 0 ? 'w' : ''}`}>{left === 0 ? `Khối ${grade} đã đủ chỗ (kể cả lớp dự phòng) nên không thể nhận thêm.` : `Khối ${grade} còn ${left} chỗ. Hệ thống xếp vào lớp chính còn chỗ; hết chỗ sẽ xếp vào lớp dự phòng ${grade}A7.`}</div>
                        <div className="sh-acts"><button className="sh-btn pri" disabled={busy || left === 0}>{busy ? 'Đang lưu…' : 'Thêm học sinh'}</button><button type="button" className="sh-btn" onClick={onClose}>Hủy</button></div>
                    </form>
                )}
            </div>
        </div>
    );
}