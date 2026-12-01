'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { errMsg, get, send } from './api';
import { age, ago, fdate, fdt, fill, inputDt, initials, until } from './format';
import { Empty, Field, Icon, Modal, Skeleton, Spinner, StatusChip, useToast } from './kit';
import { EnrollModal, StatusModal, TaskModal } from './modals';
import type { AdmDetail, Meta, Status, Template } from './types';

type Tab = 'overview' | 'contact' | 'docs' | 'exam' | 'tasks';
const FLOW: Status[] = ['new', 'contacted', 'invited', 'enrolled'];
const KIND_ICON: Record<string, string> = { call: 'phone', sms: 'chat', zalo: 'chat', email: 'mail', visit: 'users', note: 'edit', status: 'flag', doc: 'doc', exam: 'school', task: 'bell', enroll: 'school', system: 'file' };
export const STUDENT_FINANCE = '/accountant/student-finance';

export function Detail({ id, meta, canWrite, onClose, onChanged, onEdit }: {
    id: number; meta: Meta; canWrite: boolean; onClose: () => void; onChanged: () => void; onEdit: (d: AdmDetail) => void;
}) {
    const toast = useToast();
    const [d, setD] = useState<AdmDetail | null>(null);
    const [err, setErr] = useState('');
    const [tab, setTab] = useState<Tab>('overview');
    const [statusOpen, setStatusOpen] = useState(false);
    const [enrollOpen, setEnrollOpen] = useState(false);
    const [taskOpen, setTaskOpen] = useState(false);
    const [busy, setBusy] = useState('');

    const load = useCallback(() => { get<AdmDetail>(`/admissions/${id}`).then(setD).catch((e) => setErr(errMsg(e))); }, [id]);
    useEffect(() => { setD(null); setErr(''); load(); }, [load]);
    const changed = () => { load(); onChanged(); };

    const act = async (key: string, fn: () => Promise<{ message: string }>, title: string) => {
        setBusy(key);
        try { const r = await fn(); toast.success(title, r.message); changed(); } catch (e) { toast.error('Không thực hiện được', errMsg(e)); } finally { setBusy(''); }
    };
    const saveMeta = (body: Record<string, unknown>, title = 'Đã lưu') => act('meta', () => send('put', `/admissions/${id}/meta`, body), title);
    const remove = async () => {
        if (!d || !confirm(`Xóa hồ sơ ${d.code} của ${d.full_name}? Không thể khôi phục.`)) return;
        try { await send('delete', `/admissions/${id}`); toast.success('Đã xóa hồ sơ'); onChanged(); onClose(); } catch (e) { toast.error('Không xóa được', errMsg(e)); }
    };
    const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast.success('Đã sao chép ' + t); } catch { toast.error('Trình duyệt không cho sao chép'); } };

    const idx = d ? FLOW.indexOf(d.status) : -1;
    const tabs: [Tab, string, number?][] = d ? [['overview', 'Tổng quan'], ['contact', 'Liên hệ', d.events.filter((e) => !['system', 'status'].includes(e.kind)).length], ['docs', 'Giấy tờ', d.docs_count],
        ['exam', 'Xét tuyển'], ['tasks', 'Nhắc việc', d.tasks_open]] : [];

    return (
        <Modal drawer onClose={onClose} title={d ? <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{d.full_name} <StatusChip s={d.status} label={d.status_label} /></span> : 'Hồ sơ tuyển sinh'}
               footer={d && canWrite ? <>
                   <button className="ad-btn bad" onClick={remove}><Icon name="trash" size={16} /> Xóa</button><span style={{ flex: 1 }} />
                   <button className="ad-btn" onClick={() => onEdit(d)}><Icon name="edit" size={16} /> Sửa thông tin</button>
                   <button className="ad-btn" onClick={() => setStatusOpen(true)} disabled={!!d.student_id}>Đổi trạng thái</button>
                   {!d.student_id && <button className="ad-btn pri" onClick={() => setEnrollOpen(true)}><Icon name="school" size={16} /> Nhập học</button>}
               </> : undefined}>
            {err ? <div className="ad-alert bad"><Icon name="alert" /><div className="ad-grow">{err}</div></div> : !d ? <div className="ad-col"><Skeleton h={110} /><Skeleton h={44} /><Skeleton h={220} /></div> : (
                <div className="ad-col" style={{ gap: 16 }}>
                    <div className="ad-hero">
                        <div className="ad-between" style={{ position: 'relative' }}>
                            <div className="ad-who"><div className={`ad-ava ${d.gender === 'Nữ' ? 'f' : ''}`} style={{ width: 54, height: 54, fontSize: 18 }}>{initials(d.full_name)}</div>
                                <div><h2>{d.full_name}</h2><p>{d.code} · {fdate(d.dob)} ({age(d.dob)}) · {d.gender} · {d.middle_school}</p></div></div>
                            <button className={`ad-ibtn ${d.is_starred ? 'on' : ''}`} title="Đánh dấu quan tâm" disabled={!canWrite} onClick={() => saveMeta({ is_starred: !d.is_starred }, d.is_starred ? 'Bỏ đánh dấu' : 'Đã đánh dấu quan tâm')}><Icon name="star" /></button>
                        </div>
                        <div className="ad-row" style={{ marginTop: 14, position: 'relative' }}>
                            <a className="ad-btn sm" href={`tel:${d.phone}`}><Icon name="phone" size={15} /> Gọi {d.phone}</a>
                            {d.email && <a className="ad-btn sm" href={`mailto:${d.email}?subject=${encodeURIComponent('Hồ sơ tuyển sinh ' + d.code)}`}><Icon name="mail" size={15} /> Gửi email</a>}
                            <button className="ad-btn sm" onClick={() => copy(d.code)}><Icon name="copy" size={15} /> Sao chép mã</button>
                        </div>
                    </div>

                    <div className="ad-tabs">{tabs.map(([k, l, n]) => <button key={k} className={`ad-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}{n ? <b className={k === 'tasks' && d.tasks_overdue ? 'hot' : ''}>{n}</b> : null}</button>)}</div>

                    {tab === 'overview' && <Overview d={d} meta={meta} canWrite={canWrite} saveMeta={saveMeta} idx={idx} />}
                    {tab === 'contact' && <Contact d={d} canWrite={canWrite} onDone={changed} />}
                    {tab === 'docs' && <Docs d={d} canWrite={canWrite} onDone={changed} />}
                    {tab === 'exam' && <Exam d={d} canWrite={canWrite} saveMeta={saveMeta} busy={busy === 'meta'} />}
                    {tab === 'tasks' && (
                        <div className="ad-col">
                            <div className="ad-between"><div className="ad-h2">Nhắc việc của hồ sơ</div>{canWrite && <button className="ad-btn pri sm" onClick={() => setTaskOpen(true)}><Icon name="plus" size={15} /> Đặt nhắc việc</button>}</div>
                            {d.tasks.length === 0 ? <Empty icon="bell" title="Chưa có nhắc việc" text="Đặt lịch gọi lại hoặc nhắc phụ huynh nộp hồ sơ để không bỏ sót." /> : d.tasks.map((t) => {
                                const overdue = !t.done && t.due_at < new Date().toISOString().replace('T', ' ').slice(0, 19);
                                return (
                                    <div key={t.id} className="ad-card ad-pad ad-row" style={{ boxShadow: 'none', opacity: t.done ? 0.6 : 1 }}>
                                        <div className="ad-grow"><b style={{ textDecoration: t.done ? 'line-through' : 'none' }}>{t.title}</b>
                                            <div className="ad-small" style={{ color: overdue ? 'var(--bad)' : 'var(--muted)', fontWeight: 700 }}>{fdt(t.due_at)} {!t.done && `· ${until(t.due_at)}`}{t.done && t.done_by && `· ${t.done_by} xong ${ago(t.done_at)}`}</div></div>
                                        {canWrite && <>
                                            {t.done ? <button className="ad-btn sm" onClick={() => act(`t${t.id}`, () => send('post', `/tasks/${t.id}/reopen`), 'Mở lại')}>Mở lại</button>
                                                : <button className="ad-btn sm ok" disabled={busy === `t${t.id}`} onClick={() => act(`t${t.id}`, () => send('post', `/tasks/${t.id}/done`), 'Hoàn thành')}><Icon name="check" size={14} /> Xong</button>}
                                            <button className="ad-ibtn" onClick={() => act(`x${t.id}`, () => send('delete', `/tasks/${t.id}`), 'Đã xóa')}><Icon name="trash" size={15} /></button></>}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
            {d && statusOpen && <StatusModal ids={[d.id]} current={d.status} names={`${d.full_name} · ${d.code}`} meta={meta} onClose={() => setStatusOpen(false)} onDone={() => { setStatusOpen(false); changed(); }} />}
            {d && enrollOpen && <EnrollModal adm={d} meta={meta} onClose={() => setEnrollOpen(false)} onDone={() => { setEnrollOpen(false); changed(); }} />}
            {d && taskOpen && <TaskModal admId={d.id} name={d.full_name} onClose={() => setTaskOpen(false)} onDone={() => { setTaskOpen(false); changed(); }} />}
        </Modal>
    );
}

/* ---------------------------------------------------------------- tổng quan */
function Overview({ d, meta, canWrite, saveMeta, idx }: { d: AdmDetail; meta: Meta; canWrite: boolean; saveMeta: (b: Record<string, unknown>, t?: string) => void; idx: number }) {
    return (
        <div className="ad-col" style={{ gap: 14 }}>
            {d.status !== 'rejected' ? (
                <div className="ad-sec"><h4>Tiến độ hồ sơ</h4><ol className="ad-steps">{FLOW.map((k, i) => <li key={k} className={i < idx ? 'done' : i === idx ? 'now' : ''}><span>{i < idx ? '✓' : i + 1}</span>{meta.statuses[k]}</li>)}</ol></div>
            ) : <div className="ad-alert warn"><Icon name="alert" /><div className="ad-grow">Hồ sơ đang ở trạng thái <b>Chưa phù hợp</b>. {d.status_note}</div></div>}
            {d.duplicates.length > 0 && (
                <div className="ad-alert warn"><Icon name="users" /><div className="ad-grow"><b>Có thể trùng hồ sơ:</b> {d.duplicates.map((x) => `${x.code} (${x.same === 'phone' ? 'cùng số điện thoại' : 'cùng họ tên + ngày sinh'}, ${x.status_label})`).join('; ')}</div></div>
            )}
            {d.tasks_overdue > 0 && <div className="ad-alert bad"><Icon name="bell" /><div className="ad-grow">Có <b>{d.tasks_overdue}</b> nhắc việc đã quá hạn. Mở thẻ <b>Nhắc việc</b> để xử lý.</div></div>}
            {d.student_id && (
                <div className="ad-alert ok"><Icon name="school" /><div className="ad-grow">Đã nhập học: học sinh <b>{d.student_code}</b>, lớp <b>{d.class_name}</b> ({fdt(d.enrolled_at)} · {d.enrolled_by}).</div>
                    <Link className="ad-btn sm" href={`${STUDENT_FINANCE}/${d.student_id}`}>Hồ sơ tài chính <Icon name="arrow" size={14} /></Link></div>
            )}
            <div className="ad-grid ad-g2">
                <div className="ad-sec"><h4>Học sinh</h4><dl className="ad-dl">
                    <dt>Họ và tên</dt><dd>{d.full_name}</dd><dt>Ngày sinh</dt><dd>{fdate(d.dob)} ({age(d.dob)})</dd><dt>Giới tính</dt><dd>{d.gender}</dd>
                    <dt>Trường THCS</dt><dd>{d.middle_school}</dd><dt>Tổ hợp</dt><dd>{d.track}</dd><dt>Đăng ký</dt><dd>{fdt(d.created_at)}</dd></dl></div>
                <div className="ad-sec"><h4>Phụ huynh</h4><dl className="ad-dl">
                    <dt>Họ và tên</dt><dd>{d.parent_name}</dd><dt>Điện thoại</dt><dd><a href={`tel:${d.phone}`} style={{ color: 'var(--brand)' }}>{d.phone}</a></dd>
                    <dt>Email</dt><dd>{d.email ? <a href={`mailto:${d.email}`} style={{ color: 'var(--brand)' }}>{d.email}</a> : 'Không có'}</dd><dt>Nguồn</dt><dd>{d.source_label}</dd></dl></div>
            </div>
            <div className="ad-sec"><h4>Phụ huynh muốn hỏi</h4>{d.note ? <p style={{ margin: 0, fontWeight: 600 }}>“{d.note}”</p> : <p className="ad-muted" style={{ margin: 0 }}>Phụ huynh không để lại câu hỏi.</p>}</div>
            {d.status_note && d.status !== 'rejected' && <div className="ad-sec"><h4>Ghi chú phụ huynh đang thấy</h4><p style={{ margin: 0, fontWeight: 600 }}>{d.status_note}</p></div>}
            <div className="ad-sec"><h4>Phân công</h4>
                <div className="ad-grid ad-g3">
                    <Field label="Người phụ trách"><select className="ad-sel" disabled={!canWrite} value={d.assigned_to || ''} onChange={(e) => saveMeta({ assigned_to: e.target.value }, 'Đã giao hồ sơ')}><option value="">— chưa giao —</option>{meta.staff.map((s) => <option key={s}>{s}</option>)}</select></Field>
                    <Field label="Mức ưu tiên"><select className="ad-sel" disabled={!canWrite} value={d.priority} onChange={(e) => saveMeta({ priority: e.target.value }, 'Đã đặt ưu tiên')}>{Object.entries(meta.priorities).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                    <Field label="Nguồn hồ sơ"><select className="ad-sel" disabled={!canWrite} value={d.source} onChange={(e) => saveMeta({ source: e.target.value }, 'Đã lưu nguồn')}>{Object.entries(meta.sources).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                </div></div>
        </div>
    );
}

/* ---------------------------------------------------------------- liên hệ */
function Contact({ d, canWrite, onDone }: { d: AdmDetail; canWrite: boolean; onDone: () => void }) {
    const toast = useToast();
    const [kind, setKind] = useState('call');
    const [body, setBody] = useState('');
    const [tpl, setTpl] = useState<Template[]>([]);
    const [busy, setBusy] = useState(false);
    useEffect(() => { get<Template[]>('/templates').then(setTpl).catch(() => setTpl([])); }, []);
    const add = async () => {
        setBusy(true);
        try { const r = await send('post', `/admissions/${d.id}/events`, { kind, body }); toast.success('Đã ghi lịch sử', r.message); setBody(''); onDone(); }
        catch (e) { toast.error('Không ghi được', errMsg(e)); } finally { setBusy(false); }
    };
    const copyTpl = async (t: Template) => { const x = fill(t.body, d); setBody(x); try { await navigator.clipboard.writeText(x); toast.info('Đã sao chép nội dung', 'Dán vào Zalo/SMS để gửi, rồi bấm "Ghi nhận".'); } catch { /* bỏ qua */ } };
    return (
        <div className="ad-col" style={{ gap: 14 }}>
            {canWrite && (
                <div className="ad-sec ad-col" style={{ gap: 10 }}><h4 style={{ margin: 0 }}>Ghi nhận liên hệ với phụ huynh</h4>
                    <div className="ad-seg">{(['call', 'zalo', 'sms', 'email', 'visit', 'note'] as const).map((k) => <button key={k} className={`ad-pill ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{{ call: 'Gọi điện', zalo: 'Zalo', sms: 'SMS', email: 'Email', visit: 'Đến trường', note: 'Ghi chú' }[k]}</button>)}</div>
                    {tpl.length > 0 && <div className="ad-seg">{tpl.map((t) => <button key={t.id} className="ad-pill" title="Chèn và sao chép nội dung" onClick={() => copyTpl(t)}><Icon name="copy" size={13} /> {t.title}</button>)}</div>}
                    <textarea className="ad-ta" placeholder="Nội dung trao đổi, kết quả cuộc gọi, hẹn lịch…" value={body} onChange={(e) => setBody(e.target.value)} />
                    <div className="ad-row"><button className="ad-btn pri" disabled={busy || body.trim().length < 2} onClick={add}>{busy ? <Spinner /> : <Icon name="send" size={16} />} Ghi nhận</button>
                        <span className="ad-muted ad-small">Hồ sơ “Mới đăng ký” sẽ tự chuyển sang “Đã liên hệ”.</span></div></div>
            )}
            <ul className="ad-tl">{d.events.map((e) => (
                <li key={e.id} className={`k-${e.kind}`}><i><Icon name={KIND_ICON[e.kind] || 'file'} size={16} /></i>
                    <div><b>{e.kind_label}</b> <span className="ad-muted ad-small">· {e.actor} · {fdt(e.created_at)} ({ago(e.created_at)})</span><div style={{ fontWeight: 600, whiteSpace: 'pre-wrap' }}>{e.body}</div></div></li>
            ))}</ul>
        </div>
    );
}

