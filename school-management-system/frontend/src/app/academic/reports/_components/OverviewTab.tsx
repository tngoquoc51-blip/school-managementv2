'use client';
import { CON_COLOR, CONDUCT, fmt, RANK_COLOR, RANKS, Summary } from '../_lib/rp';

const Stack = ({ items, colors, total }: { items: Record<string, number>; colors: Record<string, string>; total: number }) => (
    <div className="rp-stack" role="img">{Object.keys(colors).map((k) => <i key={k} title={`${k}: ${items[k] ?? 0}`} style={{ width: `${total ? ((items[k] ?? 0) / total) * 100 : 0}%`, background: colors[k] }} />)}</div>
);
const Legend = ({ colors }: { colors: Record<string, string> }) => <div className="rp-leg">{Object.entries(colors).map(([k, c]) => <span key={k}><i style={{ background: c }} />{k}</span>)}</div>;

export default function OverviewTab({ d }: { d: { by_grade: any[]; summary: Summary } }) {
    const s = d.summary; const n = s.ranks ? Object.values(s.ranks).reduce((a, b) => a + b, 0) : 0; const nc = Object.values(s.conduct).reduce((a, b) => a + b, 0);
    const maxA = Math.max(...d.by_grade.flatMap((g) => [g.hk1 ?? 0, g.hk2 ?? 0]), 10);
    return (
        <div style={{ display: 'grid', gap: 18 }}>
            <div className="rp-grid rp-g2">
                <section className="rp-card"><h3>Phân bố học lực toàn bộ lựa chọn</h3><p>{n} học sinh có điểm.</p><Stack items={s.ranks} colors={RANK_COLOR} total={n} /><Legend colors={RANK_COLOR} />
                    {RANKS.map((k) => <div className="rp-row" key={k}><span>{k}</span><div className="rp-bar"><i style={{ width: `${n ? (s.ranks[k] / n) * 100 : 0}%`, background: RANK_COLOR[k] }} /></div><b>{s.ranks[k]}</b></div>)}</section>
                <section className="rp-card"><h3>Phân bố hạnh kiểm</h3><p>{nc} học sinh có xếp loại.</p><Stack items={s.conduct} colors={CON_COLOR} total={nc} /><Legend colors={CON_COLOR} />
                    {CONDUCT.map((k) => <div className="rp-row" key={k}><span>{k}</span><div className="rp-bar"><i style={{ width: `${nc ? (s.conduct[k] / nc) * 100 : 0}%`, background: CON_COLOR[k] }} /></div><b>{s.conduct[k]}</b></div>)}</section>
            </div>
            <section className="rp-card"><h3>Học lực & hạnh kiểm theo khối</h3><p>Điểm TB tính theo cách của hệ thống: (HK1 + 2 × HK2) / 3.</p>
                <div className="rp-tbl"><table><thead><tr><th>Khối</th><th className="n">Học sinh</th><th className="n">Nam / Nữ</th><th className="n">Điểm TB</th>{RANKS.map((r) => <th key={r} className="n">{r}</th>)}<th className="n">Khá–Giỏi</th><th className="n">Hạnh kiểm Tốt</th><th className="n">Chuyên cần</th></tr></thead>
                    <tbody>{d.by_grade.map((g) => (
                        <tr key={g.grade}><td><b>Khối {g.grade}</b></td><td className="n">{g.students}</td><td className="n">{g.male} / {g.female}</td><td className="n"><b>{fmt(g.avg)}</b></td>
                            {RANKS.map((r) => <td key={r} className="n">{g.ranks[r]} <small style={{ color: '#5b6f85' }}>({g.students ? Math.round((g.ranks[r] * 100) / g.students) : 0}%)</small></td>)}
                            <td className="n"><b>{g.pct_good}%</b></td><td className="n">{g.pct_conduct_good}%</td><td className="n">{g.att_rate === null ? '—' : `${g.att_rate}%`}</td></tr>))}
                    {!d.by_grade.length && <tr><td colSpan={13} className="rp-empty">Không có dữ liệu cho bộ lọc này.</td></tr>}</tbody></table></div></section>
            <div className="rp-grid rp-g3">
                {d.by_grade.map((g) => (
                    <section className="rp-card" key={g.grade}><h3>Khối {g.grade}</h3><p>{g.students} học sinh · TB {fmt(g.avg)}</p>
                        <b style={{ fontSize: 13, color: '#5b6f85' }}>Học lực</b><Stack items={g.ranks} colors={RANK_COLOR} total={g.students} />
                        <b style={{ fontSize: 13, color: '#5b6f85', display: 'block', marginTop: 12 }}>Hạnh kiểm</b><Stack items={g.conduct} colors={CON_COLOR} total={g.students} />
                        <div className="rp-leg"><span>Khá–Giỏi <b>{g.pct_good}%</b></span><span>Yếu–Kém <b>{g.pct_weak}%</b></span><span>Vắng không phép <b>{g.abs_unexcused}</b> buổi</span></div></section>))}
            </div>
            <section className="rp-card"><h3>So sánh điểm trung bình giữa hai học kỳ</h3><p>Cột xanh nhạt: HK1 · cột xanh đậm: HK2.</p>
                <div className="rp-bars2" style={{ height: 150 }}>{d.by_grade.map((g) => (
                    <div key={g.grade} title={`Khối ${g.grade}: HK1 ${fmt(g.hk1)} · HK2 ${fmt(g.hk2)}`}><span style={{ fontSize: 12 }}>{fmt(g.hk1)} → {fmt(g.hk2)}</span>
                        <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height: 100, width: '100%', justifyContent: 'center' }}><i style={{ display: 'block', width: 26, borderRadius: '6px 6px 0 0', background: '#7dd3fc', height: `${((g.hk1 ?? 0) / maxA) * 100}%` }} /><i style={{ display: 'block', width: 26, borderRadius: '6px 6px 0 0', background: '#0369a1', height: `${((g.hk2 ?? 0) / maxA) * 100}%` }} /></div><small>Khối {g.grade}</small></div>))}</div></section>
        </div>
    );
}