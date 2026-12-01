'use client';
import { conPill, fmt, scoreTone, useGet } from '../_lib/rp';

export default function RankingTab({ semester, grade }: { semester: string; grade: string }) {
    const { data: d, err, loading } = useGet<any>('ranking', { semester, grade });
    if (loading && !d) return <div className="rp-empty">Đang xếp hạng…</div>;
    if (err) return <div className="rp-note b">{err}</div>;
    if (!d) return null;
    return (
        <div className="rp-grid rp-g2">
            <section className="rp-card"><h3>Xếp hạng lớp theo điểm trung bình</h3><p>Dựa trên điểm TB của toàn bộ học sinh trong lớp.</p>
                <div className="rp-tbl"><table><thead><tr><th>Hạng</th><th>Lớp</th><th>GVCN</th><th className="n">Điểm TB</th><th className="n">Khá–Giỏi</th></tr></thead>
                    <tbody>{d.top_classes.map((c: any, i: number) => <tr key={c.id}><td><b>{i + 1}</b>{i < 3 ? ' 🏅' : ''}</td><td><b>{c.name}</b></td><td>{c.teacher ?? '—'}</td><td className="n"><span className={`rp-pill ${scoreTone(c.avg)}`}>{fmt(c.avg)}</span></td><td className="n">{c.pct_good}%</td></tr>)}</tbody></table></div></section>
            <section className="rp-card"><h3>15 học sinh có điểm cao nhất</h3><p>Mỗi học sinh chỉ thuộc một lớp nên không bị trùng.</p>
                <div className="rp-tbl"><table><thead><tr><th>Hạng</th><th>Học sinh</th><th>Lớp</th><th className="n">Điểm TB</th><th>Hạnh kiểm</th></tr></thead>
                    <tbody>{d.top_students.map((s: any, i: number) => <tr key={s.id}><td><b>{i + 1}</b></td><td>{s.name}<small style={{ display: 'block', color: '#5b6f85' }}>{s.code}</small></td><td>{s.cname}</td><td className="n"><b>{fmt(s.avg)}</b></td><td><span className={`rp-pill ${conPill(s.conduct)}`}>{s.conduct ?? '—'}</span></td></tr>)}</tbody></table></div></section>
        </div>
    );
}