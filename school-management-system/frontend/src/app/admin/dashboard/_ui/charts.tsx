'use client';

import React, { useState } from 'react';

type Seg = { label: string; value: number; color: string };

export function Donut({ data, size = 168, thick = 22, center, sub }: { data: Seg[]; size?: number; thick?: number; center?: React.ReactNode; sub?: string }) {
    const total = data.reduce((a, b) => a + b.value, 0) || 1;
    const r = (size - thick) / 2, c = 2 * Math.PI * r;
    let off = 0;
    return (
        <div className="dx-donut" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Biểu đồ tròn">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--dx-line)" strokeWidth={thick} />
                {data.filter((d) => d.value > 0).map((d) => {
                    const len = (d.value / total) * c;
                    const el = <circle key={d.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color} strokeWidth={thick}
                                       strokeDasharray={`${Math.max(0, len - 2)} ${c - Math.max(0, len - 2)}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`}><title>{`${d.label}: ${d.value}`}</title></circle>;
                    off += len; return el;
                })}
            </svg>
            <div className="dx-donut-mid"><b>{center}</b>{sub && <span>{sub}</span>}</div>
        </div>
    );
}

export function Legend({ data, total }: { data: Seg[]; total?: number }) {
    const t = total ?? (data.reduce((a, b) => a + b.value, 0) || 1);
    return (
        <ul className="dx-legend">
            {data.map((d) => (
                <li key={d.label}><i style={{ background: d.color }} /><span>{d.label}</span><b>{d.value.toLocaleString('vi-VN')}</b><em>{t ? ((d.value / t) * 100).toFixed(1) : 0}%</em></li>
            ))}
        </ul>
    );
}

export function StackBar({ data, height = 10 }: { data: Seg[]; height?: number }) {
    const total = data.reduce((a, b) => a + b.value, 0) || 1;
    return (
        <div className="dx-stack" style={{ height }}>
            {data.filter((d) => d.value > 0).map((d) => <span key={d.label} title={`${d.label}: ${d.value}`} style={{ width: `${(d.value / total) * 100}%`, background: d.color }} />)}
        </div>
    );
}

export function Bars({ items, max, fmt = (v: number) => String(v), color = 'var(--dx-azure)', onPick }: {
    items: { label: string; value: number | null; sub?: string; color?: string; id?: number }[]; max?: number; fmt?: (v: number) => string; color?: string; onPick?: (id: number) => void;
}) {
    const m = max ?? Math.max(1, ...items.map((i) => Number(i.value ?? 0)));
    return (
        <ul className="dx-bars">
            {items.map((i, k) => (
                <li key={k} className={onPick && i.id ? 'click' : ''} onClick={() => onPick && i.id && onPick(i.id)}>
                    <span className="lbl">{i.label}{i.sub && <small>{i.sub}</small>}</span>
                    <span className="trk"><span style={{ width: `${Math.min(100, (Number(i.value ?? 0) / m) * 100)}%`, background: i.color || color }} /></span>
                    <b>{i.value === null ? '—' : fmt(Number(i.value))}</b>
                </li>
            ))}
        </ul>
    );
}

export function Columns({ items, height = 150, color = 'var(--dx-azure)', fmt = (v: number) => String(v) }: { items: { label: string; value: number; color?: string }[]; height?: number; color?: string; fmt?: (v: number) => string }) {
    const m = Math.max(1, ...items.map((i) => i.value));
    return (
        <div className="dx-cols" style={{ height }}>
            {items.map((i, k) => (
                <div key={k} className="col" title={`${i.label}: ${fmt(i.value)}`}>
                    <em>{fmt(i.value)}</em>
                    <span style={{ height: `${(i.value / m) * 100}%`, background: i.color || color }} />
                    <small>{i.label}</small>
                </div>
            ))}
        </div>
    );
}

