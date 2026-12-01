'use client';
import { downloadCsv, fmt, SEM, scoreTone, useGet } from '../_lib/rp';

export default function SubjectsTab({ semester, grade }: { semester: string; grade: string }) {
    const { data: d, err, loading } = useGet<any>('subjects', { semester, grade });
    if (loading && !d) return <div className="rp-empty">Đang tải bản đồ điểm…</div>;
    if (err) return <div className="rp-note b">{err}</div>;
    if (!d) return null;
    return (
        <section className="rp-card"><div className="rp-bar-h"><div><h3 style={{ margin: 0 }}>Điểm trung bình theo môn và lớp</h3><p style={{ margin: 0 }}>{SEM[semester] ?? 'Cả năm'} · màu: xanh lá ≥ 8 · xanh dương ≥ 6.5 · vàng ≥ 5 · đỏ &lt; 5 (môn tính điểm).</p></div><span className="rp-grow" />
            <button className="rp-btn" onClick={() => downloadCsv('diem-theo-mon-lop.csv', ['Lớp', ...d.subjects.map((s: any) => s.name), 'TB chung'], [...d.rows.map((r: any) => [r.name, ...d.subjects.map((s: any) => r.values[s.id]), r.avg]), ['Toàn bộ', ...d.subjects.map((s: any) => d.totals[s.id]), '']])}>Xuất CSV</button></div>
            <div className="rp-tbl"><table className="rp-heat"><thead><tr><th>Lớp</th>{d.subjects.map((s: any) => <th key={s.id} className="n">{s.name}</th>)}<th className="n">TB chung</th></tr></thead>
                <tbody>{d.rows.map((r: any) => <tr key={r.id}><td><b>{r.name}</b></td>{d.subjects.map((s: any) => <td key={s.id} className={`v ${scoreTone(r.values[s.id] ?? null)}`}>{fmt(r.values[s.id])}</td>)}<td className={`v ${scoreTone(r.avg)}`}>{fmt(r.avg)}</td></tr>)}
                <tr style={{ background: '#f2f8fc' }}><td><b>Toàn bộ</b></td>{d.subjects.map((s: any) => <td key={s.id} className="v"><b>{fmt(d.totals[s.id])}</b></td>)}<td /></tr></tbody></table></div>
        </section>
    );
}