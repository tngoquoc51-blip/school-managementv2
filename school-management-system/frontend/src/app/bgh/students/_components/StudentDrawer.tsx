'use client';
import { useEffect, useState } from 'react';
import { api, ApiError, fmtDate, Hub } from '../_lib/api';

const EV: Record<string, string> = { admission: 'Nhập học', transfer_in: 'Chuyển đến', repeat: 'Học lại', move: 'Chuyển lớp', graduate: 'Tốt nghiệp', update: 'Cập nhật hồ sơ' };

export default function StudentDrawer({ id, hub, readOnly, onClose, onChanged, toast }: { id: number; hub: Hub; readOnly?: boolean; onClose: () => void; onChanged: () => void; toast: (m: string, k?: 'ok' | 'err', t?: string) => void }) {
    const [d, setD] = useState<any>(null);
    const [edit, setEdit] = useState<{ full_name: string; gender: string; birth_date: string } | null>(null);
    const [target, setTarget] = useState('');
    const [busy, setBusy] = useState(false);
    const [pw, setPw] = useState<{ username: string; temporary_password: string } | null>(null);

    const load = () => api(String(id)).then((r) => setD(r.data)).catch((e) => { toast(e.message, 'err', 'Không tải được hồ sơ'); onClose(); });
    useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

    const run = async (fn: () => Promise<any>, okMsg: string) => {
        setBusy(true);
        try { await fn(); toast(okMsg, 'ok'); onChanged(); await load(); setEdit(null); } catch (e) { toast((e as ApiError).message, 'err', 'Thao tác không thành công'); }
        setBusy(false);
    };
    if (!d) return <div className="sh-ov"><div className="sh-pn"><div className="sh-empty">Đang tải hồ sơ…</div></div></div>;

    const s = d.student, cur = d.current_class, gone = s.status !== 'active';
    const options = hub.classes.filter((c) => cur && c.grade === cur.grade && c.id !== cur.class_id && c.students < c.capacity);

    return (
        <div className="sh-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <aside className="sh-pn">
                <h2>{s.full_name}</h2>
                <p className="sh-sub">{s.code} · {gone ? `Đã tốt nghiệp năm ${s.graduation_year}` : cur ? `Lớp ${cur.class_name}` : 'Chưa xếp lớp'}</p>
                {edit ? (
                    <div className="sh-f">
                        <label>Họ và tên<input className="sh-in" value={edit.full_name} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })} /></label>
                        <div className="r2">
                            <label>Giới tính<select className="sh-sel" value={edit.gender} onChange={(e) => setEdit({ ...edit, gender: e.target.value })}><option>Nam</option><option>Nữ</option></select></label>
                            <label>Ngày sinh<input className="sh-in" type="date" value={edit.birth_date.slice(0, 10)} onChange={(e) => setEdit({ ...edit, birth_date: e.target.value })} /></label>
                        </div>
                        <div className="sh-acts"><button className="sh-btn pri" disabled={busy} onClick={() => run(() => api(String(id), { method: 'PUT', body: edit }), 'Đã lưu hồ sơ')}>Lưu</button><button className="sh-btn" onClick={() => setEdit(null)}>Hủy</button></div>
                    </div>
                ) : (
                    <dl className="sh-kv">
                        <dt>Giới tính</dt><dd>{s.gender}</dd><dt>Ngày sinh</dt><dd>{fmtDate(s.birth_date)}</dd><dt>Năm nhập học</dt><dd>{s.admission_year}</dd>
                        <dt>Tài khoản</dt><dd>{d.account ? `${d.account.username} (${d.account.status})` : 'Chưa có'}</dd>
                        <dt>Học phí</dt><dd>{d.invoices?.count ?? 0} hóa đơn</dd>
                        <dt>Điểm TB</dt><dd>HK1: {d.grades?.avg_hk1 ?? '—'} · HK2: {d.grades?.avg_hk2 ?? '—'}</dd>
                    </dl>
                )}

                <h3 className="sh-h3">Tài khoản đăng nhập</h3>
                <div className="sh-acc">
                    <div><b>{d.account ? d.account.username : 'Chưa có tài khoản'}</b>{d.account && <span>{d.account.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}{d.account.last_login_at ? ` · đăng nhập gần nhất ${fmtDate(d.account.last_login_at)}` : ''}</span>}</div>
                    {!readOnly && !gone && (
                        <div className="sh-acts" style={{ margin: 0 }}>
                            <button className="sh-btn" disabled={busy} onClick={() => { if (confirm(d.account ? 'Cấp lại mật khẩu tạm cho học sinh này?' : 'Tạo tài khoản cho học sinh này?')) run(async () => { const r = await api<{ username: string; temporary_password: string }>(`${id}/reset-password`, { method: 'POST' }); setPw(r.data); }, d.account ? 'Đã cấp lại mật khẩu' : 'Đã tạo tài khoản'); }}>{d.account ? 'Cấp lại mật khẩu' : 'Tạo tài khoản'}</button>
                            {d.account && <button className={`sh-btn ${d.account.status === 'active' ? 'bad' : ''}`} disabled={busy} onClick={() => run(() => api(`${id}/account`, { method: 'POST', body: { lock: d.account.status === 'active' } }), d.account.status === 'active' ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản')}>{d.account.status === 'active' ? 'Khóa' : 'Mở khóa'}</button>}
                        </div>
                    )}
                </div>
                {pw && <div className="sh-pass">Tên đăng nhập: <b>{pw.username}</b><br />Mật khẩu tạm: <code>{pw.temporary_password}</code><br /><small>Ghi lại ngay — hệ thống không hiển thị lại. Học sinh phải đổi mật khẩu khi đăng nhập lần đầu.</small></div>}

                <h3 className="sh-h3">Quá trình học</h3>
                <div className="sh-tl">{d.enrollments.map((e: any) => <div key={e.school_year_id}><b>{e.year_label}</b> — lớp {e.class_name}</div>)}{!d.enrollments.length && <span>Chưa có dữ liệu.</span>}</div>
                <h3 className="sh-h3">Nhật ký</h3>
                <div className="sh-tl">{d.events.map((e: any, i: number) => (
                    <div key={i}><b>{EV[e.type] ?? e.type}</b>{e.from_class || e.to_class ? ` ${e.from_class ?? ''}${e.from_class && e.to_class ? ' → ' : ''}${e.to_class ?? ''}` : ''}<small>{fmtDate(e.created_at)}{e.staff_name ? ` · ${e.staff_name}` : ''}{e.note ? ` · ${e.note}` : ''}</small></div>))}
                    {!d.events.length && <span>Chưa có nhật ký.</span>}</div>

                {!readOnly && !gone && !edit && (
                    <>
                        <h3 className="sh-h3">Chuyển lớp</h3>
                        <div className="sh-bar"><select className="sh-sel" value={target} onChange={(e) => setTarget(e.target.value)}><option value="">Chọn lớp cùng khối còn chỗ…</option>
                            {options.map((c) => <option key={c.id} value={c.id}>{c.name}{c.reserve ? ' (dự phòng)' : ''} — còn {c.capacity - c.students} chỗ</option>)}</select>
                            <button className="sh-btn pri" disabled={!target || busy} onClick={() => run(() => api(`${id}/move`, { method: 'POST', body: { class_id: Number(target) } }), 'Đã chuyển lớp')}>Chuyển</button></div>
                        <div className="sh-acts">
                            <button className="sh-btn" onClick={() => setEdit({ full_name: s.full_name, gender: s.gender, birth_date: s.birth_date })}>Sửa hồ sơ</button>
                            <button className="sh-btn bad" disabled={busy} onClick={() => { if (confirm(`Xóa học sinh ${s.full_name}? Chỉ xóa được khi chưa có điểm và hóa đơn.`)) run(async () => { await api(String(id), { method: 'DELETE' }); onClose(); }, 'Đã xóa học sinh'); }}>Xóa</button>
                        </div>
                    </>
                )}
                <div className="sh-acts"><button className="sh-btn" onClick={onClose}>Đóng</button></div>
            </aside>
        </div>
    );
}