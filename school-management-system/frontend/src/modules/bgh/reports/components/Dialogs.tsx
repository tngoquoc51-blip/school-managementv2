'use client';

import { useEffect, useState } from 'react';
import s from '../bgh.module.css';
import { bghApi, errorMessage } from '../api';
import { useBgh } from '../ctx';
import { dmy, fmtDT, num, pc, TERM, vnd } from '../format';
import type { ClassDetail, Profile, TeacherDetail } from '../types';
import { Chip, Drawer, Empty, ErrorBox, Field, Icon, Modal, Skeleton, useAsync, useToast } from '../ui';
import { HkChip, HlChip, Initials, Rank, Score, StackBar } from './bits';

/* ------------------------------------------------------------ hồ sơ học sinh */
export function StudentDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const c = useBgh(); const toast = useToast(); const a = useAsync<Profile>(); const [year, setYear] = useState(c.yearId);
    const load = () => a.run(() => bghApi.student(id, year));
    useEffect(() => { load(); }, [id, year, c.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const p = a.data;
    const resolve = async (wid: number, st: 'open' | 'resolved') => { try { const r = await bghApi.setWatch(wid, st, st === 'resolved' ? 'Đã xử lý' : undefined); toast('ok', r.message); load(); c.reload(); } catch (e) { toast('err', errorMessage(e)); } };
    return (
        <Drawer title="Hồ sơ học sinh" sub={p ? `${p.student.code} · năm học ${c.lk.years.find((y) => y.id === p.year_id)?.label ?? ''}` : ''} onClose={onClose}
                actions={p && c.me.can_admin ? <button className={`${s.btn} ${s.primary}`} onClick={() => c.openWatch(id)}><Icon name="eye" size={16} />Theo dõi</button> : undefined}>
            {a.error ? <ErrorBox message={a.error} onRetry={load} /> : !p ? <Skeleton h={300} /> : (
                <div className={s.stack}>
                    <div className={s.profileHead}>
                        <Initials name={p.student.name} />
                        <div><h3 style={{ margin: 0 }}>{p.student.name}</h3><span className={s.muted}>{p.student.gender} · sinh {dmy(p.student.birth_date)}{p.student.admission_year ? ` · khoá nhập học ${p.student.admission_year}` : ''}</span></div>
                    </div>
                    <div className={s.checks}>{p.history.map((h) => <button key={h.year_id} className={`${s.check} ${h.year_id === p.year_id ? s.checkOn : ''}`} onClick={() => setYear(h.year_id)}>{h.label} · {h.class_name}</button>)}</div>
                    {p.now && (
                        <div className={s.miniGrid}>
                            <div className={s.miniBox}><b><Score v={p.now.avg} /></b><span>ĐTB cả năm</span></div>
                            <div className={s.miniBox}><b>{p.now.rank ?? '—'}</b><span>Hạng trong lớp</span></div>
                            <div className={s.miniBox}><b><HlChip v={p.now.hl} /></b><span>Học lực</span></div>
                            <div className={s.miniBox}><b><HkChip v={p.now.hk} /></b><span>Hạnh kiểm</span></div>
                            <div className={s.miniBox}><b style={{ color: p.now.debt > 0 ? 'var(--danger)' : 'var(--ok)' }}>{vnd(p.now.debt)}</b><span>Còn nợ học phí</span></div>
                        </div>
                    )}
                    <h4 className={s.h4}>Bảng điểm theo môn</h4>
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Môn</th><th>Giáo viên</th><th className={s.r}>HK1</th><th className={s.r}>HK2</th><th className={s.r}>Cả năm</th></tr></thead><tbody>
                    {p.subjects.map((x) => <tr key={x.subject}><td><b>{x.subject}</b></td><td className={s.muted}>{x.teacher ?? '—'}</td>
                        {x.kind === 'score' ? (<><td className={s.r}><Score v={x.h1} /></td><td className={s.r}><Score v={x.h2} /></td><td className={s.r}><Score v={x.year} /></td></>) : (<><td className={s.r}>{x.a1 ?? '—'}</td><td className={s.r}>{x.a2 ?? '—'}</td><td className={s.r}><span className={s.muted}>nhận xét</span></td></>)}</tr>)}
                    {!p.subjects.length && <tr><td colSpan={5}><Empty title="Chưa có điểm trong năm học này" /></td></tr>}
                    </tbody></table></div>
                    <h4 className={s.h4}>Hạnh kiểm</h4>
                    {p.conduct ? <div className={s.rowBar}><span>HK1: <HkChip v={p.conduct.hk1} /></span><span>HK2: <HkChip v={p.conduct.hk2} /></span><span>Cả năm: <HkChip v={p.conduct.year_result} /></span></div> : <span className={s.muted}>Chưa có dữ liệu hạnh kiểm.</span>}
                    <h4 className={s.h4}>Học phí</h4>
                    {p.invoices.length ? <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Khoản thu</th><th>Hạn</th><th className={s.r}>Phải thu</th><th className={s.r}>Đã thu</th><th className={s.r}>Còn</th></tr></thead><tbody>
                    {p.invoices.map((i) => <tr key={i.id}><td><b>{i.title}</b><span className={s.sub}>{i.code} · {TERM[i.term] ?? i.term}</span></td><td>{dmy(i.due_date)}</td><td className={s.r}>{num(i.total)}</td><td className={s.r}>{num(i.paid)}</td><td className={`${s.r} ${i.remain > 0 ? s.neg : s.pos}`}>{i.remain > 0 ? num(i.remain) : 'Đủ'}</td></tr>)}</tbody></table></div> : <span className={s.muted}>Không có khoản thu.</span>}
                    <h4 className={s.h4}>Theo dõi của Ban Giám hiệu</h4>
                    {p.watch.length === 0 ? <span className={s.muted}>Chưa có ghi chú theo dõi.</span> : p.watch.map((w) => (
                        <div key={w.id} className={`${s.watchItem} ${w.status === 'resolved' ? s.watchDone : ''}`}>
                            <div className={s.rowBar}><Chip tone={w.status === 'open' ? 'danger' : 'ok'}>{w.status === 'open' ? 'Đang theo dõi' : 'Đã xử lý'}</Chip><b>{c.lk.categories[w.category] ?? w.category}</b><span className={s.grow} /><span className={s.muted}>{fmtDT(w.created_at)} · {w.created_by}</span></div>
                            <div>{w.note || <i className={s.muted}>Không có ghi chú</i>}</div>
                            {c.me.can_admin && <div><button className={s.btnSm} onClick={() => resolve(w.id, w.status === 'open' ? 'resolved' : 'open')}>{w.status === 'open' ? 'Đánh dấu đã xử lý' : 'Mở lại'}</button></div>}
                        </div>))}
                    {p.now && <div className={s.btnRow}>
                        <button className={s.btn} onClick={() => { c.openClass(p.now!.class_id); }}><Icon name="school" size={16} />Xem lớp {p.now.class_name}</button>
                        {c.me.can_admin && <button className={s.btn} onClick={() => c.openNotify(p.now!.class_id, { title: `Trao đổi về học sinh ${p.student.name}`, message: `Đề nghị GVCN lớp ${p.now!.class_name} cho biết tình hình và biện pháp hỗ trợ em ${p.student.name} (${p.student.code}).` })}><Icon name="send" size={16} />Nhắn GVCN</button>}
                    </div>}
                </div>)}
        </Drawer>
    );
}

/* ------------------------------------------------------------ chi tiết lớp */
export function ClassDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const c = useBgh(); const a = useAsync<ClassDetail>();
    const load = () => a.run(() => bghApi.classDetail(id, c.scope));
    useEffect(() => { load(); }, [id, c.scope.year_id, c.scope.semester, c.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const d = a.data; const sm = d?.summary;
    return (
        <Drawer title={d ? `Lớp ${d.class.name}` : 'Chi tiết lớp'} sub={d ? <>GVCN: <b>{d.class.homeroom ?? 'chưa phân công'}</b> · {sm?.size ?? 0} học sinh</> : ''} onClose={onClose}
                actions={d && c.me.can_admin ? <button className={`${s.btn} ${s.primary}`} onClick={() => c.openNotify(id)}><Icon name="send" size={16} />Nhắn GVCN</button> : undefined}>
            {a.error ? <ErrorBox message={a.error} onRetry={load} /> : !d ? <Skeleton h={300} /> : (
                <div className={s.stack}>
                    {sm && <div className={s.miniGrid}>
                        <div className={s.miniBox}><b><Score v={sm.avg} /></b><span>ĐTB lớp (hạng {sm.rank ?? '—'}/18)</span></div>
                        <div className={s.miniBox}><b>{pc(sm.good_pct)}</b><span>Khá – Giỏi</span></div>
                        <div className={s.miniBox}><b>{pc(sm.weak_pct)}</b><span>Yếu – Kém</span></div>
                        <div className={s.miniBox}><b>{sm.at_risk}</b><span>HS cần kèm cặp</span></div>
                        <div className={s.miniBox}><b>{pc(sm.collect_pct)}</b><span>Đã thu học phí</span></div>
                    </div>}
                    <h4 className={s.h4}>Học lực</h4><StackBar data={d.hl} kind="hl" />
                    <h4 className={s.h4}>Hạnh kiểm</h4><StackBar data={d.hk} kind="hk" />
                    <h4 className={s.h4}>Điểm trung bình theo môn · giáo viên bộ môn</h4>
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Môn</th><th>Giáo viên</th><th className={s.r}>ĐTB</th><th className={s.r}>% ≥8</th><th className={s.r}>% &lt;5</th></tr></thead><tbody>
                    {d.subjects.map((x) => <tr key={x.id}><td><b>{x.name}</b></td><td>{x.teacher_id ? <button className={s.link} onClick={() => c.openTeacher(x.teacher_id!)}>{x.teacher}</button> : <span className={s.muted}>—</span>}</td><td className={s.r}><Score v={x.avg} /></td><td className={s.r}>{pc(x.good_pct)}</td><td className={s.r}>{pc(x.weak_pct)}</td></tr>)}</tbody></table></div>
                    <h4 className={s.h4}>Danh sách học sinh ({d.students.length})</h4>
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Hạng</th><th>Học sinh</th><th className={s.r}>ĐTB</th><th>Học lực</th><th>Hạnh kiểm</th><th className={s.r}>Còn nợ</th></tr></thead><tbody>
                    {d.students.map((x) => <tr key={x.id} className={s.click} onClick={() => c.openStudent(x.id)}><td><Rank n={x.rank} /></td><td><b>{x.name}</b><span className={s.sub}>{x.code}</span></td><td className={s.r}><Score v={x.avg} /></td><td><HlChip v={x.hl} /></td><td><HkChip v={x.hk} /></td><td className={`${s.r} ${x.debt > 0 ? s.neg : ''}`}>{x.debt > 0 ? num(x.debt) : '—'}</td></tr>)}</tbody></table></div>
                </div>)}
        </Drawer>
    );
}

/* ------------------------------------------------------------ chi tiết giáo viên */
export function TeacherDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const c = useBgh(); const a = useAsync<TeacherDetail>();
    const load = () => a.run(() => bghApi.teacher(id, c.scope));
    useEffect(() => { load(); }, [id, c.scope.year_id, c.scope.semester]); // eslint-disable-line react-hooks/exhaustive-deps
    const d = a.data;
    return (
        <Drawer title={d ? d.teacher.name : 'Giáo viên'} sub={d ? `${d.teacher.code} · môn chính: ${d.teacher.main_subject ?? '—'}` : ''} onClose={onClose}>
            {a.error ? <ErrorBox message={a.error} onRetry={load} /> : !d ? <Skeleton h={260} /> : (
                <div className={s.stack}>
                    {d.homeroom.length > 0 && <div className={s.infoLine}><Icon name="school" size={16} />Chủ nhiệm: {d.homeroom.map((h) => <button key={h.id} className={s.link} onClick={() => c.openClass(h.id)}>{h.name}</button>)}</div>}
                    <h4 className={s.h4}>Phân công giảng dạy &amp; kết quả</h4>
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Lớp</th><th>Môn</th><th className={s.r}>HS</th><th className={s.r}>ĐTB</th><th className={s.r}>% ≥8</th><th className={s.r}>% &lt;5</th></tr></thead><tbody>
                    {d.assignments.map((x, i) => <tr key={i} className={s.click} onClick={() => c.openClass(x.class_id)}><td><b>{x.class_name}</b></td><td>{x.subject}</td><td className={s.r}>{x.n || '—'}</td><td className={s.r}>{x.kind === 'score' ? <Score v={x.avg} /> : <span className={s.muted}>nhận xét</span>}</td><td className={s.r}>{x.kind === 'score' ? pc(x.good_pct) : '—'}</td><td className={s.r}>{x.kind === 'score' ? pc(x.weak_pct) : '—'}</td></tr>)}</tbody></table></div>
                </div>)}
        </Drawer>
    );
}

/* ------------------------------------------------------------ theo dõi học sinh */
export function WatchDialog({ studentId, preset, onClose }: { studentId: number; preset?: string; onClose: () => void }) {
    const c = useBgh(); const toast = useToast();
    const [cat, setCat] = useState(preset || 'hoc_luc'); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const [name, setName] = useState('');
    useEffect(() => { bghApi.student(studentId, c.yearId).then((p) => setName(`${p.student.name} · ${p.now?.class_name ?? ''}`)).catch(() => {}); }, [studentId, c.yearId]);
    const go = async () => {
        setBusy(true); setErr('');
        try { const r = await bghApi.addWatch({ student_id: studentId, year_id: c.yearId, category: cat, note }); toast('ok', r.message); c.reload(); onClose(); } catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };
    return (
        <Modal title="Đưa vào danh sách theo dõi" sub={name} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang lưu…' : 'Lưu theo dõi'}</button></>}>
            <Field label="Nhóm theo dõi"><div className={s.checks}>{Object.entries(c.lk.categories).map(([k, v]) => <button key={k} type="button" className={`${s.check} ${cat === k ? s.checkOn : ''}`} onClick={() => setCat(k)}>{v}</button>)}</div></Field>
            <Field label="Ghi chú / chỉ đạo (tối đa 500 ký tự)"><textarea className={`${s.input} ${s.textarea}`} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: Đề nghị GVCN gặp phụ huynh trước tuần thi HK1…" /></Field>
            {err && <div className={s.errLine}><Icon name="alert" size={16} />{err}</div>}
        </Modal>
    );
}

/* ------------------------------------------------------------ nhắn GVCN */
export function NotifyDialog({ classId, preset, onClose }: { classId: number; preset?: { title?: string; message?: string }; onClose: () => void }) {
    const c = useBgh(); const toast = useToast(); const cls = c.lk.classes.find((x) => x.id === classId);
    const [cid, setCid] = useState(classId); const [title, setTitle] = useState(preset?.title ?? ''); const [msg, setMsg] = useState(preset?.message ?? ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const list = c.lk.classes.filter((x) => x.year_id === c.yearId);
    const cur = list.find((x) => x.id === cid) ?? cls;
    const go = async () => {
        setBusy(true); setErr('');
        try { const r = await bghApi.notify({ class_id: cid, title, message: msg }); toast('ok', r.message); onClose(); } catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };
    return (
        <Modal title="Gửi thông báo tới giáo viên chủ nhiệm" sub={cur ? `Lớp ${cur.name} · GVCN ${cur.homeroom ?? 'chưa phân công'}` : ''} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}><Icon name="send" size={16} />{busy ? 'Đang gửi…' : 'Gửi thông báo'}</button></>}>
            <Field label="Lớp"><select className={s.input} value={cid} onChange={(e) => setCid(Number(e.target.value))}>{list.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.homeroom ?? 'chưa có GVCN'}</option>)}</select></Field>
            <Field label="Tiêu đề"><input className={s.input} value={title} maxLength={250} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Báo cáo học sinh yếu HK1" /></Field>
            <Field label="Nội dung"><textarea className={`${s.input} ${s.textarea}`} value={msg} maxLength={2000} onChange={(e) => setMsg(e.target.value)} /></Field>
            <div className={s.infoLine}><Icon name="info" size={16} />Thông báo được ghi vào hệ thống thông báo nội bộ (sm_notifications).</div>
            {err && <div className={s.errLine}><Icon name="alert" size={16} />{err}</div>}
        </Modal>
    );
}

