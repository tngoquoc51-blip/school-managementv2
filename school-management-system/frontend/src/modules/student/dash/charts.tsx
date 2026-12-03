'use client';

import { ATT, dm, gradeColor, num } from './format';

/** Vòng tròn phần trăm (chuyên cần). */
export function Ring({ value, color, size = 96, label }: { value: number | null; color: string; size?: number; label?: string }) {
    const R = 40, C = 2 * Math.PI * R, v = Math.max(0, Math.min(100, value ?? 0));
    return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={label || 'Tỷ lệ'}>
            <circle cx="50" cy="50" r={R} fill="none" stroke="#e1edf5" strokeWidth="10" />
            <circle cx="50" cy="50" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(v / 100) * C} ${C}`} transform="rotate(-90 50 50)" />
            <text x="50" y="55" textAnchor="middle" style={{ fontSize: 20, fontWeight: 800, fill: '#0b2540' }}>{value === null ? '—' : `${Math.round(v)}%`}</text>
        </svg>
    );
}

/** 30 buổi học gần nhất: mỗi ô là một buổi. */
export function AttStrip({ strip }: { strip: { date: string; status: string }[] }) {
    const color: Record<string, string> = { present: '#86efac', late: '#fcd34d', excused: '#93c5fd', unexcused: '#fca5a5' };
    return (
        <div className="sd-strip" role="img" aria-label="Chuyên cần 30 buổi gần nhất">
            {strip.map((s) => <i key={s.date} style={{ background: color[s.status] }} title={`${dm(s.date)}: ${ATT[s.status]?.label}`} />)}
        </div>
    );
}

/** Thanh điểm của em, vạch đen là trung bình lớp. */
export function ScoreRow({ name, score, classAvg, onClick, hint }: { name: string; score: number | null; classAvg: number | null; onClick?: () => void; hint?: string }) {
    const w = (v: number | null) => (v === null ? 0 : Math.max(0, Math.min(100, v * 10)));
    return (
        <button className="sd-score" onClick={onClick} title={hint}>
            <span>{name}</span>
            <div className="sd-score-bar"><i style={{ width: `${w(score)}%`, background: gradeColor(score) }} />{classAvg !== null && <u style={{ left: `${w(classAvg)}%` }} title={`Trung bình lớp: ${num(classAvg, 2)}`} />}</div>
            <b style={{ color: gradeColor(score) }}>{num(score, 2)}</b>
        </button>
    );
}

/** Biểu đồ đường nhỏ cho điểm HK1 → HK2 hoặc các năm học. */
export function LineChart({ points, max = 10, min = 0 }: { points: { label: string; value: number | null }[]; max?: number; min?: number }) {
    const pts = points.filter((p) => p.value !== null) as { label: string; value: number }[];
    if (pts.length < 2) return <p className="sd-muted" style={{ margin: 0 }}>Cần ít nhất hai mốc điểm để vẽ biểu đồ.</p>;
    const W = 320, H = 130, L = 24, R = 14, T = 14, B = 26;
    const x = (i: number) => L + (i * (W - L - R)) / (points.length - 1);
    const y = (v: number) => T + ((max - v) / (max - min)) * (H - T - B);
    const line = points.map((p, i) => (p.value === null ? null : `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)).filter(Boolean).join(' ');
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="sd-line" role="img" aria-label="Diễn biến điểm">
            {[min, (min + max) / 2, max].map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e1edf5" strokeDasharray="3 4" /><text x={L - 5} y={y(t) + 4} textAnchor="end" className="sd-ax">{t}</text></g>)}
            <polyline points={line} fill="none" stroke="#0369a1" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
            {points.map((p, i) => p.value === null ? null : (
                <g key={p.label}><circle cx={x(i)} cy={y(p.value)} r="4.5" fill="#fff" stroke={gradeColor(p.value)} strokeWidth="2.6"><title>{`${p.label}: ${num(p.value, 2)}`}</title></circle>
                    <text x={x(i)} y={y(p.value) - 9} textAnchor="middle" className="sd-ax" style={{ fontWeight: 700, fill: '#0b2540' }}>{num(p.value, 2)}</text>
                    <text x={x(i)} y={H - 8} textAnchor="middle" className="sd-ax">{p.label}</text></g>
            ))}
        </svg>
    );
}

/** 7 ngày tự học gần nhất (phút). */
export function WeekBars({ week }: { week: { date: string; minutes: number }[] }) {
    const max = Math.max(60, ...week.map((w) => w.minutes));
    const lab = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return (
        <div className="sd-mini" role="img" aria-label="Thời gian tự học 7 ngày">
            {week.map((w) => (
                <div key={w.date} title={`${dm(w.date)}: ${w.minutes} phút`}>
                    <em>{w.minutes ? w.minutes : ''}</em>
                    <span style={{ height: `${Math.max(4, (w.minutes / max) * 100)}%`, background: w.minutes ? 'linear-gradient(180deg,#38bdf8,#0369a1)' : '#e1edf5' }} />
                    <small>{lab[new Date(w.date + 'T00:00:00').getDay()]}</small>
                </div>
            ))}
        </div>
    );
}