export function Line({ points, height = 180, color = 'var(--dx-azure)', min, max, fmt = (v: number) => v.toFixed(1), unit = '' }: {
    points: { x: string; y: number | null }[]; height?: number; color?: string; min?: number; max?: number; fmt?: (v: number) => string; unit?: string;
}) {
    const [hover, setHover] = useState<number | null>(null);
    const W = 640, H = height, pl = 38, pr = 10, pt = 14, pb = 26;
    const ys = points.map((p) => p.y).filter((v): v is number => v !== null);
    if (!ys.length) return <div className="dx-empty">Chưa có dữ liệu để vẽ biểu đồ.</div>;
    let lo = min ?? Math.floor(Math.min(...ys) - 1), hi = max ?? Math.ceil(Math.max(...ys) + 1);
    if (hi === lo) { hi += 1; lo -= 1; }
    const X = (i: number) => pl + (points.length === 1 ? (W - pl - pr) / 2 : (i / (points.length - 1)) * (W - pl - pr));
    const Y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const valid = points.map((p, i) => ({ ...p, i })).filter((p) => p.y !== null) as { x: string; y: number; i: number }[];
    const d = valid.map((p, k) => `${k ? 'L' : 'M'}${X(p.i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
    const area = `${d} L${X(valid[valid.length - 1].i)},${H - pb} L${X(valid[0].i)},${H - pb} Z`;
    const gid = 'g' + color.replace(/[^a-z0-9]/gi, '');
    const ticks = [0, 0.5, 1].map((t) => lo + (hi - lo) * t);
    const step = Math.ceil(points.length / 7);
    return (
        <div className="dx-line">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Biểu đồ đường" onMouseLeave={() => setHover(null)}>
                <defs><linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
                {ticks.map((t, k) => <g key={k}><line x1={pl} x2={W - pr} y1={Y(t)} y2={Y(t)} stroke="var(--dx-line)" strokeDasharray="3 4" /><text x={pl - 6} y={Y(t) + 3} textAnchor="end">{fmt(t)}</text></g>)}
                <path d={area} fill={`url(#${gid})`} />
                <path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
                {points.map((p, i) => i % step === 0 || i === points.length - 1 ? <text key={i} x={X(i)} y={H - 8} textAnchor="middle">{p.x}</text> : null)}
                {valid.map((p) => <circle key={p.i} cx={X(p.i)} cy={Y(p.y)} r={hover === p.i ? 5 : 2.6} fill="#fff" stroke={color} strokeWidth="2" onMouseEnter={() => setHover(p.i)} />)}
                {hover !== null && points[hover]?.y !== null && (
                    <g transform={`translate(${Math.min(Math.max(X(hover), 60), W - 60)},${Math.max(Y(points[hover].y as number) - 12, 14)})`}>
                        <rect x="-52" y="-18" width="104" height="22" rx="6" fill="var(--dx-ink)" /><text y="-3" textAnchor="middle" fill="#fff">{points[hover].x}: {fmt(points[hover].y as number)}{unit}</text>
                    </g>
                )}
            </svg>
        </div>
    );
}

export function Spark({ values, color = 'var(--dx-azure)', w = 84, h = 26 }: { values: number[]; color?: string; w?: number; h?: number }) {
    if (values.length < 2) return null;
    const lo = Math.min(...values), hi = Math.max(...values), s = hi - lo || 1;
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1)) * w},${h - 3 - ((v - lo) / s) * (h - 6)}`).join(' ');
    return <svg className="dx-spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`}><path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** Thang màu từ đỏ (thấp) → vàng → xanh (cao). */
export function scale(v: number | null, lo: number, hi: number, invert = false) {
    if (v === null || v === undefined || isNaN(v)) return 'var(--dx-paper-2)';
    let t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1))); if (invert) t = 1 - t;
    const hue = 8 + t * 148; // 8 = đỏ cam, 156 = xanh ngọc
    return `hsl(${hue.toFixed(0)} 62% ${(93 - t * 6).toFixed(0)}%)`;
}
export function scaleInk(v: number | null, lo: number, hi: number, invert = false) {
    if (v === null || v === undefined || isNaN(v)) return 'var(--dx-muted)';
    let t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1))); if (invert) t = 1 - t;
    return `hsl(${(8 + t * 148).toFixed(0)} 70% 28%)`;
}

export function Heat({ cols, rows, lo = 85, hi = 100, onRow }: { cols: string[]; rows: { id: number; name: string; cells: (number | null)[] }[]; lo?: number; hi?: number; onRow?: (id: number) => void }) {
    return (
        <div className="dx-heat-wrap">
            <table className="dx-heat">
                <thead><tr><th />{cols.map((c) => <th key={c}>{c.slice(8, 10)}/{c.slice(5, 7)}</th>)}</tr></thead>
                <tbody>
                {rows.map((r) => (
                    <tr key={r.id}>
                        <th className={onRow ? 'click' : ''} onClick={() => onRow?.(r.id)}>{r.name}</th>
                        {r.cells.map((v, i) => <td key={i} title={v === null ? 'Không có dữ liệu' : `${r.name} · ${cols[i]}: ${v}%`} style={{ background: scale(v, lo, hi), color: scaleInk(v, lo, hi) }}>{v === null ? '·' : Math.round(v)}</td>)}
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
}