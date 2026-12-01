'use client';

import { useEffect, useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Skeleton } from '../../admin/settings/ui';
import { Line } from '../../admin/reports/charts';
import { ACTION, errMsg, fmtDT, gcApi, PageProps, sc, useData } from './api';
import { Dialog, LevelBadge, Person, Score, Stat } from './shared';

function RequestDialog({ ctx, st, year, onClose, toast }: any) {
    const subs: any[] = year?.sem?.[ctx.semester || 1]?.subjects || [];
    const [sub, setSub] = useState<number>(subs[0]?.subject_id || 0);
    const [field, setField] = useState('gk');
    const [val, setVal] = useState('');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const s = subs.find((x) => x.subject_id === sub);
    const old = s ? (field === 'gk' ? s.gk : field === 'ck' ? s.ck : field === 'assessment' ? s.assessment : s.tx[+field.slice(2) - 1]) : null;
    const send = async () => {
        setBusy(true);
        try { const r = await gcApi.createRequest({ ...ctx, semester: ctx.semester || 1 }, { class_id: year.class_id, student_id: st.id, subject_id: sub, field, new_value: val, reason }); toast('ok', 'Đã gửi yêu cầu', r.message); onClose(); }
        catch (e) { toast('err', 'Không gửi được', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Dialog title="Yêu cầu sửa điểm" sub={`${st.name} — HK${ctx.semester || 1}. Yêu cầu sẽ chờ Ban giám hiệu duyệt, điểm chỉ đổi sau khi được duyệt.`} onClose={onClose}
                footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="pri" busy={busy} disabled={!sub || reason.trim().length < 5} onClick={send}>Gửi yêu cầu</Btn></>}>
            <div className="gc-row2">
                <Field label="Môn học"><select className="st-in" value={sub} onChange={(e) => setSub(+e.target.value)}>{subs.map((x) => <option key={x.subject_id} value={x.subject_id}>{x.name}</option>)}</select></Field>
                <Field label="Cột điểm"><select className="st-in" value={field} onChange={(e) => setField(e.target.value)}>{['tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck'].map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}{s?.kind === 'pass' && <option value="assessment">Nhận xét</option>}</select></Field>
            </div>
            <div className="gc-row2">
                <Field label="Giá trị hiện tại"><input className="st-in" disabled value={old == null ? '(chưa có)' : String(old)} /></Field>
                <Field label="Giá trị đề nghị">{field === 'assessment' ? <select className="st-in" value={val} onChange={(e) => setVal(e.target.value)}><option value="">—</option><option>Đạt</option><option>Chưa đạt</option></select> : <input className="st-in" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value.replace(',', '.'))} placeholder="0 – 10" />}</Field>
            </div>
            <Field label="Lý do (bắt buộc)"><textarea className="st-in" rows={3} style={{ height: 'auto' }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Nhập nhầm điểm, có bài kiểm tra gốc kèm theo" /></Field>
        </Dialog>
    );
}