/* ---------------------------------------------------------------- giấy tờ */
function Docs({ d, canWrite, onDone }: { d: AdmDetail; canWrite: boolean; onDone: () => void }) {
    const toast = useToast();
    const [busy, setBusy] = useState('');
    const toggle = async (key: string, received: boolean) => {
        setBusy(key);
        try { await send('put', `/admissions/${d.id}/docs`, { doc_key: key, received }); onDone(); } catch (e) { toast.error('Không cập nhật được', errMsg(e)); } finally { setBusy(''); }
    };
    const pct = Math.round((d.docs_count / d.docs_total) * 100);
    return (
        <div className="ad-col" style={{ gap: 12 }}>
            <div className="ad-sec"><div className="ad-between"><b>Đã nhận {d.docs_count}/{d.docs_total} loại giấy tờ</b><b>{pct}%</b></div><div className={`ad-bar ${pct >= 70 ? 'ok' : 'warn'}`} style={{ marginTop: 8 }}><i style={{ width: `${pct}%` }} /></div></div>
            {d.docs.map((x) => (
                <button key={x.key} className={`ad-chk ${x.received ? 'on' : ''}`} disabled={!canWrite || busy === x.key} onClick={() => toggle(x.key, !x.received)}>
                    <span className="box">{x.received && <Icon name="check" size={15} />}</span>
                    <span className="ad-grow"><b>{x.label}</b>{x.received && <div className="ad-muted ad-small">Nhận {fdt(x.received_at)} · {x.received_by}</div>}</span>
                    {busy === x.key && <Spinner />}
                </button>
            ))}
        </div>
    );
}

