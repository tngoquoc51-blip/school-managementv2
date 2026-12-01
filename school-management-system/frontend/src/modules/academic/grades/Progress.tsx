'use client';

import { useMemo, useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Skeleton } from '../../admin/settings/ui';
import { HBars } from '../../admin/reports/charts';
import { ago, errMsg, gcApi, nf, PageProps, useData } from './api';
import { Dialog, Pct, Stat } from './shared';

export default function Progress({ ctx, meta, go, toast, tick }: PageProps) {
    const c = { ...ctx, semester: Math.max(1, ctx.semester) };
    const { data: d, loading, err } = useData(() => gcApi.progress(c), [ctx.year_id, ctx.semester]);
    const rem = useData(() => gcApi.reminders(c), [ctx.year_id, ctx.semester, tick]);
    const [view, setView] = useState<'slots' | 'teacher' | 'class'>('slots');
    const [f, setF] = useState({ q: '', st: 'late', grade: '' });
    const [sel, setSel] = useState<Record<string, any>>({});
    const [dlg, setDlg] = useState(false);
    const [msg, setMsg] = useState(''); const [due, setDue] = useState(''); const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(0);

    const items = useMemo(() => (d?.items || []).filter((i: any) => {
        if (f.q && !(`${i.teacher} ${i.class} ${i.subject}`).toLowerCase().includes(f.q.toLowerCase())) return false;
        if (f.grade && String(i.grade) !== f.grade) return false;
        if (f.st === 'late') return i.pct < 100; if (f.st === 'none') return i.full === 0; if (f.st === 'done') return i.pct >= 100; return true;
    }).sort((a: any, b: any) => a.pct - b.pct), [d, f]);
    if (loading) return <Skeleton rows={3} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /><div>{err}</div></div>;
    const t = d.total;
    const key = (i: any) => `${i.teacher_id}-${i.class_id}-${i.subject_id}`;
    const chosen = Object.values(sel);
    const toggle = (i: any) => setSel((p) => { const n = { ...p }; n[key(i)] ? delete n[key(i)] : (n[key(i)] = i); return n; });
    const openDlg = (list: any[]) => {
        const m: Record<string, any> = {}; list.forEach((i) => (m[key(i)] = i)); setSel(m);
        setMsg(`Đề nghị Thầy/Cô hoàn thành nhập điểm HK${c.semester} còn thiếu trên hệ thống trước hạn quy định. Xin cảm ơn.`); setDlg(true);
    };
    const send = async () => {
        setBusy(true);
        try { const r = await gcApi.remind(c, { items: chosen.map((i: any) => ({ teacher_id: i.teacher_id, class_id: i.class_id, subject_id: i.subject_id })), message: msg, due_date: due || null }); toast('ok', 'Đã gửi nhắc', r.message); setSent(sent + 1); setDlg(false); setSel({}); }
        catch (e) { toast('err', 'Không gửi được', errMsg(e)); } finally { setBusy(false); }
    };
    const late = (d.items as any[]).filter((i) => i.pct < 100);

    return (
        <>
            <div className="gc-stats">
                <Stat icon="check" tone="ok" label="Hoàn thành HK" value={`${t.pct}%`} sub={`${nf(t.full)}/${nf(t.students)} ô điểm`} />
                <Stat icon="clipboard" label="Lớp–môn hoàn tất" value={`${t.slots_done}/${t.slots}`} sub="đủ điểm cả lớp" />
                <Stat icon="alert" tone="warn" label="Còn thiếu" value={t.slots - t.slots_done} sub="lớp–môn chưa đủ" />
                <Stat icon="alert" tone="bad" label="Chưa nhập gì" value={t.slots_none} sub="lớp–môn trống" />
            </div>
            <Card icon="send" title={`Tiến độ nhập điểm — Học kỳ ${c.semester}`} desc="Theo từng phân công giảng dạy (lớp × môn × giáo viên). Chọn các dòng rồi gửi nhắc." flush
                  actions={<Btn kind="pri" icon="send" disabled={!late.length} onClick={() => openDlg(late)}>Nhắc tất cả ({late.length})</Btn>}>
                <div className="gc-bar">
                    <div className="gc-seg">{([['slots', 'Theo phân công'], ['teacher', 'Theo giáo viên'], ['class', 'Theo lớp']] as const).map(([k, l]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}</div>
                    {view === 'slots' && <>
                        <input className="st-in grow" placeholder="Tìm giáo viên / lớp / môn" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
                        <select className="st-in" value={f.st} onChange={(e) => setF({ ...f, st: e.target.value })}><option value="late">Chưa đủ điểm</option><option value="none">Chưa nhập gì</option><option value="done">Đã hoàn tất</option><option value="all">Tất cả</option></select>
                        <select className="st-in" value={f.grade} onChange={(e) => setF({ ...f, grade: e.target.value })}><option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select></>}
                </div>
                {view === 'slots' && (
                    <div className="st-tw gc-scroll"><table className="st-table gc-tbl"><thead><tr><th className="c"><input type="checkbox" checked={items.length > 0 && items.every((i: any) => sel[key(i)])} onChange={(e) => setSel(e.target.checked ? Object.fromEntries(items.map((i: any) => [key(i), i])) : {})} /></th><th>Giáo viên</th><th>Lớp</th><th>Môn</th><th>Tiến độ</th><th className="c">Thiếu</th><th>Cập nhật cuối</th><th>Đã nhắc</th><th /></tr></thead>
                        <tbody>{items.slice(0, 200).map((i: any) => (
                            <tr key={key(i)}><td className="c"><input type="checkbox" checked={!!sel[key(i)]} onChange={() => toggle(i)} /></td><td><b>{i.teacher || '—'}</b></td><td>{i.class}</td><td>{i.subject}</td><td><Pct v={i.pct} /></td><td className="c">{i.missing}</td>
                                <td>{i.last_at ? ago(i.last_at) : <Badge kind="bad">Chưa nhập</Badge>}</td><td>{i.remind_count ? <small>{i.remind_count} lần · {ago(i.last_remind)}</small> : '—'}</td>
                                <td><Btn onClick={() => go('entry', { class_id: i.class_id, subject_id: i.subject_id })}>Mở</Btn></td></tr>))}
                        {!items.length && <tr><td colSpan={9}><Empty icon="check" text="Không có mục nào theo bộ lọc" /></td></tr>}</tbody></table></div>)}
                {view === 'teacher' && <div className="gc-bar" style={{ display: 'block' }}><HBars data={[...d.by_teacher].sort((a: any, b: any) => a.pct - b.pct).map((x: any) => ({ label: x.teacher || '—', value: x.pct, color: x.pct >= 100 ? '#0e9f8e' : x.pct >= 60 ? '#c98a00' : '#d6403a', slots: x.slots }))} fmt={(v) => `${v}%`} max={100} limit={40} sub={(x: any) => `${x.slots} phân công`} /></div>}
                {view === 'class' && <div className="gc-bar" style={{ display: 'block' }}><HBars data={[...d.by_class].sort((a: any, b: any) => a.pct - b.pct).map((x: any) => ({ label: `Lớp ${x.class}`, value: x.pct, color: x.pct >= 100 ? '#0e9f8e' : x.pct >= 60 ? '#c98a00' : '#d6403a', class_id: x.class_id }))} fmt={(v) => `${v}%`} max={100} onClick={(x: any) => go('book', { class_id: x.class_id })} /></div>}
                {view === 'slots' && chosen.length > 0 && <div className="gc-savebar" style={{ margin: 12 }}><span className="grow">Đã chọn <b>{chosen.length}</b> phân công</span><Btn onClick={() => setSel({})}>Bỏ chọn</Btn><Btn kind="pri" icon="send" onClick={() => openDlg(chosen)}>Gửi nhắc nhập điểm</Btn></div>}
            </Card>

            <div style={{ marginTop: 16 }}>
                <Card icon="bell" title="Lịch sử đã nhắc" desc="Tin nhắc gần nhất gửi tới giáo viên" flush>
                    {rem.data?.length ? <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Giáo viên</th><th>Lớp / Môn</th><th>Nội dung</th><th>Hạn</th><th>Người gửi</th><th>Lúc</th></tr></thead>
                        <tbody>{rem.data.map((r: any) => <tr key={r.id}><td><b>{r.teacher}</b></td><td>{r.class || '—'} · {r.subject || '—'}</td><td style={{ maxWidth: 320 }}>{r.message}</td><td>{r.due_date || '—'}</td><td>{r.sender_name}</td><td>{ago(r.created_at)}</td></tr>)}</tbody></table></div> : <Empty icon="bell" text="Chưa gửi nhắc nào" />}
                </Card>
            </div>

            {dlg && <Dialog title="Gửi nhắc nhập điểm" sub={`${chosen.length} phân công · ${new Set(chosen.map((i: any) => i.teacher_id)).size} giáo viên`} onClose={() => setDlg(false)}
                            footer={<><Btn onClick={() => setDlg(false)}>Hủy</Btn><Btn kind="pri" icon="send" busy={busy} disabled={msg.trim().length < 5} onClick={send}>Gửi nhắc</Btn></>}>
                <Field label="Nội dung nhắc"><textarea className="st-in" rows={4} style={{ height: 'auto' }} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
                <Field label="Hạn hoàn thành (tuỳ chọn)"><input type="date" className="st-in" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
            </Dialog>}
        </>
    );
}