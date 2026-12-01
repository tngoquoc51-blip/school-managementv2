'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '../../_lib/api';
import { Empty, ErrorBox, Loading, Pill, fmtDT } from '../../_components/ui';
import { ATT_LABEL, FIELD_LABEL, hub, initials } from './hubApi';
import { Confirm } from './Modals';

type Props = { code: string; onClose: () => void; onChanged: () => void; onTransfer: (s: any) => void; ok: (m: string) => void; fail: (m: string) => void };
const TABS = [['info', 'Tổng quan'], ['grades', 'Học lực'], ['att', 'Chuyên cần'], ['log', 'Nhật ký']] as const;
const tone = (v: number | null) => (v == null ? '' : v >= 8 ? 'ok' : v >= 6.5 ? 'pri' : v >= 5 ? 'warn' : 'err');

export default function StudentDrawer({ code, onClose, onChanged, onTransfer, ok, fail }: Props) {
    const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [tab, setTab] = useState<(typeof TABS)[number][0]>('info');
    const [edit, setEdit] = useState(false); const [form, setForm] = useState({ full_name: '', gender: 'Nam', birth_date: '' }); const [ferr, setFerr] = useState<Record<string, string>>({});
    const [confirm, setConfirm] = useState<null | 'reset' | 'lock' | 'unlock'>(null); const [busy, setBusy] = useState(false); const [sem, setSem] = useState(0);

    const load = useCallback(() => {
        setErr('');
        hub.overview(code).then((x) => { setD(x); setSem((s) => s || x.semester); setForm({ full_name: x.student.full_name, gender: x.student.gender, birth_date: x.student.birth_date || '' }); }).catch((e) => setErr(e.message));
    }, [code]);
    useEffect(() => { setD(null); setTab('info'); setEdit(false); load(); }, [load]);
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && !confirm && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose, confirm]);

    const save = async () => {
        setBusy(true); setFerr({});
        try { const r = await hub.updateFields(code, form); ok(r.message || 'Đã cập nhật hồ sơ.'); setEdit(false); load(); onChanged(); }
        catch (e: any) { if (e instanceof ApiError && e.errors) setFerr(e.errors); fail(e.message); } finally { setBusy(false); }
    };
    const act = async () => {
        try {
            if (confirm === 'reset') { const r = await hub.resetPassword(code); ok(r.message || 'Đã đặt lại mật khẩu.'); }
            else { const r = await hub.lock(code, confirm === 'lock'); ok(r.message); }
            setConfirm(null); load(); onChanged();
        } catch (e: any) { fail(e.message); setConfirm(null); }
    };

    const s = d?.student, a = d?.account;
    const cur = d?.semesters?.find((x: any) => x.semester === sem);

    return (
        <div className="sh-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <aside className="sh-drawer" role="dialog" aria-modal="true" aria-label="Xem nhanh học sinh">
                <header className="sh-dh">
                    <div className="sh-av big">{s ? initials(s.full_name) : '…'}</div>
                    <div style={{ minWidth: 0 }}>
                        <h2>{s?.full_name || 'Đang tải…'}</h2>
                        <p>{s ? `${s.code} · ${s.gender} · ${s.birth_date || '—'} · Lớp ${s.class_name || 'chưa xếp'}` : code}</p>
                        {a && <div className="sh-tags"><Pill tone={a.status !== 'active' ? 'err' : a.default_password ? 'warn' : 'ok'}>{a.status !== 'active' ? 'Bị khóa' : a.default_password ? 'Mật khẩu mặc định' : 'Đã đổi mật khẩu'}</Pill>{d.gpa != null && <Pill tone={tone(d.gpa)}>ĐTB HK{d.semester}: {d.gpa}</Pill>}</div>}
                    </div>
                    <button className="sh-x" onClick={onClose} aria-label="Đóng">×</button>
                </header>
                {err ? <div style={{ padding: 20 }}><ErrorBox msg={err} retry={load} /></div> : !d ? <Loading /> : (
                    <>
                        <nav className="sh-tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</nav>
                        <div className="sh-db">
                            {tab === 'info' && (
                                <>
                                    <div className="sh-actions">
                                        <Link className="ac-btn sm" href={`/academic/students/${s.code}`}>Hồ sơ đầy đủ</Link>
                                        <button className="ac-btn sm ghost" onClick={() => setEdit(!edit)}>{edit ? 'Hủy sửa' : 'Sửa nhanh'}</button>
                                        {s.class_id && <button className="ac-btn sm ghost" onClick={() => onTransfer({ code: s.code, full_name: s.full_name, class_id: s.class_id, class_name: s.class_name, grade: s.grade })}>Chuyển lớp</button>}
                                        {a && <button className="ac-btn sm ghost" onClick={() => setConfirm('reset')}>Đặt lại mật khẩu</button>}
                                        {a && (a.status === 'active' ? <button className="ac-btn sm danger" onClick={() => setConfirm('lock')}>Khóa tài khoản</button> : <button className="ac-btn sm ok" onClick={() => setConfirm('unlock')}>Mở khóa</button>)}
                                    </div>
                                    {edit ? (
                                        <div className="sh-form box">
                                            <label>Họ và tên<input className="ac-in" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />{ferr.full_name && <small className="sh-err">{ferr.full_name}</small>}</label>
                                            <div className="sh-row2">
                                                <label>Giới tính<select className="ac-sel" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option>Nam</option><option>Nữ</option></select></label>
                                                <label>Ngày sinh (dd/mm/yyyy)<input className="ac-in" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />{ferr.birth_date && <small className="sh-err">{ferr.birth_date}</small>}</label>
                                            </div>
                                            <button className="ac-btn" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
                                            <small style={{ color: 'var(--mut)' }}>Các thông tin khác (liên hệ, gia đình, sức khỏe) chỉnh trong “Hồ sơ đầy đủ”.</small>
                                        </div>
                                    ) : (
                                        <dl className="sh-dl">
                                            <div><dt>Lớp</dt><dd>{s.class_name || '—'}{s.grade ? ` (Khối ${s.grade})` : ''}</dd></div>
                                            <div><dt>GVCN</dt><dd>{s.homeroom?.full_name || '—'}{s.homeroom?.phone ? ` · ${s.homeroom.phone}` : ''}</dd></div>
                                            <div><dt>Hạnh kiểm</dt><dd>{d.conduct ? `HK1: ${d.conduct.hk1 || '—'} · HK2: ${d.conduct.hk2 || '—'} · Cả năm: ${d.conduct.year || '—'}` : 'Chưa có'}</dd></div>
                                            <div><dt>Tên đăng nhập</dt><dd className="mono">{a?.username || 'Chưa có tài khoản'}</dd></div>
                                            <div><dt>Email</dt><dd>{a?.email || '—'}</dd></div>
                                            <div><dt>Đăng nhập gần nhất</dt><dd>{a?.last_login_at ? fmtDT(a.last_login_at) : 'Chưa đăng nhập'}</dd></div>
                                            <div><dt>Quá trình học</dt><dd>{d.class_history.map((h: any) => `${h.label}: ${h.name}`).join(' · ') || '—'}</dd></div>
                                        </dl>
                                    )}
                                </>
                            )}
                            {tab === 'grades' && (d.semesters.length === 0 ? <Empty text="Chưa có điểm trong năm học này." /> : (
                                <>
                                    <div className="sh-seg">{d.semesters.map((x: any) => <button key={x.semester} className={sem === x.semester ? 'on' : ''} onClick={() => setSem(x.semester)}>Học kỳ {x.semester}{x.gpa != null ? ` · ${x.gpa}` : ''}</button>)}</div>
                                    <div className="ac-tw"><table className="ac-table"><thead><tr><th>Môn</th><th>Thường xuyên</th><th>Giữa kỳ</th><th>Cuối kỳ</th><th>TBM</th></tr></thead><tbody>
                                    {cur?.subjects.map((g: any) => <tr key={g.subject}><td><b>{g.subject}</b></td><td>{g.tx.join(' · ') || '—'}</td><td>{g.gk ?? '—'}</td><td>{g.ck ?? '—'}</td><td><span className={`sh-score ${tone(g.tbm)}`}>{g.tbm ?? '—'}</span></td></tr>)}
                                    </tbody></table></div>
                                </>
                            ))}
                            {tab === 'att' && (
                                <>
                                    <div className="sh-kpis">
                                        {(['present', 'late', 'excused', 'unexcused'] as const).map((k) => <div key={k} className={k}><b>{d.attendance.year[k]}</b><span>{ATT_LABEL[k]}</span></div>)}
                                    </div>
                                    <p className="sh-hint">30 ngày gần đây: <b>{d.attendance.last30.unexcused}</b> tiết vắng không phép · <b>{d.attendance.last30.late}</b> lần đi muộn</p>
                                    <h4 className="sh-h4">Các tiết gần đây có vấn đề</h4>
                                    {d.attendance.recent.length === 0 ? <Empty text="Không có tiết vắng hay đi muộn." /> : (
                                        <ul className="sh-list">{d.attendance.recent.map((x: any, i: number) => <li key={i}><span>{x.att_date.split('-').reverse().join('/')} · Tiết {x.period} · {x.subject}</span><Pill tone={x.status === 'unexcused' ? 'err' : x.status === 'late' ? 'warn' : 'pri'}>{ATT_LABEL[x.status] || x.status}</Pill></li>)}</ul>
                                    )}
                                </>
                            )}
                            {tab === 'log' && (d.log.length === 0 ? <Empty text="Chưa có thay đổi nào được ghi nhận." /> : (
                                <ul className="sh-timeline">{d.log.map((x: any, i: number) => (
                                    <li key={i}><b>{FIELD_LABEL[x.field_key] || x.field_key}</b><span>{x.old_value ? `${x.old_value} → ` : ''}{x.new_value}</span><small>{x.reason} · {fmtDT(x.created_at)}{x.reviewed_by ? ` · ${x.reviewed_by}` : ''}</small></li>
                                ))}</ul>
                            ))}
                        </div>
                    </>
                )}
            </aside>
            {confirm && <Confirm
                title={confirm === 'reset' ? 'Đặt lại mật khẩu' : confirm === 'lock' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                text={confirm === 'reset' ? `Mật khẩu của ${s?.full_name} sẽ về mặc định và học sinh bị đăng xuất khỏi mọi thiết bị. Tiếp tục?` : confirm === 'lock' ? `${s?.full_name} sẽ không thể đăng nhập cho đến khi được mở khóa. Tiếp tục?` : `Cho phép ${s?.full_name} đăng nhập trở lại?`}
                danger={confirm !== 'unlock'} okText={confirm === 'reset' ? 'Đặt lại' : confirm === 'lock' ? 'Khóa' : 'Mở khóa'} onOk={act} onClose={() => setConfirm(null)} />}
        </div>
    );
}