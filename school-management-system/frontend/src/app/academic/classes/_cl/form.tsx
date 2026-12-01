'use client';
// Hộp thoại: tạo / sửa lớp · phân công GVCN (có hoán đổi) · chuyển lớp / xếp lớp hàng loạt.
import React, { useEffect, useState } from 'react';
import { Btn, Field, Ico, Modal, Pill, cl, useCl, useDebounced, type ClassRow, type Detail } from './lib';

const empty = (cap: number) => ({ name: '', grade: '10', room: '', capacity: String(cap), status: 'active', homeroom_teacher_id: '', shift: 'morning', track: '', class_phone: '', class_email: '', group_url: '', motto: '', description: '' });

export function ClassForm({ open, editId, onClose }: { open: boolean; editId: number | null; onClose: () => void }) {
    const { meta, toast, bump } = useCl(); const [f, setF] = useState(empty(meta.settings.default_capacity)); const [top, setTop] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState<Record<string, string>>({});
    const free = meta.teachers.filter((t) => !t.class_name);
    useEffect(() => {
        if (!open) return; setTop(''); setErr({});
        if (!editId) { setF(empty(meta.settings.default_capacity)); return; }
        cl<Detail>(`classes/${editId}`).then((d) => setF({ name: d.class.name, grade: String(d.class.grade), room: d.class.room || '', capacity: String(d.class.capacity), status: d.class.status, homeroom_teacher_id: '', shift: d.info?.shift || 'morning', track: d.info?.track || '',
            class_phone: d.info?.class_phone || '', class_email: d.info?.class_email || '', group_url: d.info?.group_url || '', motto: d.info?.motto || '', description: d.info?.description || '' })).catch((e) => setTop(e.message));
    }, [open, editId, meta.settings.default_capacity]);
    const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
    const save = async () => {
        const e: Record<string, string> = {}; const name = f.name.trim().toUpperCase();
        if (!name) e.name = 'Hãy nhập tên lớp.'; else if (!name.startsWith(f.grade)) e.name = `Tên lớp phải bắt đầu bằng ${f.grade}.`;
        const cap = Number(f.capacity); if (!cap || cap < 10 || cap > 60) e.capacity = 'Từ 10 đến 60.';
        if (f.class_email && !/^\S+@\S+\.\S+$/.test(f.class_email)) e.class_email = 'Email không hợp lệ.'; if (f.group_url && !/^https?:\/\//i.test(f.group_url)) e.group_url = 'Phải bắt đầu bằng http(s)://';
        setErr(e); if (Object.keys(e).length) { setTop('Vui lòng kiểm tra các trường được đánh dấu đỏ.'); return; }
        setBusy(true); setTop('');
        try {
            const body = { ...f, name, grade: Number(f.grade), capacity: cap, homeroom_teacher_id: Number(f.homeroom_teacher_id) || null };
            if (editId) await cl(`classes/${editId}`, { method: 'PUT', body }); else await cl('classes', { method: 'POST', body });
            toast(editId ? 'Đã lưu thay đổi.' : `Đã tạo lớp ${name}.`); bump(); onClose();
        } catch (x: any) { setTop(x.message); } finally { setBusy(false); }
    };
    return (
        <Modal open={open} onClose={onClose} wide title={editId ? `Sửa lớp ${f.name}` : 'Thêm lớp mới'} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="check" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : editId ? 'Lưu thay đổi' : 'Tạo lớp'}</Btn></>}>
            <div className="cl-form">
                {top && <div className="cl-warnbox" style={{ gridColumn: '1 / -1' }}><Ico n="warn" s={16} /><span>{top}</span></div>}
                <Field label="Khối" req span={2}><select value={f.grade} onChange={(e) => set('grade', e.target.value)} disabled={!!editId}><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select></Field>
                <Field label="Tên lớp" req error={err.name} span={2} hint="Ví dụ: 10A1, 11B2"><input value={f.name} maxLength={10} onChange={(e) => set('name', e.target.value.toUpperCase())} /></Field>
                <Field label="Phòng học" span={2}><input value={f.room} maxLength={30} onChange={(e) => set('room', e.target.value)} /></Field>
                <Field label="Sĩ số tối đa" req error={err.capacity} span={2}><input type="number" min={10} max={60} value={f.capacity} onChange={(e) => set('capacity', e.target.value)} /></Field>
                <Field label="Buổi học" span={2}><select value={f.shift} onChange={(e) => set('shift', e.target.value)}>{Object.entries(meta.shifts).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label="Ban / tổ hợp môn" span={2}><input value={f.track} maxLength={60} onChange={(e) => set('track', e.target.value)} placeholder="KHTN, KHXH, cơ bản…" /></Field>
                {!editId ? <Field label="Giáo viên chủ nhiệm" span={6} hint={free.length ? `${free.length} giáo viên chưa chủ nhiệm lớp nào` : 'Mọi giáo viên đã có lớp – có thể phân công sau'}><select value={f.homeroom_teacher_id} onChange={(e) => set('homeroom_teacher_id', e.target.value)}><option value="">— Phân công sau —</option>{free.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}</select></Field>
                    : <Field label="Trạng thái lớp" span={6}><select value={f.status} onChange={(e) => set('status', e.target.value)}><option value="active">Đang hoạt động</option><option value="inactive">Ngừng hoạt động</option></select></Field>}
                <Field label="Điện thoại lớp" span={2}><input value={f.class_phone} maxLength={20} onChange={(e) => set('class_phone', e.target.value)} /></Field>
                <Field label="Email lớp" error={err.class_email} span={4}><input value={f.class_email} onChange={(e) => set('class_email', e.target.value)} /></Field>
                <Field label="Liên kết nhóm lớp (Zalo / Facebook)" error={err.group_url} span={6}><input value={f.group_url} onChange={(e) => set('group_url', e.target.value)} placeholder="https://zalo.me/g/…" /></Field>
                <Field label="Phương châm của lớp" span={6}><input value={f.motto} maxLength={160} onChange={(e) => set('motto', e.target.value)} /></Field>
                <Field label="Mô tả" span={6}><textarea rows={3} value={f.description} maxLength={600} onChange={(e) => set('description', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

export function HomeroomModal({ open, cls, preTeacher, onClose }: { open: boolean; cls: ClassRow | null; preTeacher?: number | null; onClose: () => void }) {
    const { meta, toast, bump } = useCl(); const [t, setT] = useState(''); const [swap, setSwap] = useState(false); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    useEffect(() => { if (open) { setT(preTeacher ? String(preTeacher) : ''); setSwap(false); setReason(''); setErr(''); } }, [open, preTeacher, cls?.id]);
    if (!cls) return null;
    const tch = meta.teachers.find((x) => String(x.id) === t); const other = tch?.class_name && tch.class_name !== cls.name ? tch.class_name : null;
    const go = async (clear: boolean) => {
        if (!clear && !t) { setErr('Hãy chọn giáo viên.'); return; } if (other && !swap && !clear) { setErr(`Giáo viên này đang chủ nhiệm lớp ${other}. Tích “hoán đổi” để đổi chỗ hai lớp.`); return; }
        setBusy(true); setErr('');
        try { await cl(`classes/${cls.id}/homeroom`, { method: 'POST', body: { teacher_id: clear ? 0 : Number(t), swap, reason } }); toast(clear ? `Đã gỡ GVCN lớp ${cls.name}.` : `Đã phân công GVCN lớp ${cls.name}.`); bump(); onClose(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal open={open} onClose={onClose} title={`Phân công chủ nhiệm lớp ${cls.name}`} foot={<>{cls.teacher_id && <Btn kind="danger" onClick={() => go(true)} disabled={busy}>Gỡ GVCN</Btn>}<Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="check" onClick={() => go(false)} disabled={busy}>{busy ? 'Đang lưu…' : 'Phân công'}</Btn></>}>
            <div className="cl-form">
                {err && <div className="cl-warnbox" style={{ gridColumn: '1 / -1' }}><Ico n="warn" s={16} /><span>{err}</span></div>}
                <div className="cl-note" style={{ gridColumn: '1 / -1' }}>GVCN hiện tại: <b>{cls.teacher_name || 'chưa có'}</b> · {cls.n} học sinh</div>
                <Field label="Giáo viên chủ nhiệm mới" req span={6}><select value={t} onChange={(e) => setT(e.target.value)}><option value="">— Chọn giáo viên —</option>{meta.teachers.map((x) => <option key={x.id} value={x.id} disabled={x.id === cls.teacher_id}>{x.name} ({x.code}){x.class_name ? ` – đang CN ${x.class_name}` : ' – chưa chủ nhiệm'}</option>)}</select></Field>
                {other && <label className="cl-chk" style={{ gridColumn: '1 / -1' }}><input type="checkbox" checked={swap} onChange={(e) => setSwap(e.target.checked)} /><span>Hoán đổi chủ nhiệm: lớp {other} sẽ nhận {cls.teacher_name ? `GVCN hiện tại (${cls.teacher_name})` : 'trạng thái chưa có GVCN'}</span></label>}
                <Field label="Lý do (ghi vào nhật ký)" span={6}><input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Nghỉ thai sản, điều chuyển công tác…" /></Field>
            </div>
        </Modal>
    );
}

type Found = { id: number; code: string; name: string; gender: string; status: string; class_id: number | null; class_name: string | null };
export function MoveModal({ open, ids0, from, onClose }: { open: boolean; ids0: number[]; from: number | null; onClose: () => void }) {
    const { meta, toast, bump } = useCl(); const [to, setTo] = useState(''); const [reason, setReason] = useState(''); const [force, setForce] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [needForce, setNeedForce] = useState(false);
    const [picked, setPicked] = useState<Found[]>([]); const [q, setQ] = useState(''); const dq = useDebounced(q); const [found, setFound] = useState<Found[]>([]);
    useEffect(() => { if (open) { setTo(from ? String(from) : ''); setReason(''); setForce(false); setErr(''); setNeedForce(false); setPicked([]); setQ(''); setFound([]); } }, [open, from, ids0]);
    useEffect(() => { if (!open || ids0.length || dq.trim().length < 2) { setFound([]); return; } cl<{ data: Found[] }>(`students?q=${encodeURIComponent(dq.trim())}`).then((r) => setFound(r.data)).catch(() => setFound([])); }, [dq, open, ids0.length]);
    const ids = ids0.length ? ids0 : picked.map((p) => p.id);
    const target = meta.classes.find((c) => String(c.id) === to);
    const go = async () => {
        if (!ids.length) { setErr('Hãy chọn ít nhất một học sinh.'); return; } setBusy(true); setErr('');
        try { const r = await cl<{ moved: number }>('move', { method: 'POST', body: { student_ids: ids, to_class_id: Number(to) || 0, reason, force } });
            toast(r.moved ? `Đã chuyển ${r.moved} học sinh${target ? ` sang lớp ${target.name}` : ' ra khỏi lớp'}.` : 'Không có học sinh nào cần chuyển.'); bump(); onClose(); }
        catch (e: any) { setErr(e.message); if (/vượt sĩ số/.test(e.message)) setNeedForce(true); } finally { setBusy(false); }
    };
    return (
        <Modal open={open} onClose={onClose} wide title="Chuyển lớp / xếp lớp" foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="swap" onClick={go} disabled={busy}>{busy ? 'Đang chuyển…' : `Chuyển ${ids.length || ''} học sinh`}</Btn></>}>
            <div className="cl-form">
                {err && <div className="cl-warnbox" style={{ gridColumn: '1 / -1' }}><Ico n="warn" s={16} /><span>{err}</span></div>}
                {ids0.length > 0 ? <div className="cl-note" style={{ gridColumn: '1 / -1' }}>Đã chọn <b>{ids0.length}</b> học sinh.</div> : (
                    <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8 }}>
                        <label className="cl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm học sinh theo tên hoặc mã (ít nhất 2 ký tự)…" /></label>
                        {found.length > 0 && <div className="cl-pick" style={{ maxHeight: 170 }}>{found.filter((x) => !picked.some((p) => p.id === x.id)).map((x) => <button type="button" key={x.id} className="cl-chip" onClick={() => setPicked([...picked, x])}>{x.name} · {x.class_name || 'chưa xếp lớp'}</button>)}</div>}
                        {picked.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{picked.map((p) => <Pill key={p.id} c="info">{p.name} ({p.class_name || '—'}) <button type="button" aria-label="Bỏ" className="cl-pillx" onClick={() => setPicked(picked.filter((x) => x.id !== p.id))}>×</button></Pill>)}</div>}
                    </div>)}
                <Field label="Chuyển tới" req span={6}><select value={to} onChange={(e) => { setTo(e.target.value); setNeedForce(false); setForce(false); }}><option value="">Rút khỏi lớp (chưa xếp lớp)</option>{[10, 11, 12].map((g) => <optgroup key={g} label={`Khối ${g}`}>{meta.classes.filter((c) => c.grade === g && c.status === 'active').map((c) => <option key={c.id} value={c.id}>{c.name} (tối đa {c.capacity})</option>)}</optgroup>)}</select></Field>
                <Field label="Lý do chuyển (ghi vào nhật ký)" span={6}><input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Cân đối sĩ số, nguyện vọng của phụ huynh, chuyển trường vào…" /></Field>
                {needForce && <label className="cl-chk" style={{ gridColumn: '1 / -1' }}><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /><span>Vẫn chuyển dù vượt sĩ số tối đa</span></label>}
                <div className="cl-note" style={{ gridColumn: '1 / -1' }}>Chuyển lớp sẽ gỡ học sinh khỏi ban cán sự và tổ của lớp cũ. Điểm và chuyên cần đã ghi vẫn được giữ nguyên.</div>
            </div>
        </Modal>
    );
}