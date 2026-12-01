'use client';
// Ngăn chi tiết một lớp: tổng quan · học sinh · ban cán sự & tổ · môn học – giáo viên · sổ ghi chú · lịch sử.
import React, { useEffect, useMemo, useState } from 'react';
import { Btn, Drawer, Empty, ErrorBox, Field, FLAG, HL, Ico, KIND_L, Legend, Loading, Meter, NOTE_C, Pill, Ring, Seg, StackBar, ago, avgTone, cl, downloadCsv, f1, fmtD, fmtDT, initials, useCl, useLoad, type Detail, isMale } from './lib';

type TabId = 'tq' | 'hs' | 'bcs' | 'mon' | 'gc' | 'ls';
const TABS: { v: TabId; t: string }[] = [{ v: 'tq', t: 'Tổng quan' }, { v: 'hs', t: 'Học sinh' }, { v: 'bcs', t: 'Ban cán sự & tổ' }, { v: 'mon', t: 'Môn & giáo viên' }, { v: 'gc', t: 'Sổ ghi chú' }, { v: 'ls', t: 'Lịch sử' }];

export function ClassDrawer({ id, tab0, onClose }: { id: number | null; tab0: string; onClose: () => void }) {
    const { tick, openForm, openMove, bump } = useCl();
    const [tab, setTab] = useState<TabId>('tq');
    useEffect(() => { if (id) setTab((TABS.some((t) => t.v === tab0) ? tab0 : 'tq') as TabId); }, [id, tab0]);
    const L = useLoad<Detail | null>(() => (id ? cl<Detail>(`classes/${id}`) : Promise.resolve(null)), [id, tick]);
    const D = L.data; const c = D?.class; const ed = !!D?.editable;
    const reload = () => { void L.reload(true); bump(); };
    return (
        <Drawer open={id !== null} onClose={onClose} wide title={c ? `Lớp ${c.name}` : 'Chi tiết lớp'} sub={c ? `Khối ${c.grade} · Phòng ${c.room || '—'} · ${c.n}/${c.capacity} học sinh` : undefined}
                foot={c && ed ? <><Btn icon="edit" onClick={() => { onClose(); openForm(c.id); }}>Sửa thông tin lớp</Btn><Btn icon="swap" onClick={() => openMove(undefined, c.id)}>Chuyển học sinh vào lớp này</Btn></> : undefined}>
            {L.err && !D ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !D || !c ? <Loading rows={6} /> : (
                <div style={{ display: 'grid', gap: 14 }}>
                    <Seg value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t, n: t.v === 'hs' ? c.n : t.v === 'gc' ? D.notes.length : undefined }))} />
                    {!ed && <div className="cl-warnbox"><Ico n="warn" s={16} /><span>Đây là dữ liệu năm học cũ, chỉ xem – không chỉnh sửa được.</span></div>}
                    {tab === 'tq' && <Overview D={D} />}
                    {tab === 'hs' && <Students D={D} />}
                    {tab === 'bcs' && <Officers D={D} ed={ed} onSaved={reload} />}
                    {tab === 'mon' && <SubjectsTab D={D} ed={ed} onSaved={reload} />}
                    {tab === 'gc' && <Notes D={D} ed={ed} onSaved={reload} />}
                    {tab === 'ls' && <HistoryList D={D} />}
                </div>
            )}
        </Drawer>
    );
}

