'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ApiError } from '../../_lib/api';
import { Empty, ErrorBox, Loading, Pill, Toast, fmt, fmtDT, useApi, useToast } from '../../_components/ui';
import { ATT_LABEL, FIELD_LABEL, hub, initials } from '../_hub/hubApi';
import { Confirm, TransferModal } from '../_hub/Modals';
import '../_hub/hub.css';
import '../_hub/detail.css';

type F = { k: string; l: string; kind?: 'text' | 'select'; opts?: string[]; ph?: string; wide?: boolean };
const SECTIONS: { t: string; f: F[] }[] = [
    { t: 'Thông tin cá nhân', f: [
            { k: 'full_name', l: 'Họ và tên' }, { k: 'gender', l: 'Giới tính', kind: 'select', opts: ['Nam', 'Nữ'] }, { k: 'birth_date', l: 'Ngày sinh', ph: 'dd/mm/yyyy' },
            { k: 'ethnicity', l: 'Dân tộc' }, { k: 'religion', l: 'Tôn giáo' }, { k: 'birth_place', l: 'Nơi sinh' }, { k: 'hometown', l: 'Quê quán' }, { k: 'permanent_address', l: 'Địa chỉ thường trú', wide: true }] },
    { t: 'Liên hệ', f: [
            { k: 'phone', l: 'Số điện thoại' }, { k: 'current_address', l: 'Địa chỉ hiện tại', wide: true },
            { k: 'emergency_name', l: 'Người liên hệ khẩn cấp' }, { k: 'emergency_relation', l: 'Quan hệ' }, { k: 'emergency_phone', l: 'SĐT khẩn cấp' }] },
    { t: 'Gia đình', f: [
            { k: 'father_name', l: 'Họ tên bố' }, { k: 'father_job', l: 'Nghề nghiệp bố' }, { k: 'father_phone', l: 'SĐT bố' },
            { k: 'mother_name', l: 'Họ tên mẹ' }, { k: 'mother_job', l: 'Nghề nghiệp mẹ' }, { k: 'mother_phone', l: 'SĐT mẹ' },
            { k: 'guardian_name', l: 'Người giám hộ' }, { k: 'guardian_relation', l: 'Quan hệ giám hộ' }, { k: 'guardian_phone', l: 'SĐT giám hộ' }] },
    { t: 'Sức khỏe', f: [
            { k: 'blood_type', l: 'Nhóm máu', kind: 'select', opts: ['', 'A', 'B', 'AB', 'O'] }, { k: 'height_cm', l: 'Chiều cao (cm)' }, { k: 'weight_kg', l: 'Cân nặng (kg)' }, { k: 'health_note', l: 'Ghi chú sức khỏe', wide: true }] },
];
const TABS = [['profile', 'Hồ sơ'], ['grades', 'Học lực'], ['att', 'Chuyên cần'], ['acct', 'Tài khoản & nhật ký']] as const;
const tone = (v: number | null) => (v == null ? '' : v >= 8 ? 'ok' : v >= 6.5 ? 'pri' : v >= 5 ? 'warn' : 'err');

const flat = (p: any): Record<string, string> => {
    const s = p.student, pe = p.personal, c = p.contact, fa = p.family, h = p.health;
    const v = (x: any) => (x === null || x === undefined ? '' : String(x));
    return {
        full_name: v(s.full_name), gender: v(s.gender), birth_date: v(s.birth_date), ethnicity: v(pe.ethnicity), religion: v(pe.religion), birth_place: v(pe.birth_place), hometown: v(pe.hometown), permanent_address: v(pe.permanent_address),
        phone: v(c.phone), current_address: v(c.current_address), emergency_name: v(c.emergency_name), emergency_relation: v(c.emergency_relation), emergency_phone: v(c.emergency_phone),
        father_name: v(fa.father.name), father_job: v(fa.father.job), father_phone: v(fa.father.phone), mother_name: v(fa.mother.name), mother_job: v(fa.mother.job), mother_phone: v(fa.mother.phone),
        guardian_name: v(fa.guardian.name), guardian_relation: v(fa.guardian.relation), guardian_phone: v(fa.guardian.phone),
        blood_type: v(h.blood_type), height_cm: v(h.height_cm), weight_kg: v(h.weight_kg), health_note: v(h.note),
    };
};