function Profile({ id, ctx, go, toast }: { id: number; ctx: any; go: PageProps['go']; toast: PageProps['toast'] }) {
    const { data: d, loading, err } = useData(() => gcApi.student(ctx, id), [id, ctx.year_id, ctx.semester]);
    const [sem, setSem] = useState<number>(ctx.semester || 1);
    const [req, setReq] = useState(false);
    if (loading) return <Skeleton rows={3} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /><div>{err}</div></div>;
    const yr = d.years.find((y: any) => y.year_id === ctx.year_id) || d.years[d.years.length - 1];
    const trend: any[] = [];
    d.years.forEach((y: any) => [1, 2].forEach((s) => { const a = y.sem[s]?.avg; if (a != null) trend.push({ label: `${y.label.slice(2, 4)}-${y.label.slice(-2)} HK${s}`.replace(/\s/g, ''), value: a }); }));
    const semData = yr?.sem?.[sem];
    const weak = (semData?.subjects || []).filter((s: any) => s.tbm != null && s.tbm < 5);
    const best = [...(semData?.subjects || [])].filter((s: any) => s.tbm != null).sort((a: any, b: any) => b.tbm - a.tbm).slice(0, 3);
    return (
        <>
            <div className="gc-ph">
                <Person name={d.student.name} sub={`${d.student.code} · ${d.student.gender} · sinh ${d.student.birth_date?.slice(0, 10) ?? ''}`} />
                <span style={{ flex: 1 }} />
                {yr && <Badge kind="info">Lớp {yr.class}</Badge>}
                <Btn icon="edit" onClick={() => setReq(true)} disabled={!yr}>Yêu cầu sửa điểm</Btn>
                {yr && <Btn icon="clipboard" onClick={() => go('book', { class_id: yr.class_id })}>Bảng điểm lớp</Btn>}
            </div>
            <div className="gc-stats">
                <Stat icon="award" label="ĐTB HK1" value={yr?.sem[1]?.avg != null ? sc(yr.sem[1].avg) : '—'} sub={yr?.sem[1]?.level || 'Chưa xếp loại'} />
                <Stat icon="award" tone="ok" label="ĐTB HK2" value={yr?.sem[2]?.avg != null ? sc(yr.sem[2].avg) : '—'} sub={yr?.sem[2]?.level || 'Chưa xếp loại'} />
                <Stat icon="star" tone="vio" label="ĐTB cả năm" value={yr?.year_avg != null ? sc(yr.year_avg) : '—'} sub={yr?.year_level || 'Chưa đủ điểm'} />
                <Stat icon="school" tone="warn" label="Hạng trong lớp" value={d.rank?.rank ? `${d.rank.rank}/${d.rank.of}` : '—'} sub={`HK${ctx.semester || '—'}`} />
                <Stat icon="shield" label="Hạnh kiểm" value={<span style={{ fontSize: 18 }}>{yr?.conduct?.year || yr?.conduct?.hk1 || '—'}</span>} sub={yr?.conduct ? `HK1: ${yr.conduct.hk1} · HK2: ${yr.conduct.hk2}` : 'Chưa có'} />
            </div>
            <div className="gc-grid2">
                <Card icon="file" title="Điểm chi tiết" desc="TX1–TX4 · Giữa kỳ · Cuối kỳ · TBM" flush actions={<div className="gc-seg">{[1, 2].map((s) => <button key={s} className={sem === s ? 'on' : ''} onClick={() => setSem(s)}>HK{s}</button>)}</div>}>
                    <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Môn</th><th className="c">TX1</th><th className="c">TX2</th><th className="c">TX3</th><th className="c">TX4</th><th className="c">GK</th><th className="c">CK</th><th className="c">TBM</th></tr></thead>
                        <tbody>{(semData?.subjects || []).map((s: any) => (
                            <tr key={s.subject_id}><td><b>{s.name}</b></td>{s.kind === 'pass' ? <td colSpan={7} className="c"><Score assess={s.assessment} /></td> : <>{s.tx.map((x: any, i: number) => <td key={i} className="c"><Score v={x} /></td>)}<td className="c"><Score v={s.gk} /></td><td className="c"><Score v={s.ck} /></td><td className="c"><b><Score v={s.tbm} /></b></td></>}</tr>))}
                        {!(semData?.subjects || []).length && <tr><td colSpan={8}><Empty icon="file" text="Chưa có điểm học kỳ này" /></td></tr>}</tbody></table></div>
                </Card>
                <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
                    <Card icon="award" title="Xu hướng điểm trung bình" desc="Qua các học kỳ">{trend.length > 1 ? <Line data={trend} min={0} max={10} fmt={(v) => v.toFixed(1)} height={170} /> : <Empty icon="award" text="Cần ít nhất 2 học kỳ để vẽ xu hướng" />}</Card>
                    <Card icon="user" title="Nhận xét nhanh">
                        <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
                            {best.length > 0 && <div>💪 Mạnh: {best.map((s: any) => `${s.name} (${sc(s.tbm)})`).join(', ')}</div>}
                            {weak.length > 0 ? <div style={{ color: '#b4322d' }}>⚠ Dưới 5.0: {weak.map((s: any) => `${s.name} (${sc(s.tbm)})`).join(', ')}</div> : <div style={{ color: '#0a7a6d' }}>✓ Không môn nào dưới 5.0</div>}
                            {d.history.length > 0 && <div>✎ Có {d.history.length}+ lần chỉnh sửa điểm gần đây</div>}
                        </div>
                    </Card>
                </div>
            </div>
            {d.compare.length > 0 && (
                <Card icon="school" title="So sánh với trung bình lớp" desc="Thanh xanh: học sinh · vạch vàng: ĐTB lớp">
                    <div className="gc-cmp">{d.compare.map((c: any) => (<div key={c.name} className="row"><span>{c.name}</span><div className="tr"><i style={{ width: `${c.student * 10}%` }} />{c.class != null && <u style={{ left: `${c.class * 10}%` }} />}</div><b>{sc(c.student)} <small style={{ color: 'var(--st-muted)' }}>/ {c.class != null ? sc(c.class) : '—'}</small></b></div>))}</div>
                </Card>)}
            <div className="gc-grid2" style={{ marginTop: 16 }}>
                <Card icon="calendar" title="Các năm học" flush><div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Năm học</th><th>Lớp</th><th className="c">HK1</th><th className="c">HK2</th><th className="c">Cả năm</th><th>Học lực</th><th>Hạnh kiểm</th></tr></thead>
                    <tbody>{d.years.map((y: any) => <tr key={y.year_id}><td><b>{y.label}</b></td><td>{y.class}</td><td className="c">{y.sem[1].avg != null ? sc(y.sem[1].avg) : '—'}</td><td className="c">{y.sem[2].avg != null ? sc(y.sem[2].avg) : '—'}</td><td className="c"><b>{y.year_avg != null ? sc(y.year_avg) : '—'}</b></td><td><LevelBadge level={y.year_level} /></td><td>{y.conduct?.year || '—'}</td></tr>)}</tbody></table></div></Card>
                <Card icon="file" title="Lịch sử chỉnh sửa điểm">{d.history.length ? <div style={{ display: 'grid', gap: 10 }}>{d.history.map((h: any, i: number) => { const [l, k] = ACTION[h.action] || [h.action, '']; return <div key={i} style={{ fontSize: 13 }}><Badge kind={k as any}>{l}</Badge> {h.subject} · {String(h.field || '').toUpperCase()}: {h.old_value ?? '–'} → <b>{h.new_value ?? '–'}</b><small style={{ display: 'block', color: 'var(--st-muted)' }}>{h.actor_name} · {fmtDT(h.created_at)}{h.reason ? ` · ${h.reason}` : ''}</small></div>; })}</div> : <Empty icon="file" text="Chưa có chỉnh sửa nào" />}</Card>
            </div>
            {req && yr && <RequestDialog ctx={ctx} st={d.student} year={{ ...yr, sem: { ...yr.sem } }} onClose={() => setReq(false)} toast={toast} />}
        </>
    );
}

