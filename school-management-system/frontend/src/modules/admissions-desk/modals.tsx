'use client';

import { useEffect, useState } from 'react';
import { errMsg, errStatus, get, send } from './api';
import { fill } from './format';
import { Field, Icon, Modal, Spinner, useToast } from './kit';
import type { Adm, Meta, Status, Template } from './types';

/* ===================================================== thêm / sửa hồ sơ */
export function AdmFormModal({ meta, edit, onClose, onDone }: { meta: Meta; edit?: Adm | null; onClose: () => void; onDone: (id?: number) => void }) {
    const toast = useToast();
    const [f, setF] = useState({
        full_name: edit?.full_name || '', dob: edit?.dob || '', gender: edit?.gender || 'Nam', middle_school: edit?.middle_school || '', parent_name: edit?.parent_name || '',
        phone: edit?.phone || '', email: edit?.email || '', track: edit?.track || 'Chưa xác định', note: edit?.note || '',
        source: 'walkin', priority: 'normal', assigned_to: '',
    });
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const [dupe, setDupe] = useState(false);
    const set = (k: string, v: string) => setF((o) => ({ ...o, [k]: v }));

    const submit = async (force = false) => {
        setBusy(true); setErr(''); setDupe(false);
        try {
            const body = { ...f, email: f.email || null, note: f.note || null, assigned_to: f.assigned_to || null, force };
            if (edit) { const r = await send('put', `/admissions/${edit.id}`, body); toast.success('Đã lưu', r.message); onDone(edit.id); }
            else { const r = await send<{ id: number; code: string }>('post', '/admissions', body); toast.success('Đã tạo hồ sơ', r.message); onDone(r.data.id); }
        } catch (e) { setErr(errMsg(e)); if (errStatus(e) === 409) setDupe(true); } finally { setBusy(false); }
    };

    return (
        <Modal title={edit ? `Sửa hồ sơ ${edit.code}` : 'Thêm hồ sơ tuyển sinh'} size="lg" onClose={onClose} footer={<>
            <button className="ad-btn" onClick={onClose}>Hủy</button>
            {dupe && <button className="ad-btn bad" disabled={busy} onClick={() => submit(true)}>Vẫn tạo hồ sơ</button>}
            <button className="ad-btn pri" disabled={busy} onClick={() => submit(false)}>{busy ? <Spinner /> : <Icon name="check" />} {edit ? 'Lưu thay đổi' : 'Tạo hồ sơ'}</button>
        </>}>
            <div className="ad-col" style={{ gap: 14 }}>
                <div className="ad-grid ad-g2">
                    <Field label="Họ và tên học sinh *"><input className="ad-in" value={f.full_name} onChange={(e) => set('full_name', e.target.value)} autoFocus /></Field>
                    <Field label="Ngày sinh *"><input className="ad-in" type="date" value={f.dob} onChange={(e) => set('dob', e.target.value)} /></Field>
                    <Field label="Giới tính *"><select className="ad-sel" value={f.gender} onChange={(e) => set('gender', e.target.value)}><option>Nam</option><option>Nữ</option></select></Field>
                    <Field label="Trường THCS *"><input className="ad-in" list="ad-schools" value={f.middle_school} onChange={(e) => set('middle_school', e.target.value)} /></Field>
                    <Field label="Phụ huynh *"><input className="ad-in" value={f.parent_name} onChange={(e) => set('parent_name', e.target.value)} /></Field>
                    <Field label="Số điện thoại *"><input className="ad-in" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
                    <Field label="Email"><input className="ad-in" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
                    <Field label="Tổ hợp quan tâm"><select className="ad-sel" value={f.track} onChange={(e) => set('track', e.target.value)}>{meta.tracks.map((t) => <option key={t}>{t}</option>)}</select></Field>
                    {!edit && <>
                        <Field label="Nguồn hồ sơ"><select className="ad-sel" value={f.source} onChange={(e) => set('source', e.target.value)}>{Object.entries(meta.sources).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                        <Field label="Người phụ trách"><select className="ad-sel" value={f.assigned_to} onChange={(e) => set('assigned_to', e.target.value)}><option value="">— chưa giao —</option>{meta.staff.map((s) => <option key={s}>{s}</option>)}</select></Field>
                    </>}
                </div>
                <Field label="Phụ huynh muốn hỏi / ghi chú"><textarea className="ad-ta" maxLength={500} value={f.note} onChange={(e) => set('note', e.target.value)} /></Field>
                <datalist id="ad-schools">{meta.schools.map((s) => <option key={s} value={s} />)}</datalist>
                {err && <div className="ad-alert bad"><Icon name="alert" /><div className="ad-grow">{err}</div></div>}
            </div>
        </Modal>
    );
}

/* ===================================================== đổi trạng thái + nội dung phụ huynh thấy */
export function StatusModal({ ids, current, names, meta, onClose, onDone }: {
    ids: number[]; current?: Status; names: string; meta: Meta; onClose: () => void; onDone: () => void;
}) {
    const toast = useToast();
    const [st, setSt] = useState<Status>(current && current !== 'enrolled' ? current : 'contacted');
    const [note, setNote] = useState('');
    const [tpl, setTpl] = useState<Template[]>([]);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    useEffect(() => { get<Template[]>('/templates').then(setTpl).catch(() => setTpl([])); }, []);
    const choices = (['new', 'contacted', 'invited', 'rejected'] as Status[]);
    const first = names.split(' · ')[0];

    const submit = async () => {
        setBusy(true); setErr('');
        try {
            const r = ids.length === 1
                ? await send('post', `/admissions/${ids[0]}/status`, { status: st, note: note.trim() || null })
                : await send('post', '/admissions/bulk', { ids, action: 'status', value: st, note: note.trim() || null });
            toast.success('Đã cập nhật trạng thái', r.message); onDone();
        } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title={ids.length > 1 ? `Đổi trạng thái ${ids.length} hồ sơ` : 'Đổi trạng thái hồ sơ'} onClose={onClose} footer={<>
            <button className="ad-btn" onClick={onClose}>Hủy</button>
            <button className="ad-btn pri" disabled={busy} onClick={submit}>{busy ? <Spinner /> : <Icon name="check" />} Cập nhật</button>
        </>}>
            <div className="ad-col" style={{ gap: 14 }}>
                <div className="ad-muted">{names}</div>
                <div className="ad-seg">{choices.map((k) => <button key={k} type="button" className={`ad-pill ${st === k ? 'on' : ''}`} onClick={() => setSt(k)}>{meta.statuses[k]}</button>)}</div>
                <div className="ad-alert info"><Icon name="bell" /><div className="ad-grow">Muốn chuyển sang <b>Đã nhập học</b>? Hãy bấm nút <b>Nhập học</b> trong hồ sơ để hệ thống tạo mã học sinh và xếp lớp.</div></div>
                {tpl.length > 0 && (
                    <Field label="Mẫu nội dung nhanh">
                        <div className="ad-seg">{tpl.filter((t) => !t.status_hint || t.status_hint === st || t.status_hint === 'new').map((t) => (
                            <button key={t.id} type="button" className="ad-pill" onClick={() => setNote(ids.length === 1 ? fill(t.body, { full_name: first }) : t.body.replace(/\{ten\}/g, 'em'))}>{t.title}</button>
                        ))}</div>
                    </Field>
                )}
                <Field label={st === 'rejected' ? 'Lý do gửi phụ huynh *' : 'Ghi chú gửi phụ huynh'} hint="Phụ huynh thấy dòng này khi tra cứu hồ sơ trên website. Thay phần [ngày], [giờ] bằng thông tin thật.">
                    <textarea className="ad-ta" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                {err && <div className="ad-alert bad"><Icon name="alert" /><div className="ad-grow">{err}</div></div>}
            </div>
        </Modal>
    );
}

/* ===================================================== nhập học: tạo học sinh thật + xếp lớp */
export function EnrollModal({ adm, meta, onClose, onDone }: { adm: Adm; meta: Meta; onClose: () => void; onDone: (r: { student_id: number; student_code: string; class_name: string }) => void }) {
    const toast = useToast();
    const [cid, setCid] = useState<number | null>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const submit = async () => {
        if (!cid) { setErr('Vui lòng chọn lớp.'); return; }
        setBusy(true); setErr('');
        try {
            const r = await send<{ student_id: number; student_code: string; class_name: string }>('post', `/admissions/${adm.id}/enroll`, { class_id: cid, note: note.trim() || null });
            toast.success('Nhập học thành công', r.message); onDone(r.data);
        } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title={`Nhập học – ${adm.full_name}`} size="lg" onClose={onClose} footer={<>
            <button className="ad-btn" onClick={onClose}>Hủy</button>
            <button className="ad-btn pri" disabled={busy || !cid} onClick={submit}>{busy ? <Spinner /> : <Icon name="school" />} Xác nhận nhập học</button>
        </>}>
            <div className="ad-col" style={{ gap: 14 }}>
                <div className="ad-alert info"><Icon name="school" /><div className="ad-grow">Hệ thống sẽ <b>tạo học sinh mới</b> (mã HSxx….) và <b>xếp vào lớp đã chọn</b>. Học sinh xuất hiện ngay ở danh sách lớp và Hồ sơ tài chính của Kế toán.</div></div>
                {adm.docs_count < adm.docs_total && <div className="ad-alert warn"><Icon name="alert" /><div className="ad-grow">Mới nhận <b>{adm.docs_count}/{adm.docs_total}</b> loại giấy tờ. Bạn vẫn có thể nhập học và bổ sung sau.</div></div>}
                {adm.interview_result === 'pending' && <div className="ad-alert warn"><Icon name="clock" /><div className="ad-grow">Kết quả phỏng vấn đang <b>chờ</b>.</div></div>}
                <Field label="Chọn lớp xếp vào *">
                    {meta.classes.length === 0 ? <div className="ad-alert bad"><Icon name="alert" /><div className="ad-grow">Chưa có lớp 10 nào đang mở. Hãy tạo lớp ở mục Quản lý lớp trước.</div></div> : (
                        <div className="ad-col" style={{ gap: 8 }}>{meta.classes.map((c) => {
                            const full = c.capacity > 0 && c.filled >= c.capacity;
                            return (
                                <button key={c.id} type="button" disabled={full} className={`ad-pick ${cid === c.id ? 'on' : ''}`} onClick={() => setCid(c.id)}>
                                    <div className="ad-grow"><b>Lớp {c.name}</b> <span className="ad-muted">· {c.year_label}</span>
                                        <div className="ad-bar" style={{ marginTop: 6 }}><i style={{ width: `${c.capacity ? Math.min(100, (c.filled / c.capacity) * 100) : 0}%` }} /></div></div>
                                    <span className={`ad-tag ${full ? 'r' : ''}`}>{c.filled}/{c.capacity} chỗ{full ? ' · đủ' : ''}</span>
                                </button>
                            );
                        })}</div>
                    )}
                </Field>
                <Field label="Lời nhắn gửi phụ huynh (không bắt buộc)" hint="Nếu bỏ trống, hệ thống tự ghi: Chúc mừng em đã nhập học lớp …. Mã học sinh: …">
                    <textarea className="ad-ta" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                {err && <div className="ad-alert bad"><Icon name="alert" /><div className="ad-grow">{err}</div></div>}
            </div>
        </Modal>
    );
}

/* ===================================================== nhắc việc */
export function TaskModal({ admId, name, onClose, onDone }: { admId: number; name: string; onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const d = new Date(Date.now() + 86400000); d.setHours(9, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    const [title, setTitle] = useState('Gọi lại tư vấn phụ huynh');
    const [due, setDue] = useState(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const quick = (days: number, label: string) => {
        const x = new Date(Date.now() + days * 86400000); x.setHours(9, 0, 0, 0);
        return <button type="button" className="ad-pill" onClick={() => setDue(`${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T09:00`)}>{label}</button>;
    };
    const submit = async () => {
        setBusy(true); setErr('');
        try { const r = await send('post', `/admissions/${admId}/tasks`, { title, due_at: due }); toast.success('Đã tạo nhắc việc', r.message); onDone(); }
        catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title="Đặt nhắc việc" onClose={onClose} footer={<><button className="ad-btn" onClick={onClose}>Hủy</button><button className="ad-btn pri" disabled={busy} onClick={submit}>{busy ? <Spinner /> : <Icon name="bell" />} Tạo nhắc việc</button></>}>
            <div className="ad-col" style={{ gap: 14 }}>
                <div className="ad-muted">Hồ sơ: <b style={{ color: 'var(--text)' }}>{name}</b></div>
                <Field label="Việc cần làm *"><input className="ad-in" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></Field>
                <Field label="Hạn *"><input className="ad-in" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
                <div className="ad-seg">{quick(1, 'Ngày mai')}{quick(2, '2 ngày nữa')}{quick(7, 'Tuần sau')}</div>
                {err && <div className="ad-alert bad"><Icon name="alert" /><div className="ad-grow">{err}</div></div>}
            </div>
        </Modal>
    );
}

const ST_LABEL: Record<string, string> = { new: 'Mới đăng ký', contacted: 'Đã liên hệ', invited: 'Mời nộp hồ sơ', enrolled: 'Đã nhập học', rejected: 'Chưa phù hợp' };
/* ===================================================== quản lý mẫu tin nhắn */
export function TemplatesPanel({ canWrite }: { canWrite: boolean }) {
    const toast = useToast();
    const [list, setList] = useState<Template[] | null>(null);
    const [edit, setEdit] = useState<Partial<Template> | null>(null);
    const [busy, setBusy] = useState(false);
    const load = () => get<Template[]>('/templates').then(setList).catch((e) => toast.error('Không tải được mẫu', errMsg(e)));
    useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
    const save = async () => {
        if (!edit) return;
        setBusy(true);
        try {
            const body = { title: edit.title, body: edit.body, status_hint: edit.status_hint || null };
            const r = edit.id ? await send('put', `/templates/${edit.id}`, body) : await send('post', '/templates', body);
            toast.success('Đã lưu mẫu', r.message); setEdit(null); load();
        } catch (e) { toast.error('Không lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    const del = async (t: Template) => {
        if (!confirm(`Xóa mẫu "${t.title}"?`)) return;
        try { await send('delete', `/templates/${t.id}`); toast.success('Đã xóa mẫu'); load(); } catch (e) { toast.error('Không xóa được', errMsg(e)); }
    };
    const copy = async (t: Template) => { try { await navigator.clipboard.writeText(t.body); toast.success('Đã sao chép nội dung mẫu'); } catch { toast.error('Trình duyệt không cho sao chép'); } };
    return (
        <div className="ad-col">
            <div className="ad-between"><div><div className="ad-h2">Mẫu tin nhắn gửi phụ huynh</div><div className="ad-muted">Dùng khi đổi trạng thái hoặc nhắn Zalo/SMS. {'{ten}'} sẽ được thay bằng tên học sinh.</div></div>
                {canWrite && <button className="ad-btn pri" onClick={() => setEdit({ title: '', body: '', status_hint: null })}><Icon name="plus" /> Thêm mẫu</button>}</div>
            <div className="ad-grid ad-g2">
                {list?.map((t) => (
                    <div key={t.id} className="ad-card ad-pad ad-col" style={{ gap: 8 }}>
                        <div className="ad-between"><b style={{ fontSize: 16 }}>{t.title}</b>{t.status_hint && <span className={`ad-chip ${t.status_hint}`}>{ST_LABEL[t.status_hint] || t.status_hint}</span>}</div>
                        <div className="ad-muted" style={{ whiteSpace: 'pre-wrap' }}>{t.body}</div>
                        <div className="ad-row"><button className="ad-btn sm" onClick={() => copy(t)}><Icon name="copy" size={14} /> Sao chép</button>
                            {canWrite && <><button className="ad-btn sm" onClick={() => setEdit(t)}><Icon name="edit" size={14} /> Sửa</button><button className="ad-btn sm bad" onClick={() => del(t)}><Icon name="trash" size={14} /></button></>}</div>
                    </div>
                ))}
            </div>
            {edit && (
                <Modal title={edit.id ? 'Sửa mẫu' : 'Thêm mẫu'} onClose={() => setEdit(null)} footer={<><button className="ad-btn" onClick={() => setEdit(null)}>Hủy</button><button className="ad-btn pri" disabled={busy} onClick={save}>Lưu mẫu</button></>}>
                    <div className="ad-col" style={{ gap: 14 }}>
                        <Field label="Tên mẫu *"><input className="ad-in" value={edit.title || ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
                        <Field label="Gợi ý dùng cho trạng thái"><select className="ad-sel" value={edit.status_hint || ''} onChange={(e) => setEdit({ ...edit, status_hint: e.target.value || null })}>
                            <option value="">Mọi trạng thái</option><option value="new">Mới đăng ký</option><option value="contacted">Đã liên hệ</option><option value="invited">Mời nộp hồ sơ</option><option value="enrolled">Đã nhập học</option><option value="rejected">Chưa phù hợp</option></select></Field>
                        <Field label="Nội dung *" hint="Dùng {ten} để chèn tên học sinh."><textarea className="ad-ta" style={{ minHeight: 120 }} maxLength={500} value={edit.body || ''} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></Field>
                    </div>
                </Modal>
            )}
        </div>
    );
}

/* ===================================================== đồng bộ từ hồ sơ học sinh thật của trường */
export function SyncModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const [pv, setPv] = useState<import('./types').SyncPreview | null>(null);
    const [years, setYears] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    useEffect(() => {
        get<import('./types').SyncPreview>('/sync/preview').then((r) => { setPv(r); if (r.latest) setYears([r.latest]); }).catch((e) => setErr(errMsg(e)));
    }, []);
    const total = (pv?.cohorts || []).filter((c) => years.includes(c.year)).reduce((a, c) => a + c.pending, 0);
    const submit = async () => {
        setBusy(true); setErr('');
        try { const r = await send('post', '/sync', { years }); toast.success('Đồng bộ xong', r.message); onDone(); } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title="Đồng bộ từ hồ sơ học sinh của trường" size="lg" onClose={onClose} footer={<>
            <button className="ad-btn" onClick={onClose}>Đóng</button>
            <button className="ad-btn pri" disabled={busy || total === 0} onClick={submit}>{busy ? <Spinner /> : <Icon name="refresh" size={16} />} Đồng bộ {total ? total + ' học sinh' : ''}</button>
        </>}>
            <div className="ad-col" style={{ gap: 14 }}>
                <div className="ad-alert info"><Icon name="school" /><div className="ad-grow">Mỗi học sinh <b>thật</b> trong hệ thống (tên, ngày sinh, giới tính, lớp, phụ huynh, số điện thoại, email) sẽ có một hồ sơ tuyển sinh trạng thái <b>Đã nhập học</b>, gắn với mã học sinh. Chạy lại không tạo trùng.</div></div>
                {!pv && !err && <Spinner />}
                {pv?.cohorts.map((c) => (
                    <button key={c.year} type="button" disabled={c.pending === 0} className={`ad-pick ${years.includes(c.year) ? 'on' : ''}`} onClick={() => setYears((y) => (y.includes(c.year) ? y.filter((x) => x !== c.year) : [...y, c.year]))}>
                        <span className="ad-chk" style={{ width: 'auto', border: 0, padding: 0, background: 'none' }}><span className="box" style={{ background: years.includes(c.year) ? 'var(--ok)' : '#fff' }}>{years.includes(c.year) && <Icon name="check" size={15} />}</span></span>
                        <div className="ad-grow"><b>Khóa tuyển sinh {c.year}</b>{c.year === pv.latest && <span className="ad-tag g" style={{ marginLeft: 8 }}>Mới nhất</span>}
                            <div className="ad-muted ad-small">{c.students} học sinh · đã có hồ sơ {c.synced}</div></div>
                        <span className={`ad-tag ${c.pending ? 'w' : 'g'}`}>{c.pending ? `${c.pending} chưa đồng bộ` : 'Đã đồng bộ'}</span>
                    </button>
                ))}
                {err && <div className="ad-alert bad"><Icon name="alert" /><div className="ad-grow">{err}</div></div>}
            </div>
        </Modal>
    );
}