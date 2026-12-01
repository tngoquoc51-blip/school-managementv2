'use client';
import { useState } from 'react';
import { conPill, downloadCsv, fmt, rankPill, rpost, SEM, scoreTone, Toast, useGet } from '../_lib/rp';

export default function ClassDrawer({ id, semester, onClose, toast }: { id: number; semester: string; onClose: () => void; toast: Toast }) {
    const { data: d, err, loading } = useGet<any>(`classes/${id}`, { semester });
    const [q, setQ] = useState('');
    const follow = async (s: any) => {
        const note = window.prompt(`Ghi chú theo dõi cho ${s.name} (${s.code}):`, s.rank === 'Yếu' || s.rank === 'Kém' ? 'Học lực yếu, cần kèm cặp thêm.' : '');
        if (!note || note.trim().length < 3) return;
        try { await rpost('follow', { student_id: s.id, note: note.trim() }); toast('Đã thêm vào danh sách theo dõi.', 'ok', s.name); } catch (e) { toast((e as Error).message, 'err', 'Không thêm được'); }
    };
    const list = (d?.students ?? []).filter((s: any) => !q || `${s.name} ${s.code}`.toLowerCase().includes(q.toLowerCase()));
    const maxS = 10;
    return (
        <div className="rp-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <aside className="rp-pn">
                {loading && !d ? <div className="rp-empty">Đang tải lớp…</div> : err ? <div className="rp-note b">{err}</div> : d && (
                    <>
                        <h2>Lớp {d.class.name}</h2><p className="rp-sub">Khối {d.class.grade} · GVCN: {d.class.teacher ?? 'chưa có'} · {SEM[semester] ?? 'Cả năm'}</p>
                        <div className="rp-grid" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10 }}>
                            {[['Sĩ số', d.summary.students], ['Điểm TB', fmt(d.summary.avg)], ['Khá–Giỏi', `${d.summary.pct_good}%`], ['Yếu–Kém', `${d.summary.pct_weak}%`]].map(([l, v]) => <div key={String(l)} className="rp-card" style={{ padding: 12 }}><small style={{ color: '#5b6f85' }}>{l}</small><b style={{ display: 'block', fontSize: 22 }}>{v}</b></div>)}
                        </div>
                        <h3 className="rp-h3">Điểm trung bình theo môn</h3>
                        {d.subjects.map((s: any) => <div className="rp-row" key={s.id}><span>{s.name}</span><div className="rp-bar"><i style={{ width: `${(s.avg / maxS) * 100}%`, background: s.avg >= 8 ? '#10b981' : s.avg >= 6.5 ? '#0ea5e9' : s.avg >= 5 ? '#f59e0b' : '#ef4444' }} /></div><b>{fmt(s.avg)}</b></div>)}
                        <div className="rp-bar-h" style={{ marginTop: 18 }}><h3 className="rp-h3" style={{ margin: 0 }}>Xếp hạng học sinh trong lớp</h3><span className="rp-grow" /><input className="rp-in" placeholder="Tìm học sinh…" value={q} onChange={(e) => setQ(e.target.value)} />
                            <button className="rp-btn sm" onClick={() => downloadCsv(`lop-${d.class.name}.csv`, ['Hạng', 'Mã', 'Họ tên', 'Giới tính', 'Điểm TB', 'Học lực', 'Hạnh kiểm', 'Vắng không phép'], d.students.map((s: any) => [s.pos, s.code, s.name, s.gender, s.avg, s.rank, s.conduct, s.abs_u]))}>Xuất CSV</button></div>
                        <div className="rp-tbl"><table><thead><tr><th>Hạng</th><th>Học sinh</th><th className="n">Điểm TB</th><th>Học lực</th><th>Hạnh kiểm</th><th className="n">Vắng KP</th><th /></tr></thead>
                            <tbody>{list.map((s: any) => <tr key={s.id}><td><b>{s.pos}</b></td><td>{s.name}<small style={{ display: 'block', color: '#5b6f85' }}>{s.code}</small></td><td className="n"><b>{fmt(s.avg)}</b></td>
                                <td><span className={`rp-pill ${rankPill(s.rank)}`}>{s.rank ?? '—'}</span></td><td><span className={`rp-pill ${conPill(s.conduct)}`}>{s.conduct ?? '—'}</span></td><td className="n">{s.abs_u}</td>
                                <td className="n"><button className="rp-btn sm" onClick={() => follow(s)}>Theo dõi</button></td></tr>)}</tbody></table></div>
                    </>)}
                <div style={{ marginTop: 16 }}><button className="rp-btn" onClick={onClose}>Đóng</button></div>
            </aside>
        </div>
    );
}