export default function Students({ ctx, go, focus, toast }: PageProps) {
    const [q, setQ] = useState<string>(focus?.q || '');
    const [sel, setSel] = useState<number | null>(focus?.student_id || null);
    const [list, setList] = useState<any[]>([]);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        const t = setTimeout(() => { setBusy(true); gcApi.students(ctx, q, ctx.class_id).then(setList).catch(() => setList([])).finally(() => setBusy(false)); }, 250);
        return () => clearTimeout(t);
    }, [q, ctx.class_id, ctx.year_id]); // eslint-disable-line
    return (
        <>
            <Card icon="user" title="Tìm học sinh" desc={ctx.class_id ? 'Đang lọc theo lớp đã chọn ở thanh trên (bỏ chọn lớp để tìm toàn trường)' : 'Tìm theo họ tên hoặc mã học sinh trên toàn trường'}>
                <input className="st-in" style={{ width: '100%', height: 40 }} placeholder="Nhập tên hoặc mã học sinh (vd: HS250126)…" value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="gc-tiles" style={{ marginTop: 12 }}>
                    {list.map((s) => <button key={s.id} className="gc-tile" style={sel === s.id ? { borderColor: 'var(--st-primary)', background: 'rgba(11,99,206,.07)' } : undefined} onClick={() => setSel(s.id)}><b>{s.name}</b><small>{s.code} · Lớp {s.class || '—'}</small></button>)}
                    {!list.length && !busy && <small style={{ color: 'var(--st-muted)' }}>Không tìm thấy học sinh</small>}
                </div>
            </Card>
            <div style={{ marginTop: 16 }}>{sel ? <Profile key={sel} id={sel} ctx={ctx} go={go} toast={toast} /> : <Card><Empty icon="user" text="Chọn một học sinh để xem hồ sơ học lực." /></Card>}</div>
        </>
    );
}