/* ---------- Tổng quan ---------- */
function Overview({ D }: { D: Detail }) {
    const { meta, openForm } = useCl(); const c = D.class; const t = D.teacher; const i = D.info; const max = Math.max(1, ...D.att_trend.map((a) => a.absent));
    return (
        <>
            <div className="cl-gvcn">
                <span className="av">{t ? initials(t.name) : '?'}</span>
                <div><small>Giáo viên chủ nhiệm</small><b>{t?.name || 'Chưa phân công'}</b>
                    {t ? <p>{t.code}{t.phone && <> · <Ico n="phone" s={12} /> {t.phone}</>}{t.email && <> · {t.email}</>}</p> : <p>Hãy phân công giáo viên chủ nhiệm ở mục “GVCN”.</p>}</div>
                <Ring value={c.att_rate ?? 0} size={86} stroke={10} sub="chuyên cần" />
            </div>
            {c.flags.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{c.flags.map((f) => <Pill key={f} c={FLAG[f]?.c || 'mute'}>{FLAG[f]?.t || f}</Pill>)}</div>}
            <div className="cl-mini3"><div><small>Sĩ số</small><b>{c.n}<em>/{c.capacity}</em></b></div><div><small>Điểm trung bình</small><b className={avgTone(c.avg) === 'bad' ? 'bad' : avgTone(c.avg) === 'ok' ? 'ok' : ''}>{f1(c.avg)}</b></div><div><small>Khá – giỏi</small><b className="ok">{c.good_rate === null ? '—' : `${c.good_rate}%`}</b></div></div>
            <div className="cl-sec"><h4>Sĩ số & giới tính</h4><Meter value={c.fill} tone={c.fill > 100 ? 'bad' : c.fill >= 90 ? 'warn' : 'info'} /><div className="cl-note-line">{c.n} học sinh ({c.male} nam – {c.female} nữ) · lấp đầy {c.fill}% · còn {Math.max(0, c.capacity - c.n)} chỗ</div></div>
            <div className="cl-sec"><h4>Học lực (theo điểm TB môn)</h4>
                <StackBar parts={[{ v: c.gioi, c: '#16a34a', t: 'Giỏi' }, { v: c.kha, c: '#1e88d9', t: 'Khá' }, { v: c.tb, c: '#f59e0b', t: 'Trung bình' }, { v: c.yeu, c: '#e11d48', t: 'Yếu' }]} />
                <Legend items={[{ c: '#16a34a', t: 'Giỏi', v: c.gioi }, { c: '#1e88d9', t: 'Khá', v: c.kha }, { c: '#f59e0b', t: 'Trung bình', v: c.tb }, { c: '#e11d48', t: 'Yếu', v: c.yeu }]} /></div>
            {D.conduct.tot + D.conduct.kha + D.conduct.tb + D.conduct.yeu > 0 && <div className="cl-sec"><h4>Hạnh kiểm cả năm</h4><Legend items={[{ c: '#16a34a', t: 'Tốt', v: D.conduct.tot }, { c: '#1e88d9', t: 'Khá', v: D.conduct.kha }, { c: '#f59e0b', t: 'Đạt', v: D.conduct.tb }, { c: '#e11d48', t: 'Cần cố gắng', v: D.conduct.yeu }]} /></div>}
            {D.att_trend.length > 0 && <div className="cl-sec"><h4>Số học sinh vắng 4 tuần gần đây</h4><div className="cl-spark">{D.att_trend.map((a) => <i key={a.d} title={`${fmtD(a.d)}: ${a.absent} vắng`} style={{ height: `${Math.max(6, (a.absent / max) * 100)}%` }} />)}</div></div>}
            <div className="cl-sec"><h4>Thông tin lớp <button type="button" className="cl-linkbtn" onClick={() => openForm(c.id)}>Sửa</button></h4>
                <dl className="cl-dl">
                    <div><dt>Buổi học</dt><dd>{meta.shifts[i?.shift || c.shift] || '—'}</dd></div><div><dt>Ban / tổ hợp</dt><dd>{i?.track || '—'}</dd></div>
                    <div><dt>Phòng học</dt><dd>{c.room || '—'}</dd></div><div><dt>Điện thoại lớp</dt><dd>{i?.class_phone || '—'}</dd></div>
                    <div><dt>Email lớp</dt><dd>{i?.class_email || '—'}</dd></div><div><dt>Nhóm lớp</dt><dd>{i?.group_url ? <a href={i.group_url} target="_blank" rel="noreferrer">Mở liên kết ↗</a> : '—'}</dd></div>
                    {i?.motto && <div style={{ gridColumn: '1 / -1' }}><dt>Phương châm</dt><dd>“{i.motto}”</dd></div>}
                </dl>{i?.description && <p className="cl-note-line">{i.description}</p>}</div>
        </>
    );
}

