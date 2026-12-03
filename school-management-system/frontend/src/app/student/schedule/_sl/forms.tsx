'use client';
// Các cửa sổ thao tác: Xin nghỉ học · Ghi chú · Báo sai lịch · Tùy chọn hiển thị.
import React, { useEffect, useState } from 'react';
import { Btn, Field, LEAVE_T, Modal, NOTE_COLORS, NoteRow, Prefs, REPORT_K, WD_LABEL, addDays, sl, useSl } from './lib';

const today = (m: { today: string }) => m.today;

export function LeaveModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { meta, toast, bump } = useSl(); const [f, setF] = useState({ leave_type: 'sick', from_date: '', to_date: '', reason: '' }); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    useEffect(() => { if (open) { setF({ leave_type: 'sick', from_date: today(meta), to_date: today(meta), reason: '' }); setErr(''); } }, [open, meta]);
    const save = async () => {
        setErr(''); if (f.reason.trim().length < 5) return setErr('Hãy nhập lý do nghỉ (ít nhất 5 ký tự).'); if (f.to_date < f.from_date) return setErr('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
        setBusy(true); try { const r = await sl<{ message: string }>('leaves', { method: 'POST', body: f }); toast(r.message); onClose(); bump(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal open={open} onClose={onClose} title="Xin nghỉ học" foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="send" onClick={save} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi đơn'}</Btn></>}>
            <div className="sl-form">
                <Field label="Loại nghỉ" span={12}><select value={f.leave_type} onChange={(e) => setF({ ...f, leave_type: e.target.value })}>{Object.entries(LEAVE_T).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label="Từ ngày" span={6} req><input type="date" value={f.from_date} min={addDays(meta.today, -3)} onChange={(e) => setF({ ...f, from_date: e.target.value, to_date: e.target.value > f.to_date ? e.target.value : f.to_date })} /></Field>
                <Field label="Đến ngày" span={6} req><input type="date" value={f.to_date} min={f.from_date} onChange={(e) => setF({ ...f, to_date: e.target.value })} /></Field>
                <Field label="Lý do" span={12} req hint="Giáo viên chủ nhiệm sẽ xem và duyệt đơn."><textarea rows={4} maxLength={500} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Ví dụ: Em bị sốt, đi khám bệnh…" /></Field>
            </div>
            {err && <p className="sl-err" role="alert">{err}</p>}
        </Modal>
    );
}

export function NoteModal({ open, init, onClose }: { open: boolean; init: Partial<NoteRow> | null; onClose: () => void }) {
    const { meta, toast, bump } = useSl(); const blank = { title: '', content: '', note_date: '', period: '' as number | '', class_subject_id: null as number | null, color: 'blue', pinned: false, remind_at: '' };
    const [f, setF] = useState(blank); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    useEffect(() => { if (open) { setErr(''); setF({ ...blank, title: init?.title || '', content: init?.content || '', note_date: init?.note_date || '', period: (init?.period as number) || '', class_subject_id: init?.class_subject_id ?? null, color: init?.color || 'blue', pinned: !!init?.pinned, remind_at: init?.remind_at ? init.remind_at.replace(' ', 'T').slice(0, 16) : '' }); } }, [open]); // eslint-disable-line
    const save = async () => {
        setErr(''); if (!f.title.trim()) return setErr('Hãy nhập tiêu đề ghi chú.');
        const body = { title: f.title, content: f.content || null, note_date: f.note_date || null, period: f.period || null, class_subject_id: f.class_subject_id, color: f.color, pinned: f.pinned, remind_at: f.remind_at ? f.remind_at.replace('T', ' ') + ':00' : null };
        setBusy(true); try { const r = await sl<{ message: string }>(init?.id ? `notes/${init.id}` : 'notes', { method: init?.id ? 'PUT' : 'POST', body }); toast(r.message); onClose(); bump(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal open={open} onClose={onClose} title={init?.id ? 'Sửa ghi chú' : 'Thêm ghi chú'} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="check" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu ghi chú'}</Btn></>}>
            <div className="sl-form">
                <Field label="Tiêu đề" span={12} req><input value={f.title} maxLength={160} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ví dụ: Mang máy tính Casio" autoFocus /></Field>
                <Field label="Nội dung" span={12}><textarea rows={3} maxLength={2000} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} /></Field>
                <Field label="Ngày" span={4}><input type="date" value={f.note_date} onChange={(e) => setF({ ...f, note_date: e.target.value })} /></Field>
                <Field label="Gắn vào tiết" span={4}><select value={f.period} onChange={(e) => setF({ ...f, period: e.target.value ? Number(e.target.value) : '' })}><option value="">Cả ngày</option>{meta.periods.map((p) => <option key={p.no} value={p.no}>Tiết {p.no} ({p.start})</option>)}</select></Field>
                <Field label="Nhắc lúc" span={4}><input type="datetime-local" value={f.remind_at} onChange={(e) => setF({ ...f, remind_at: e.target.value })} /></Field>
                <Field label="Màu" span={8}><div className="sl-colors">{Object.entries(NOTE_COLORS).map(([k, c]) => <button type="button" key={k} className={f.color === k ? 'on' : ''} style={{ background: c }} onClick={() => setF({ ...f, color: k })} aria-label={k} />)}</div></Field>
                <Field label="Ghim" span={4}><label className="sl-chk"><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} /> Ghim lên đầu</label></Field>
            </div>
            {err && <p className="sl-err" role="alert">{err}</p>}
        </Modal>
    );
}

export function ReportModal({ open, init, onClose }: { open: boolean; init: { weekday?: number; period?: number } | null; onClose: () => void }) {
    const { meta, toast, bump } = useSl(); const [f, setF] = useState({ kind: 'wrong', weekday: '' as number | '', period: '' as number | '', content: '' }); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    useEffect(() => { if (open) { setErr(''); setF({ kind: 'wrong', weekday: init?.weekday || '', period: init?.period || '', content: '' }); } }, [open, init]);
    const save = async () => {
        setErr(''); if (f.content.trim().length < 8) return setErr('Hãy mô tả rõ hơn (ít nhất 8 ký tự).');
        setBusy(true); try { const r = await sl<{ message: string }>('reports', { method: 'POST', body: { kind: f.kind, content: f.content, weekday: f.weekday || null, period: f.period || null } }); toast(r.message); onClose(); bump(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal open={open} onClose={onClose} title="Báo sai thời khóa biểu" foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="send" onClick={save} disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi Giáo vụ'}</Btn></>}>
            <div className="sl-form">
                <Field label="Loại vấn đề" span={12}><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(REPORT_K).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label="Thứ" span={6}><select value={f.weekday} onChange={(e) => setF({ ...f, weekday: e.target.value ? Number(e.target.value) : '' })}><option value="">Không rõ</option>{[2, 3, 4, 5, 6, 7].map((w) => <option key={w} value={w}>{WD_LABEL[w]}</option>)}</select></Field>
                <Field label="Tiết" span={6}><select value={f.period} onChange={(e) => setF({ ...f, period: e.target.value ? Number(e.target.value) : '' })}><option value="">Không rõ</option>{meta.periods.map((p) => <option key={p.no} value={p.no}>Tiết {p.no}</option>)}</select></Field>
                <Field label="Mô tả" span={12} req hint="Giáo vụ sẽ kiểm tra và phản hồi ngay trong mục Báo sai lịch."><textarea rows={4} maxLength={500} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} placeholder="Ví dụ: Tiết 3 thứ 5 học ở phòng P105 chứ không phải P104…" /></Field>
            </div>
            {err && <p className="sl-err" role="alert">{err}</p>}
        </Modal>
    );
}

export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { prefs, setPrefs, toast } = useSl(); const [f, setF] = useState<Prefs>(prefs); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    useEffect(() => { if (open) { setF(prefs); setErr(''); } }, [open, prefs]);
    const perm = typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied';
    const save = async () => { setBusy(true); setErr(''); try { await sl('prefs', { method: 'PUT', body: f }); setPrefs(f); toast('Đã lưu tùy chọn.'); onClose(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
    const ask = async () => { try { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Đã bật thông báo trình duyệt.' : 'Trình duyệt chưa cho phép thông báo.', r === 'granted' ? 'ok' : 'err'); } catch { /* ignore */ } };
    const sw = (k: keyof Prefs, t: string) => <label className="sl-switch"><input type="checkbox" checked={!!f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /><span />{t}</label>;
    return (
        <Modal open={open} onClose={onClose} title="Tùy chọn hiển thị" foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="check" onClick={save} disabled={busy}>Lưu</Btn></>}>
            <div className="sl-form">
                <Field label="Trang mở đầu" span={6}><select value={f.default_view} onChange={(e) => setF({ ...f, default_view: e.target.value })}><option value="today">Hôm nay</option><option value="week">Lịch tuần</option><option value="month">Lịch tháng</option><option value="subjects">Môn học</option></select></Field>
                <Field label="Nhắc trước giờ học" span={6}><select value={f.remind_min} onChange={(e) => setF({ ...f, remind_min: Number(e.target.value) })}>{[0, 5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m ? `${m} phút` : 'Tắt nhắc'}</option>)}</select></Field>
                <div className="span12 sl-switches">{sw('show_sat', 'Hiện thứ Bảy trong lịch tuần')}{sw('show_teacher', 'Hiện tên giáo viên trên ô tiết học')}{sw('show_room', 'Hiện phòng học trên ô tiết học')}{sw('compact', 'Giao diện gọn (chỉ tên môn)')}</div>
                <div className="span12"><Btn icon="bell" onClick={ask} disabled={perm === 'granted'}>{perm === 'granted' ? 'Thông báo trình duyệt đang bật' : 'Bật thông báo trình duyệt'}</Btn></div>
            </div>
            {err && <p className="sl-err" role="alert">{err}</p>}
        </Modal>
    );
}