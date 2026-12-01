'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { hcSend, useHc, errText, toLocalInput } from '@/lib/hr-contact';
import { useHc2 } from '../_ctx';
import { Avatar, Chip, Field, Modal } from './ui';

const todayStr = () => new Date().toISOString().slice(0, 10);

/** Dùng chung cho mọi nút "Ghi liên hệ / Hẹn gặp / Nhắn tin" trên toàn trang. */
export function GlobalModals() {
    const { modal, openModal, q, version } = useHc2();
    const meta = useHc<any>(modal ? 'meta' : null, q); const stu = useHc<any>(modal ? 'parents' : null, { ...q, v: version });
    if (!modal || !meta.data || !stu.data) return null;
    const props = { meta: meta.data, students: stu.data.items as any[], req: modal, onClose: () => openModal(null) };
    return modal.kind === 'log' ? <LogModal {...props} /> : modal.kind === 'appt' ? <ApptModal {...props} /> : <MsgModal {...props} />;
}

function StudentSelect({ students, value, onChange }: { students: any[]; value: number | ''; onChange: (v: number) => void }) {
    return <select className="hc-in" value={value} onChange={(e) => onChange(Number(e.target.value))}><option value="">— Chọn học sinh —</option>{students.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select>;
}

export function LogModal({ meta, students, req, onClose }: any) {
    const { toast, bump } = useHc2();
    const [f, setF] = useState<any>({ student_id: req.student_id || '', contact_with: 'mother', channel: 'call', topic: req.topic || meta.topics[0], content: '', outcome: 'success', follow_up_date: '', duration_min: '' });
    const [busy, setBusy] = useState(false); const set = (k: string, v: any) => setF((o: any) => ({ ...o, [k]: v }));
    const stu = students.find((s: any) => s.id === f.student_id);
    const save = async () => {
        setBusy(true);
        try { await hcSend('POST', '/logs', { ...f, student_id: Number(f.student_id), follow_up_date: f.follow_up_date || null, duration_min: f.duration_min ? Number(f.duration_min) : null, parent_name: stu?.parents.find((p: any) => p.kind === f.contact_with)?.name || null }); toast('Đã ghi vào sổ liên lạc'); bump(); onClose(); }
        catch (e) { toast(errText(e), 'err'); } finally { setBusy(false); }
    };
    return (
        <Modal title="Ghi liên hệ phụ huynh" onClose={onClose} foot={<><button className="hc-btn ghost" onClick={onClose}>Hủy</button><button className="hc-btn" disabled={busy || !f.student_id || f.content.trim().length < 5} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu vào sổ liên lạc'}</button></>}>
            <div className="hc-form">
                <Field label="Học sinh" full><StudentSelect students={students} value={f.student_id} onChange={(v) => set('student_id', v)} /></Field>
                <Field label="Liên hệ với"><select className="hc-in" value={f.contact_with} onChange={(e) => set('contact_with', e.target.value)}>{Object.entries(meta.with).map(([k, v]) => <option key={k} value={k}>{v as string}{stu?.parents.find((p: any) => p.kind === k)?.name ? ` – ${stu.parents.find((p: any) => p.kind === k).name}` : ''}</option>)}</select></Field>
                <Field label="Hình thức"><select className="hc-in" value={f.channel} onChange={(e) => set('channel', e.target.value)}>{Object.entries(meta.channels).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}</select></Field>
                <Field label="Chủ đề"><input className="hc-in" list="hc-topics" value={f.topic} onChange={(e) => set('topic', e.target.value)} maxLength={80} /><datalist id="hc-topics">{meta.topics.map((t: string) => <option key={t} value={t} />)}</datalist></Field>
                <Field label="Kết quả"><select className="hc-in" value={f.outcome} onChange={(e) => set('outcome', e.target.value)}>{Object.entries(meta.outcomes).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}</select></Field>
                <Field label="Nội dung trao đổi" hint="Ít nhất 5 ký tự" full><textarea className="hc-in" rows={4} value={f.content} onChange={(e) => set('content', e.target.value)} maxLength={2000} /></Field>
                <Field label="Hẹn liên hệ lại ngày"><input className="hc-in" type="date" min={todayStr()} value={f.follow_up_date} onChange={(e) => set('follow_up_date', e.target.value)} /></Field>
                <Field label="Thời lượng (phút)"><input className="hc-in" type="number" min={0} max={600} value={f.duration_min} onChange={(e) => set('duration_min', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

export function ApptModal({ meta, students, req, onClose }: any) {
    const { toast, bump } = useHc2();
    const d = new Date(Date.now() + 2 * 86400000); d.setHours(15, 30, 0, 0);
    const [f, setF] = useState<any>({ student_id: req.student_id || '', parent_kind: 'both', mode: 'offline', scheduled_at: toLocalInput(d), duration_min: 30, place: 'Phòng họp / Phòng GVCN', topic: req.topic || 'Trao đổi kết quả học tập', note: '', notify: true });
    const [busy, setBusy] = useState(false); const set = (k: string, v: any) => setF((o: any) => ({ ...o, [k]: v }));
    const save = async () => {
        setBusy(true);
        try { await hcSend('POST', '/appointments', { ...f, student_id: Number(f.student_id), scheduled_at: f.scheduled_at.replace('T', ' ') + ':00', duration_min: Number(f.duration_min) || 30 }); toast('Đã tạo lịch hẹn' + (f.notify ? ' và gửi thông báo cho phụ huynh' : '')); bump(); onClose(); }
        catch (e) { toast(errText(e), 'err'); } finally { setBusy(false); }
    };
    return (
        <Modal title="Hẹn gặp / gọi phụ huynh" onClose={onClose} foot={<><button className="hc-btn ghost" onClick={onClose}>Hủy</button><button className="hc-btn" disabled={busy || !f.student_id || f.topic.trim().length < 3} onClick={save}>{busy ? 'Đang lưu…' : 'Tạo lịch hẹn'}</button></>}>
            <div className="hc-form">
                <Field label="Học sinh" full><StudentSelect students={students} value={f.student_id} onChange={(v) => set('student_id', v)} /></Field>
                <Field label="Mời"><select className="hc-in" value={f.parent_kind} onChange={(e) => set('parent_kind', e.target.value)}><option value="both">Cả bố và mẹ</option><option value="father">Bố</option><option value="mother">Mẹ</option><option value="guardian">Người giám hộ</option></select></Field>
                <Field label="Hình thức"><select className="hc-in" value={f.mode} onChange={(e) => set('mode', e.target.value)}><option value="offline">Gặp trực tiếp</option><option value="phone">Gọi điện</option><option value="online">Họp trực tuyến</option></select></Field>
                <Field label="Thời gian"><input className="hc-in" type="datetime-local" min={toLocalInput(new Date())} value={f.scheduled_at} onChange={(e) => set('scheduled_at', e.target.value)} /></Field>
                <Field label="Dự kiến (phút)"><input className="hc-in" type="number" min={5} max={240} value={f.duration_min} onChange={(e) => set('duration_min', e.target.value)} /></Field>
                <Field label="Địa điểm / liên kết"><input className="hc-in" value={f.place} onChange={(e) => set('place', e.target.value)} maxLength={120} /></Field>
                <Field label="Nội dung cần trao đổi" full><input className="hc-in" value={f.topic} onChange={(e) => set('topic', e.target.value)} maxLength={120} /></Field>
                <Field label="Ghi chú thêm" full><textarea className="hc-in" rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} maxLength={500} /></Field>
                <label className="hc-check full"><input type="checkbox" checked={f.notify} onChange={(e) => set('notify', e.target.checked)} /> Gửi thông báo mời họp vào cổng phụ huynh</label>
            </div>
        </Modal>
    );
}

/** Nhắn nhanh cho 1 học sinh (có chọn mẫu). Gửi hàng loạt dùng trang "Gửi thông báo". */
export function MsgModal({ meta, students, req, onClose }: any) {
    const { toast, bump } = useHc2();
    const tpl0 = meta.templates.find((t: any) => t.code === (req.template || 'general')) || meta.templates[0];
    const [sid, setSid] = useState<number | ''>(req.student_id || ''); const [code, setCode] = useState<string>(tpl0?.code); const [title, setTitle] = useState(tpl0?.title || ''); const [body, setBody] = useState(tpl0?.body || ''); const [busy, setBusy] = useState(false);
    const pick = (c: string) => { const t = meta.templates.find((x: any) => x.code === c); setCode(c); setTitle(t.title); setBody(t.body); };
    const stu = students.find((s: any) => s.id === sid);
    const render = (t: string) => t.replace(/\{ten_hoc_sinh\}/g, stu?.name || '{ten_hoc_sinh}').replace(/\{lop\}/g, meta.context.class?.name || '').replace(/\{ten_gv\}/g, meta.context.staff?.name || '').replace(/\{ngay\}/g, new Date().toLocaleDateString('vi-VN'));
    const send = async () => {
        setBusy(true);
        try { const r = await hcSend('POST', '/messages', { title, body, audience: 'students', student_ids: [sid], template_code: code }); toast(r.message || 'Đã gửi'); bump(); onClose(); }
        catch (e) { toast(errText(e), 'err'); } finally { setBusy(false); }
    };
    return (
        <Modal title="Nhắn tin cho phụ huynh" onClose={onClose} wide foot={<><button className="hc-btn ghost" onClick={onClose}>Hủy</button><button className="hc-btn" disabled={busy || !sid || body.trim().length < 10} onClick={send}>{busy ? 'Đang gửi…' : 'Gửi vào cổng phụ huynh'}</button></>}>
            <div className="hc-form">
                <Field label="Học sinh"><StudentSelect students={students} value={sid} onChange={setSid} /></Field>
                <Field label="Mẫu tin nhắn"><select className="hc-in" value={code} onChange={(e) => pick(e.target.value)}>{meta.templates.map((t: any) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></Field>
                <Field label="Tiêu đề" full><input className="hc-in" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></Field>
                <Field label="Nội dung" hint="Biến tự thay: {ten_hoc_sinh} {lop} {ten_gv} {ngay}" full><textarea className="hc-in" rows={5} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} /></Field>
            </div>
            {stu && <div className="hc-preview"><Chip tone="teal">Xem trước phụ huynh nhận được</Chip><b>{render(title)}</b><p>{render(body)}</p></div>}
        </Modal>
    );
}