/* ---------- Học sinh ---------- */
function Students({ D }: { D: Detail }) {
    const { openMove, toast, meta } = useCl(); const c = D.class; const roleName = (k: string | null) => (k ? meta.roles[k] || k : '');
    const [q, setQ] = useState(''); const [f, setF] = useState('all'); const [sel, setSel] = useState<number[]>([]);
    const rows = useMemo(() => D.students.filter((s) => (f === 'all' || (f === 'weak' ? s.hl === 'yeu' || (s.att_rate !== null && s.att_rate < 90) : f === 'off' ? s.status !== 'active' : s.hl === f)) && (!q || `${s.name} ${s.code}`.toLowerCase().includes(q.toLowerCase()))), [D, q, f]);
    const all = rows.length > 0 && rows.every((r) => sel.includes(r.id));
    const exp = () => { downloadCsv(`lop-${c.name}-danh-sach.csv`, ['STT', 'Mã HS', 'Họ tên', 'Giới tính', 'Ngày sinh', 'ĐTB', 'Học lực', 'Chuyên cần %', 'Chức vụ', 'Tổ'], D.students.map((s, i) => [i + 1, s.code, s.name, isMale(s.gender) ? 'Nam' : 'Nữ', s.birth_date, s.avg, s.hl ? HL[s.hl].t : '', s.att_rate, s.officer ? roleName(s.officer) : '', s.group_no])); toast('Đã xuất danh sách lớp.'); };
    return (
        <>
            <div className="cl-bar">
                <label className="cl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm học sinh trong lớp…" /></label>
                <select value={f} onChange={(e) => setF(e.target.value)} aria-label="Lọc"><option value="all">Tất cả ({D.students.length})</option><option value="gioi">Học lực giỏi</option><option value="kha">Khá</option><option value="tb">Trung bình</option><option value="yeu">Yếu</option><option value="weak">Cần quan tâm</option><option value="off">Không còn đang học</option></select>
                <Btn icon="csv" onClick={exp}>Xuất CSV</Btn>
            </div>
            {sel.length > 0 && <div className="cl-selbar"><b>Đã chọn {sel.length} học sinh</b><Btn kind="primary" icon="swap" onClick={() => openMove(sel, c.id)}>Chuyển lớp</Btn><Btn onClick={() => setSel([])}>Bỏ chọn</Btn></div>}
            {rows.length === 0 ? <Empty icon="users" title="Không có học sinh phù hợp" /> : (
                <div className="cl-tbl-wrap"><table className="cl-tbl"><thead><tr><th style={{ width: 28 }}><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : rows.map((r) => r.id))} aria-label="Chọn tất cả" /></th><th>Học sinh</th><th className="r">ĐTB</th><th>Học lực</th><th>Chuyên cần</th><th>Chức vụ / tổ</th></tr></thead>
                    <tbody>{rows.map((s) => (
                        <tr key={s.id} className={sel.includes(s.id) ? 'sel' : ''}>
                            <td><input type="checkbox" checked={sel.includes(s.id)} onChange={() => setSel(sel.includes(s.id) ? sel.filter((x) => x !== s.id) : [...sel, s.id])} aria-label={`Chọn ${s.name}`} /></td>
                            <td><b>{s.name}</b><small>{s.code} · {isMale(s.gender) ? 'Nam' : 'Nữ'} · {fmtD(s.birth_date)}{s.status !== 'active' ? ` · ${s.status}` : ''}</small></td>
                            <td className={`r ${s.avg !== null && s.avg < 5 ? 'bad' : ''}`}>{f1(s.avg)}</td>
                            <td>{s.hl ? <Pill c={HL[s.hl].c}>{HL[s.hl].t}</Pill> : <small>—</small>}</td>
                            <td>{s.att_rate === null ? <small>—</small> : <><Meter value={s.att_rate} /><small>{s.absent} buổi vắng</small></>}</td>
                            <td>{s.officer && <Pill c="info">{roleName(s.officer)}</Pill>} {s.group_no && <Pill c="mute">Tổ {s.group_no}</Pill>}{!s.officer && !s.group_no && <small>—</small>}</td>
                        </tr>))}</tbody></table></div>
            )}
        </>
    );
}

