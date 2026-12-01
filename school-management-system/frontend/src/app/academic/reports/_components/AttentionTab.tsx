'use client';
import { useEffect, useState } from 'react';
import { conPill, downloadCsv, fmt, fmtDT, rankPill, rdel, rget, rpost, SEM, Toast, useGet } from '../_lib/rp';

const REASONS: [string, string][] = [['', 'Tất cả'], ['rank', 'Học lực yếu–kém'], ['conduct', 'Hạnh kiểm chưa đạt'], ['drop', 'Điểm giảm'], ['absent', 'Vắng nhiều']];

export default function AttentionTab({ semester, grade, classId, classes, toast }: { semester: string; grade: string; classId: string; classes: { id: number; name: string; grade: number }[]; toast: Toast }) {
    const [reason, setReason] = useState(''); const [q, setQ] = useState(''); const [dq, setDq] = useState(''); const [page, setPage] = useState(1); const [tick, setTick] = useState(0);
    const [cls, setCls] = useState(classId);
    const [form, setForm] = useState<any>(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
    useEffect(() => { const t = setTimeout(() => setDq(q), 250); return () => clearTimeout(t); }, [q]);
    useEffect(() => setPage(1), [reason, dq, semester, grade, cls]);
    useEffect(() => setCls(classId), [classId]);
    const { data: d, err, loading } = useGet<any>('attention', { semester, grade, class_id: cls, reason, q: dq, page, per: 12 }, tick);

    const add = async (e: React.FormEvent) => {
        e.preventDefault(); if (note.trim().length < 3) { toast('Nhập ghi chú (ít nhất 3 ký tự).', 'err'); return; }
        setBusy(true);
        try { await rpost('follow', { student_id: form.id, note: note.trim() }); toast('Đã thêm ghi chú theo dõi.', 'ok', form.name); setForm(null); setNote(''); setTick((t) => t + 1); } catch (er) { toast((er as Error).message, 'err', 'Không thêm được'); }
        setBusy(false);
    };
    const done = async (id: number) => { try { await rpost(`follow/${id}/done`); toast('Đã hoàn tất theo dõi.', 'ok'); setTick((t) => t + 1); } catch (e) { toast((e as Error).message, 'err'); } };
    const del = async (id: number) => { if (!confirm('Xóa ghi chú này?')) return; try { await rdel(`follow/${id}`); toast('Đã xóa ghi chú.', 'ok'); setTick((t) => t + 1); } catch (e) { toast((e as Error).message, 'err'); } };
    const exportAll = async () => {
        try {
            const all: any[] = []; let p = 1, pages = 1;
            do { const r = await rget<any>('attention', { semester, grade, class_id: cls, reason, q: dq, page: p, per: 100 }); all.push(...r.items); pages = r.meta.pages; p++; } while (p <= pages && p < 20);
            downloadCsv('hoc-sinh-can-quan-tam.csv', ['Mã', 'Họ tên', 'Lớp', 'Điểm TB', 'Học lực', 'Hạnh kiểm', 'Vắng KP', 'Lý do', 'Theo dõi'], all.map((s) => [s.code, s.name, s.cname, s.avg, s.rank, s.conduct, s.abs_u, s.reasons.map((r: any) => r.text).join('; '), s.followups.map((f: any) => `${f.status === 'done' ? '[xong] ' : ''}${f.note}`).join(' | ')]));
        } catch (e) { toast((e as Error).message, 'err', 'Không xuất được'); }
    };
    const counts = d?.counts ?? {};
    const classOpts = classes.filter((c) => !grade || String(c.grade) === grade);

    return (
        <>
            <div className="rp-bar-h">
                <div className="rp-chips">{REASONS.map(([k, l]) => <button key={k || 'all'} className={`rp-chip ${reason === k ? 'on' : ''}`} onClick={() => setReason(k)}>{l}{k && <i>{counts[k] ?? 0}</i>}</button>)}</div><span className="rp-grow" />
                <select className="rp-sel" value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Mọi lớp</option>{classOpts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <input className="rp-in" placeholder="Tìm tên hoặc mã…" value={q} onChange={(e) => setQ(e.target.value)} /><button className="rp-btn" onClick={exportAll}>Xuất CSV</button></div>
            <div className="rp-note">Tiêu chí: học lực Yếu/Kém · hạnh kiểm Chưa đạt · điểm giảm từ {SEM['1']} sang {SEM['2']} từ 0,5 trở lên · vắng không phép từ 8 buổi. Thêm ghi chú để theo dõi và đánh dấu hoàn tất khi đã xử lý.</div>
            {err && <div className="rp-note b">{err}</div>}
            <div className="rp-tbl"><table><thead><tr><th>Học sinh</th><th>Lớp</th><th className="n">Điểm TB</th><th>Học lực</th><th>Hạnh kiểm</th><th>Lý do cần quan tâm</th><th>Theo dõi</th></tr></thead>
                <tbody>{(d?.items ?? []).map((s: any) => (
                    <tr key={s.id}><td><b>{s.name}</b><small style={{ display: 'block', color: '#5b6f85' }}>{s.code}</small></td><td>{s.cname}</td><td className="n"><b>{fmt(s.avg)}</b></td>
                        <td><span className={`rp-pill ${rankPill(s.rank)}`}>{s.rank ?? '—'}</span></td><td><span className={`rp-pill ${conPill(s.conduct)}`}>{s.conduct ?? '—'}</span></td>
                        <td style={{ minWidth: 220 }}>{s.reasons.map((r: any) => <span key={r.code} className={`rp-pill ${r.level >= 3 ? 'r' : r.level === 2 ? 'a' : 'x'}`} style={{ margin: '2px 4px 2px 0' }}>{r.text}</span>)}</td>
                        <td style={{ minWidth: 260 }}>
                            {s.followups.map((f: any) => <div key={f.id} className={`rp-fu ${f.status === 'done' ? 'done' : ''}`}>{f.status === 'done' ? '✓ ' : ''}{f.note}<small style={{ display: 'block', color: '#5b6f85' }}>{f.created_by ?? ''} · {fmtDT(f.created_at)}{f.status === 'done' ? ` · xong ${fmtDT(f.closed_at)}` : ''}</small>
                                <span style={{ display: 'flex', gap: 6, marginTop: 4 }}>{f.status === 'open' && <button className="rp-btn sm ok" onClick={() => done(f.id)}>Hoàn tất</button>}<button className="rp-btn sm bad" onClick={() => del(f.id)}>Xóa</button></span></div>)}
                            <button className="rp-btn sm" style={{ marginTop: 6 }} onClick={() => { setForm(s); setNote(s.rank === 'Yếu' || s.rank === 'Kém' ? 'Học lực yếu, cần kèm cặp thêm.' : ''); }}>＋ Ghi chú</button></td></tr>))}</tbody></table>
                {!loading && !(d?.items ?? []).length && <div className="rp-empty">Không có học sinh nào thuộc diện cần quan tâm với bộ lọc này. 🎉</div>}{loading && !d && <div className="rp-empty">Đang tải…</div>}</div>
            {d && d.meta.pages > 1 && <div className="rp-bar-h" style={{ justifyContent: 'center', marginTop: 14 }}><button className="rp-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button><span>Trang {d.meta.page}/{d.meta.pages} · {d.meta.total} học sinh</span><button className="rp-btn" disabled={page >= d.meta.pages} onClick={() => setPage(page + 1)}>Sau ›</button></div>}
            {form && (
                <div className="rp-ov mid" onMouseDown={(e) => e.target === e.currentTarget && setForm(null)}>
                    <form className="rp-pn rp-f" onSubmit={add}><div><h2>Ghi chú theo dõi</h2><p className="rp-sub">{form.name} · {form.code} · lớp {form.cname}</p></div>
                        <label>Nội dung (phương án hỗ trợ, người phụ trách…)<textarea className="rp-in" style={{ minHeight: 90 }} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} autoFocus /></label>
                        <div style={{ display: 'flex', gap: 8 }}><button className="rp-btn pri" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu ghi chú'}</button><button type="button" className="rp-btn" onClick={() => setForm(null)}>Hủy</button></div></form>
                </div>)}
        </>
    );
}