/* ------------------------------------------------------------ chốt báo cáo */
export function SnapshotDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
    const c = useBgh(); const toast = useToast(); const y = c.lk.years.find((x) => x.id === c.yearId);
    const sem = ['Cả năm', 'Học kỳ 1', 'Học kỳ 2'][c.semester];
    const [title, setTitle] = useState(`Báo cáo ${sem.toLowerCase()} năm học ${y?.label ?? ''}`); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { setBusy(true); setErr(''); try { const r = await bghApi.addSnapshot({ title, year_id: c.yearId, semester: c.semester, note }); toast('ok', r.message); onDone(); onClose(); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title="Chốt báo cáo" sub={`${sem} · năm học ${y?.label ?? ''}`} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}><Icon name="file" size={16} />{busy ? 'Đang chốt…' : 'Chốt & lưu'}</button></>}>
            <div className={s.infoLine}><Icon name="info" size={16} />Hệ thống lưu lại ảnh chụp toàn bộ số liệu (tổng quan, lớp, giáo viên, hạnh kiểm, tài chính) tại thời điểm này để đối chiếu và báo cáo sau.</div>
            <Field label="Tên báo cáo"><input className={s.input} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Ghi chú"><textarea className={`${s.input} ${s.textarea}`} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></Field>
            {err && <div className={s.errLine}><Icon name="alert" size={16} />{err}</div>}
        </Modal>
    );
}