/* ---------------------------------------------------------------- xét tuyển */
function Exam({ d, canWrite, saveMeta, busy }: { d: AdmDetail; canWrite: boolean; saveMeta: (b: Record<string, unknown>, t?: string) => void; busy: boolean }) {
    const [f, setF] = useState({
        score_math: d.score_math?.toString() ?? '', score_lit: d.score_lit?.toString() ?? '', score_eng: d.score_eng?.toString() ?? '', bonus: d.bonus ? String(d.bonus) : '',
        interview_at: inputDt(d.interview_at), interview_result: d.interview_result || '', interview_note: d.interview_note || '',
    });
    const n = (v: string) => (v === '' ? 0 : Number(v));
    const total = (n(f.score_math) + n(f.score_lit) + n(f.score_eng) + n(f.bonus));
    const has = f.score_math !== '' || f.score_lit !== '' || f.score_eng !== '';
    const set = (k: string, v: string) => setF((o) => ({ ...o, [k]: v }));
    const save = () => saveMeta({
        score_math: f.score_math === '' ? null : Number(f.score_math), score_lit: f.score_lit === '' ? null : Number(f.score_lit), score_eng: f.score_eng === '' ? null : Number(f.score_eng),
        bonus: f.bonus === '' ? 0 : Number(f.bonus), interview_at: f.interview_at || null, interview_result: f.interview_result || null, interview_note: f.interview_note || null,
    }, 'Đã lưu kết quả xét tuyển');
    const sc = (k: 'score_math' | 'score_lit' | 'score_eng' | 'bonus', label: string) => (
        <Field label={label}><input className="ad-in" type="number" min={0} max={k === 'bonus' ? 5 : 10} step={0.25} disabled={!canWrite} value={f[k]} onChange={(e) => set(k, e.target.value)} /></Field>
    );
    return (
        <div className="ad-col" style={{ gap: 14 }}>
            <div className="ad-sec"><h4>Điểm xét tuyển</h4>
                <div className="ad-grid ad-g2">{sc('score_math', 'Điểm Toán')}{sc('score_lit', 'Điểm Ngữ văn')}{sc('score_eng', 'Điểm Tiếng Anh')}{sc('bonus', 'Điểm ưu tiên (tối đa 5)')}</div>
                <div className="ad-alert info" style={{ marginTop: 12 }}><Icon name="trend" /><div className="ad-grow">Tổng điểm xét tuyển: <b style={{ fontSize: 20 }}>{has ? total.toFixed(2) : '—'}</b></div></div></div>
            <div className="ad-sec"><h4>Phỏng vấn</h4>
                <div className="ad-grid ad-g2">
                    <Field label="Lịch phỏng vấn"><input className="ad-in" type="datetime-local" disabled={!canWrite} value={f.interview_at} onChange={(e) => set('interview_at', e.target.value)} /></Field>
                    <Field label="Kết quả"><select className="ad-sel" disabled={!canWrite} value={f.interview_result} onChange={(e) => set('interview_result', e.target.value)}><option value="">Chưa phỏng vấn</option><option value="pending">Chờ kết quả</option><option value="pass">Đạt</option><option value="fail">Chưa đạt</option></select></Field>
                </div>
                <div style={{ marginTop: 12 }}><Field label="Nhận xét"><textarea className="ad-ta" disabled={!canWrite} maxLength={255} value={f.interview_note} onChange={(e) => set('interview_note', e.target.value)} /></Field></div></div>
            {canWrite && <div className="ad-row"><button className="ad-btn pri" disabled={busy} onClick={save}>{busy ? <Spinner /> : <Icon name="check" size={16} />} Lưu kết quả xét tuyển</button></div>}
        </div>
    );
}