/* ---------- Ban cán sự & tổ ---------- */
function Officers({ D, ed, onSaved }: { D: Detail; ed: boolean; onSaved: () => void }) {
    const { meta, toast } = useCl(); const cid = D.class.id;
    const [off, setOff] = useState<Record<string, number>>({}); const [grp, setGrp] = useState<Record<number, number>>({}); const [lead, setLead] = useState<Record<number, number>>({}); const [nG, setNG] = useState(4); const [busy, setBusy] = useState(false);
    useEffect(() => {
        setOff(Object.fromEntries(D.officers.map((o) => [o.role, o.student_id]))); const g: Record<number, number> = {}; const l: Record<number, number> = {};
        D.groups.forEach((x) => { x.members.forEach((m) => { g[m] = x.number; }); if (x.leader_student_id) l[x.number] = x.leader_student_id; }); setGrp(g); setLead(l); if (D.groups.length) setNG(D.groups.length);
    }, [D]);
    const stu = D.students.filter((s) => s.status === 'active');
    const used = new Set(Object.values(off).filter(Boolean));
    const saveOff = async () => { setBusy(true); try { await cl(`classes/${cid}/officers`, { method: 'POST', body: { officers: Object.entries(off).filter(([, v]) => v).map(([role, student_id]) => ({ role, student_id })) } }); toast('Đã lưu ban cán sự.'); onSaved(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
    const auto = () => { // chia đều theo kiểu "rắn": xếp theo điểm giảm dần, luân phiên để các tổ ngang sức; cân bằng giới tính
        const order = [...stu].sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0)); const g: Record<number, number> = {}; const cnt = Array(nG).fill(0); const male = Array(nG).fill(0);
        order.forEach((s) => { let best = 0; for (let k = 1; k < nG; k++) { const sc = (x: number) => cnt[x] * 10 + (isMale(s.gender) ? male[x] : 0); if (sc(k) < sc(best)) best = k; } g[s.id] = best + 1; cnt[best]++; if (isMale(s.gender)) male[best]++; });
        setGrp(g); setLead({}); toast(`Đã chia ${stu.length} học sinh thành ${nG} tổ – bấm “Lưu tổ” để áp dụng.`);
    };
    const saveGrp = async () => {
        setBusy(true);
        try {
            const nums = Array.from(new Set(Object.values(grp).filter(Boolean))).sort((a, b) => a - b); const old = new Map(D.groups.map((g) => [g.number, g]));
            const groups = nums.map((n) => ({ number: n, name: old.get(n)?.name || `Tổ ${n}`, color: old.get(n)?.color || ['#1e88d9', '#0ea5a4', '#f59e0b', '#7c3aed', '#e11d48', '#16a34a', '#0369a1', '#be185d'][(n - 1) % 8], leader_student_id: lead[n] && grp[lead[n]] === n ? lead[n] : null, members: Object.entries(grp).filter(([, v]) => v === n).map(([k]) => Number(k)) }));
            await cl(`classes/${cid}/groups`, { method: 'POST', body: { groups } }); toast(`Đã lưu ${groups.length} tổ.`); onSaved();
        } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
    };
    const nums = Array.from(new Set(Object.values(grp).filter(Boolean))).sort((a, b) => a - b);
    return (
        <>
            <div className="cl-sec"><h4>Ban cán sự lớp <Btn kind="primary" icon="check" onClick={saveOff} disabled={!ed || busy}>Lưu ban cán sự</Btn></h4>
                <div className="cl-form">{Object.entries(meta.roles).map(([k, label]) => (
                    <Field key={k} label={label}><select disabled={!ed} value={off[k] || ''} onChange={(e) => setOff({ ...off, [k]: Number(e.target.value) })}><option value="">— Chưa có —</option>{stu.filter((s) => !used.has(s.id) || off[k] === s.id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>))}</div></div>
            <div className="cl-sec"><h4>Chia tổ học tập <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <select className="cl-inp" style={{ width: 96 }} value={nG} onChange={(e) => setNG(Number(e.target.value))} disabled={!ed}>{[2, 3, 4, 5, 6, 8].map((n) => <option key={n} value={n}>{n} tổ</option>)}</select>
        <Btn icon="refresh" onClick={auto} disabled={!ed}>Chia tự động</Btn><Btn kind="primary" icon="check" onClick={saveGrp} disabled={!ed || busy}>Lưu tổ</Btn></span></h4>
                {nums.length === 0 ? <Empty icon="users" title="Chưa chia tổ" hint="Bấm “Chia tự động” rồi chỉnh tay nếu cần." /> : (
                    <div className="cl-groups">{nums.map((n) => { const m = stu.filter((s) => grp[s.id] === n); return (
                        <div key={n} className="cl-grp"><div className="h"><b>Tổ {n}</b><small>{m.length} học sinh</small></div>
                            <select className="cl-inp" disabled={!ed} value={lead[n] || ''} onChange={(e) => setLead({ ...lead, [n]: Number(e.target.value) })}><option value="">Tổ trưởng: chưa chọn</option>{m.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                            <ul>{m.map((s) => <li key={s.id}><span>{s.name}{lead[n] === s.id && ' ★'}</span></li>)}</ul></div>); })}</div>)}
                <h4 style={{ marginTop: 14 }}>Xếp từng học sinh vào tổ</h4>
                <div className="cl-pick">{stu.map((s) => <label key={s.id} className="cl-chk" style={{ justifyContent: 'space-between' }}><span>{s.name}</span>
                    <select className="cl-inp" style={{ width: 92 }} disabled={!ed} value={grp[s.id] || 0} onChange={(e) => setGrp({ ...grp, [s.id]: Number(e.target.value) })}><option value={0}>Chưa có</option>{Array.from({ length: Math.max(nG, ...nums, 1) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Tổ {n}</option>)}</select></label>)}</div></div>
        </>
    );
}

/* ---------- Môn học & giáo viên bộ môn ---------- */
function SubjectsTab({ D, ed, onSaved }: { D: Detail; ed: boolean; onSaved: () => void }) {
    const { meta, toast } = useCl(); const [m, setM] = useState<Record<number, number>>({}); const [busy, setBusy] = useState(false);
    useEffect(() => { setM(Object.fromEntries(D.subjects.map((s) => [s.subject_id, s.teacher_id || 0]))); }, [D]);
    const slots = new Map(D.subjects.map((s) => [s.subject_id, s.slots]));
    const save = async () => { setBusy(true); try { await cl(`classes/${D.class.id}/subjects`, { method: 'POST', body: { assignments: Object.entries(m).map(([subject_id, teacher_id]) => ({ subject_id: Number(subject_id), teacher_id })) } }); toast('Đã lưu phân công giáo viên bộ môn.'); onSaved(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
    const has = (id: number) => id in m;
    return (
        <div className="cl-sec"><h4>Giáo viên bộ môn của lớp {D.class.name} <Btn kind="primary" icon="check" onClick={save} disabled={!ed || busy}>Lưu phân công</Btn></h4>
            {meta.subjects.length === 0 ? <Empty icon="book" title="Chưa có danh mục môn học" /> : (
                <div className="cl-tbl-wrap"><table className="cl-tbl"><thead><tr><th style={{ width: 28 }} /><th>Môn học</th><th>Giáo viên phụ trách</th><th className="r">Tiết/tuần</th><th className="r">Đã xếp TKB</th></tr></thead>
                    <tbody>{meta.subjects.map((s) => (
                        <tr key={s.id}><td><input type="checkbox" disabled={!ed} checked={has(s.id)} onChange={(e) => { const n = { ...m }; if (e.target.checked) n[s.id] = 0; else delete n[s.id]; setM(n); }} aria-label={`Dạy môn ${s.name}`} /></td>
                            <td><span className="cl-cat" style={{ ['--c' as any]: s.color || '#1e88d9' }}><i /><b>{s.name}</b></span></td>
                            <td>{has(s.id) ? <select className="cl-inp" disabled={!ed} value={m[s.id] || ''} onChange={(e) => setM({ ...m, [s.id]: Number(e.target.value) })}><option value="">— Chọn giáo viên —</option>{meta.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select> : <small>Không học môn này</small>}</td>
                            <td className="r">{s.periods_per_week}</td><td className="r">{slots.get(s.id) ?? '—'}</td></tr>))}</tbody></table></div>)}
            <small>Môn đã được xếp thời khóa biểu thì không gỡ khỏi lớp được.</small></div>
    );
}

/* ---------- Sổ ghi chú ---------- */
function Notes({ D, ed, onSaved }: { D: Detail; ed: boolean; onSaved: () => void }) {
    const { meta, toast } = useCl(); const blank = { id: 0, kind: 'general', title: '', content: '', student_id: 0, pinned: false };
    const [f, setF] = useState<typeof blank | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const save = async () => { if (!f) return; if (!f.title.trim()) { setErr('Hãy nhập tiêu đề.'); return; } setBusy(true); setErr('');
        try { await cl(`classes/${D.class.id}/notes${f.id ? `/${f.id}` : ''}`, { method: f.id ? 'PUT' : 'POST', body: { kind: f.kind, title: f.title, content: f.content, student_id: f.student_id || null, pinned: f.pinned } }); toast('Đã lưu ghi chú.'); setF(null); onSaved(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
    const del = async (id: number) => { if (!confirm('Xóa ghi chú này?')) return; try { await cl(`classes/${D.class.id}/notes/${id}`, { method: 'DELETE' }); toast('Đã xóa ghi chú.'); onSaved(); } catch (e: any) { toast(e.message, 'err'); } };
    return (
        <>
            {ed && !f && <Btn kind="primary" icon="plus" onClick={() => setF({ ...blank })}>Thêm ghi chú</Btn>}
            {f && (
                <div className="cl-sec"><div className="cl-form">
                    {err && <div className="cl-warnbox" style={{ gridColumn: '1 / -1' }}><Ico n="warn" s={16} /><span>{err}</span></div>}
                    <Field label="Tiêu đề" req span={4}><input value={f.title} maxLength={160} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
                    <Field label="Loại" span={2}><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(meta.kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                    <Field label="Học sinh liên quan" span={4}><select value={f.student_id || ''} onChange={(e) => setF({ ...f, student_id: Number(e.target.value) })}><option value="">Cả lớp</option>{D.students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
                    <label className="cl-chk" style={{ gridColumn: 'span 2' }}><input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} />Ghim lên đầu</label>
                    <Field label="Nội dung" span={6}><textarea rows={4} value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} /></Field>
                    <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, justifyContent: 'flex-end' }}><Btn onClick={() => setF(null)}>Hủy</Btn><Btn kind="primary" icon="check" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</Btn></div></div></div>)}
            {D.notes.length === 0 ? <Empty icon="file" title="Chưa có ghi chú" hint="Ghi lại họp lớp, khen thưởng, nhắc nhở, trao đổi phụ huynh…" /> : D.notes.map((n) => (
                <div key={n.id} className="cl-asg">
                    <div className="h"><b>{n.pinned && <Ico n="pin" s={13} />} {n.title}</b><span style={{ display: 'flex', gap: 6 }}><Pill c={NOTE_C[n.kind] || 'mute'}>{meta.kinds[n.kind] || n.kind}</Pill>{n.student_name && <Pill c="mute">{n.student_name}</Pill>}</span></div>
                    {n.content && <p style={{ whiteSpace: 'pre-wrap' }}>{n.content}</p>}
                    <small>{n.created_by || '—'} · {ago(n.created_at)}</small>
                    {ed && <div className="ac"><Btn kind="soft" icon="edit" onClick={() => setF({ id: n.id, kind: n.kind, title: n.title, content: n.content || '', student_id: n.student_id || 0, pinned: n.pinned })}>Sửa</Btn><Btn kind="danger" icon="trash" onClick={() => del(n.id)}>Xóa</Btn></div>}
                </div>))}
        </>
    );
}

/* ---------- Lịch sử ---------- */
function HistoryList({ D }: { D: Detail }) {
    return D.history.length === 0 ? <Empty icon="list" title="Chưa có thay đổi nào" /> : (
        <ul className="cl-tl">{D.history.map((h) => <li key={h.id}><i /><div><b>{KIND_L[h.kind]?.t || h.kind}</b><p>{h.summary}{h.reason ? ` — Lý do: ${h.reason}` : ''}</p><small>{h.actor || 'Hệ thống'} · {fmtDT(h.created_at)}</small></div></li>)}</ul>
    );
}