function Ring({ value }: { value: number }) {
    const r = 30, c = 2 * Math.PI * r;
    return (
        <svg width="76" height="76" role="img" aria-label={`Hồ sơ hoàn thiện ${value}%`}>
            <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="7" />
            <circle cx="38" cy="38" r={r} fill="none" stroke={value >= 80 ? '#6ee7b7' : '#fcd34d'} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 38 38)" />
            <text x="38" y="38" textAnchor="middle" dominantBaseline="central" fill="#fff" fontWeight="800" fontSize="15">{value}%</text>
        </svg>
    );
}

export default function StudentDetail() {
    const { code } = useParams<{ code: string }>();
    const { data, err, loading, reload } = useApi<any>(`students/${code}`);
    const [ov, setOv] = useState<any>(null);
    const [tab, setTab] = useState<(typeof TABS)[number][0]>('profile');
    const [editing, setEditing] = useState<number | null>(null);
    const [form, setForm] = useState<Record<string, string>>({}); const [errors, setErrors] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState<null | 'reset' | 'lock' | 'unlock'>(null);
    const [transfer, setTransfer] = useState<any>(null); const [classes, setClasses] = useState<any[]>([]);
    const [sem, setSem] = useState(0);
    const toast = useToast();

    const loadOv = useCallback(() => { hub.overview(code).then((x) => { setOv(x); setSem((s) => s || x.semester); }).catch(() => {}); }, [code]);
    useEffect(() => { loadOv(); }, [loadOv]);
    const refresh = () => { reload(); loadOv(); };
    const base = useMemo(() => (data ? flat(data.profile) : {}), [data]);

    if (loading && !data) return <Loading />;
    if (err || !data) return <ErrorBox msg={err || 'Không tìm thấy học sinh'} retry={reload} />;
    const p = data.profile, a = data.account;
    const lockedNow = a && a.status !== 'active';

    const startEdit = (i: number) => { const o: Record<string, string> = {}; SECTIONS[i].f.forEach((f) => (o[f.k] = base[f.k] ?? '')); setForm(o); setErrors({}); setEditing(i); };
    const save = async () => {
        const changed: Record<string, string> = {};
        Object.keys(form).forEach((k) => { if (form[k] !== base[k]) changed[k] = form[k]; });
        if (!Object.keys(changed).length) { setEditing(null); return; }
        setBusy(true); setErrors({});
        try { const r = await hub.updateFields(code, changed); toast.ok(r.message || 'Đã cập nhật hồ sơ.'); setEditing(null); refresh(); }
        catch (e: any) { setErrors(e instanceof ApiError && e.errors ? e.errors : {}); toast.fail(e.message); } finally { setBusy(false); }
    };
    const runConfirm = async () => {
        try {
            if (confirm === 'reset') { const r = await hub.resetPassword(code); toast.ok(r.message || 'Đã đặt lại mật khẩu.'); }
            else { const r = await hub.lock(code, confirm === 'lock'); toast.ok(r.message); }
            setConfirm(null); refresh();
        } catch (e: any) { toast.fail(e.message); setConfirm(null); }
    };
    const openTransfer = async () => {
        try { const st = await hub.stats(); setClasses(st.classes); setTransfer({ code: p.student.code, full_name: p.student.full_name, class_id: p.class?.id ?? ov?.student?.class_id, class_name: p.class?.name, grade: ov?.student?.grade }); }
        catch (e: any) { toast.fail(e.message); }
    };
    const print = () => { setTab('profile'); setTimeout(() => window.print(), 150); };
    const sectionOf = (key: string) => SECTIONS.findIndex((s) => s.f.some((f) => f.k === key));
    const cur = ov?.semesters?.find((x: any) => x.semester === sem);

    return (
        <div className="sd-print">
            <p className="sd-noprint" style={{ marginBottom: 10 }}><Link href="/academic/students" style={{ color: '#0369a1', fontWeight: 600 }}>← Danh sách học sinh</Link></p>
            <div className="sd-printhead"><b>TRƯỜNG THPT NGÔ SỸ LIÊN</b><span>HỒ SƠ HỌC SINH · In ngày {new Date().toLocaleDateString('vi-VN')}</span></div>

            <section className="sd-hero">
                <div className="sh-av big">{initials(p.student.full_name)}</div>
                <div className="sd-hero-m">
                    <h1>{p.student.full_name}</h1>
                    <p>{p.student.code} · {p.student.gender} · {p.student.birth_date} ({p.student.age} tuổi) · Nhập học {p.student.admission_year}</p>
                    <p>Lớp <b>{p.class?.name ?? 'chưa xếp'}</b> · GVCN: {p.class?.homeroom ?? '—'}</p>
                    <div className="sh-tags">
                        {a && <Pill tone={lockedNow ? 'err' : a.default_password ? 'warn' : 'ok'}>{lockedNow ? 'Tài khoản bị khóa' : a.default_password ? 'Mật khẩu mặc định' : 'Tài khoản hoạt động'}</Pill>}
                        {ov?.gpa != null && <Pill tone={tone(ov.gpa)}>ĐTB HK{ov.semester}: {ov.gpa}</Pill>}
                        {ov?.conduct?.year && <Pill>Hạnh kiểm: {ov.conduct.year}</Pill>}
                    </div>
                </div>
                <div className="sd-ring"><Ring value={p.completeness.percent} /><small>Hoàn thiện hồ sơ</small></div>
                <div className="sd-hero-a sd-noprint">
                    <button className="ac-btn" onClick={() => startEdit(0)}>Chỉnh sửa hồ sơ</button>
                    <button className="ac-btn ghost" onClick={print}>In hồ sơ</button>
                    <button className="ac-btn ghost" onClick={openTransfer}>Chuyển lớp</button>
                    {a && <button className="ac-btn ghost" onClick={() => setConfirm('reset')}>Đặt lại mật khẩu</button>}
                    {a && (lockedNow ? <button className="ac-btn ok" onClick={() => setConfirm('unlock')}>Mở khóa</button> : <button className="ac-btn danger" onClick={() => setConfirm('lock')}>Khóa tài khoản</button>)}
                </div>
            </section>

            <nav className="sh-tabs sd-tabs sd-noprint">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</nav>

            {tab === 'profile' && (
                <div className="sd-grid">
                    <div className="sd-col">
                        {SECTIONS.map((s, i) => (
                            <section key={s.t} className="ac-card sd-sec">
                                <header className="ac-card-h"><h2>{s.t}</h2>{editing !== i && <button className="ac-btn ghost sm sd-noprint" onClick={() => startEdit(i)}>Sửa</button>}</header>
                                <div className="ac-card-b">
                                    {editing === i ? (
                                        <>
                                            <div className="sd-fields">
                                                {s.f.map((f) => (
                                                    <label key={f.k} className={f.wide ? 'wide' : ''}>{f.l}
                                                        {f.kind === 'select'
                                                            ? <select className="ac-sel" value={form[f.k] ?? ''} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })}>{f.opts!.map((o) => <option key={o} value={o}>{o || '—'}</option>)}</select>
                                                            : <input className="ac-in" placeholder={f.ph} value={form[f.k] ?? ''} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} />}
                                                        {errors[f.k] && <small className="sh-err">{errors[f.k]}</small>}
                                                    </label>
                                                ))}
                                            </div>
                                            <div className="sd-save"><button className="ac-btn ghost" onClick={() => setEditing(null)}>Hủy</button><button className="ac-btn" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</button></div>
                                        </>
                                    ) : (
                                        <div className="sd-kv">{s.f.map((f) => <div key={f.k} className={f.wide ? 'wide' : ''}><small>{f.l}</small><b>{base[f.k] || <span className="sh-mut">—</span>}</b></div>)}</div>
                                    )}
                                </div>
                            </section>
                        ))}
                    </div>
                    <aside className="sd-col sd-noprint">
                        <section className="ac-card"><header className="ac-card-h"><h2>Mức hoàn thiện hồ sơ</h2></header><div className="ac-card-b">
                            <div className="sd-bar"><i style={{ width: `${p.completeness.percent}%` }} className={p.completeness.percent >= 80 ? 'ok' : 'warn'} /></div>
                            {p.completeness.missing.length ? (
                                <>
                                    <small className="sh-mut">Còn thiếu — bấm để bổ sung:</small>
                                    <ul className="sd-missing">{p.completeness.missing.map((m: any) => <li key={m.key}><button onClick={() => { const i = sectionOf(m.key); if (i >= 0) startEdit(i); }}>{m.label}</button></li>)}</ul>
                                </>
                            ) : <Pill tone="ok">Hồ sơ đầy đủ</Pill>}
                        </div></section>
                        {ov && (
                            <section className="ac-card"><header className="ac-card-h"><h2>Tóm tắt nhanh</h2></header><div className="ac-card-b">
                                <div className="sh-kpis">{(['present', 'late', 'excused', 'unexcused'] as const).map((k) => <div key={k} className={k}><b>{ov.attendance.year[k]}</b><span>{ATT_LABEL[k]}</span></div>)}</div>
                                <p className="sh-hint">30 ngày gần đây: <b>{ov.attendance.last30.unexcused}</b> tiết vắng không phép · <b>{ov.attendance.last30.late}</b> lần đi muộn</p>
                            </div></section>
                        )}
                    </aside>
                </div>
            )}

            {tab === 'grades' && (
                <>
                    <section className="ac-card"><header className="ac-card-h"><h2>Điểm các môn năm học hiện tại</h2></header><div className="ac-card-b">
                        {!ov || ov.semesters.length === 0 ? <Empty text="Chưa có điểm trong năm học này." /> : (
                            <>
                                <div className="sh-seg">{ov.semesters.map((x: any) => <button key={x.semester} className={sem === x.semester ? 'on' : ''} onClick={() => setSem(x.semester)}>Học kỳ {x.semester}{x.gpa != null ? ` · ĐTB ${x.gpa}` : ''}</button>)}</div>
                                <div className="ac-tw"><table className="ac-table"><thead><tr><th>Môn</th><th>Thường xuyên</th><th>Giữa kỳ</th><th>Cuối kỳ</th><th>TBM</th></tr></thead><tbody>
                                {cur?.subjects.map((g: any) => <tr key={g.subject}><td><b>{g.subject}</b></td><td>{g.tx.join(' · ') || '—'}</td><td>{g.gk ?? '—'}</td><td>{g.ck ?? '—'}</td><td><span className={`sh-score ${tone(g.tbm)}`}>{g.tbm ?? '—'}</span></td></tr>)}
                                </tbody></table></div>
                            </>
                        )}
                    </div></section>
                    <section className="ac-card" style={{ marginTop: 16 }}><header className="ac-card-h"><h2>Kết quả các năm học</h2></header>
                        <div className="ac-tw"><table className="ac-table"><thead><tr><th>Năm học</th><th>Lớp</th><th className="n">HK1</th><th className="n">HK2</th><th className="n">Cả năm</th><th>Học lực</th><th>Hạnh kiểm</th></tr></thead><tbody>
                        {p.academic.history.map((h: any) => <tr key={h.year}><td>{h.year}</td><td>{h.class}</td><td className="n">{fmt(h.hk1)}</td><td className="n">{fmt(h.hk2)}</td><td className="n"><b>{fmt(h.avg)}</b></td><td>{h.rank ? <Pill>{h.rank}</Pill> : '—'}</td><td>{h.conduct_year ? <Pill>{h.conduct_year}</Pill> : '—'}</td></tr>)}
                        </tbody></table></div>
                    </section>
                </>
            )}

            {tab === 'att' && (
                <section className="ac-card"><header className="ac-card-h"><h2>Chuyên cần năm học hiện tại</h2></header><div className="ac-card-b">
                    {!ov ? <Loading /> : (
                        <>
                            <div className="sh-kpis">{(['present', 'late', 'excused', 'unexcused'] as const).map((k) => <div key={k} className={k}><b>{ov.attendance.year[k]}</b><span>{ATT_LABEL[k]}</span></div>)}</div>
                            <p className="sh-hint">30 ngày gần đây: <b>{ov.attendance.last30.unexcused}</b> tiết vắng không phép · <b>{ov.attendance.last30.late}</b> lần đi muộn</p>
                            <h4 className="sh-h4">Các tiết gần đây có vấn đề</h4>
                            {ov.attendance.recent.length === 0 ? <Empty text="Không có tiết vắng hay đi muộn." /> : (
                                <ul className="sh-list">{ov.attendance.recent.map((x: any, i: number) => <li key={i}><span>{x.att_date.split('-').reverse().join('/')} · Tiết {x.period} · {x.subject}</span><Pill tone={x.status === 'unexcused' ? 'err' : x.status === 'late' ? 'warn' : 'pri'}>{ATT_LABEL[x.status] || x.status}</Pill></li>)}</ul>
                            )}
                        </>
                    )}
                </div></section>
            )}

            {tab === 'acct' && (
                <div className="sd-grid">
                    <section className="ac-card"><header className="ac-card-h"><h2>Tài khoản đăng nhập</h2></header><div className="ac-card-b">
                        {!a ? <Empty text="Học sinh chưa có tài khoản." /> : (
                            <div className="sd-kv one">
                                <div><small>Tên đăng nhập</small><b className="mono">{a.username}</b></div>
                                <div><small>Gmail khôi phục</small><b>{a.email && !/@thpt\.edu\.vn$/i.test(a.email) ? a.email : 'Chưa liên kết'}</b></div>
                                <div><small>Trạng thái</small>{lockedNow ? <Pill tone="err">Bị khóa</Pill> : a.locked ? <Pill tone="err">Tạm khóa do nhập sai</Pill> : a.default_password ? <Pill tone="warn">Đang dùng mật khẩu mặc định</Pill> : <Pill tone="ok">Hoạt động</Pill>}</div>
                                <div><small>Đăng nhập gần nhất</small><b>{a.last_login_at ? fmtDT(a.last_login_at) : 'Chưa đăng nhập'}</b></div>
                            </div>
                        )}
                    </div></section>
                    <section className="ac-card"><header className="ac-card-h"><h2>Nhật ký thay đổi</h2></header><div className="ac-card-b">
                        {!ov || ov.log.length === 0 ? <Empty text="Chưa có thay đổi nào được ghi nhận." /> : (
                            <ul className="sh-timeline">{ov.log.map((x: any, i: number) => (
                                <li key={i}><b>{FIELD_LABEL[x.field_key] || x.field_key} <Pill tone={x.status === 'approved' ? 'ok' : x.status === 'pending' ? 'warn' : 'mut'}>{x.status === 'approved' ? 'Đã duyệt' : x.status === 'pending' ? 'Chờ duyệt' : 'Từ chối'}</Pill></b>
                                    <span>{x.old_value ? `${x.old_value} → ` : ''}{x.new_value}</span><small>{x.reason} · {fmtDT(x.created_at)}{x.reviewed_by ? ` · ${x.reviewed_by}` : ''}</small></li>
                            ))}</ul>
                        )}
                    </div></section>
                </div>
            )}

            {confirm && <Confirm title={confirm === 'reset' ? 'Đặt lại mật khẩu' : confirm === 'lock' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                                 text={confirm === 'reset' ? `Mật khẩu của ${p.student.full_name} sẽ về mặc định, tài khoản được mở khóa và học sinh bị đăng xuất khỏi mọi thiết bị.` : confirm === 'lock' ? `${p.student.full_name} sẽ không thể đăng nhập cho đến khi được mở khóa.` : `Cho phép ${p.student.full_name} đăng nhập trở lại?`}
                                 danger={confirm !== 'unlock'} okText={confirm === 'reset' ? 'Đặt lại' : confirm === 'lock' ? 'Khóa' : 'Mở khóa'} onOk={runConfirm} onClose={() => setConfirm(null)} />}
            {transfer && <TransferModal student={transfer} classes={classes} onClose={() => setTransfer(null)} fail={toast.fail} onDone={(m) => { setTransfer(null); toast.ok(m); refresh(); }} />}
            <Toast t={toast.t} clear={toast.clear} />
        </div>
    );
}