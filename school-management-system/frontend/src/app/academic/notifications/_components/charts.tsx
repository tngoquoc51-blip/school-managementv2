'use client';

import { ReactNode, useState } from 'react';
import { LV } from '../_lib/types';
import { PALETTE } from '../_lib/format';

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const def = (v: number) => nf.format(v);

/** Cột dọc – hỗ trợ màu theo từng cột, nhãn giá trị và đường mục tiêu. */
export function BarChart({ data, height = 200, color = '#0ea5e9', format = def, target, onClick }: {
    data: { label: string; value: number; color?: string }[]; height?: number; color?: string; format?: (v: number) => string; target?: number; onClick?: (i: number) => void;
}) {
    const max = Math.max(1, ...data.map((d) => d.value), target ?? 0) * 1.12;
    const W = Math.max(280, data.length * 54), H = height, pad = { l: 8, r: 8, t: 20, b: 34 };
    const bw = (W - pad.l - pad.r) / Math.max(1, data.length);
    return (
        <div className="an-chart-scroll">
            <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: Math.min(W, 640), width: '100%', height }} role="img">
                {[0.25, 0.5, 0.75, 1].map((g) => <line key={g} x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - g / 1.12)} y2={pad.t + (H - pad.t - pad.b) * (1 - g / 1.12)} className="an-grid" />)}
                {target != null && <g><line x1={pad.l} x2={W - pad.r} y1={pad.t + (H - pad.t - pad.b) * (1 - target / max)} y2={pad.t + (H - pad.t - pad.b) * (1 - target / max)} className="an-target" /></g>}
                {data.map((d, i) => {
                    const h = (H - pad.t - pad.b) * (d.value / max);
                    const x = pad.l + i * bw + bw * 0.18, w = bw * 0.64, y = H - pad.b - h;
                    return (
                        <g key={i} className={onClick ? 'an-click' : ''} onClick={() => onClick?.(i)}>
                            <title>{`${d.label}: ${format(d.value)}`}</title>
                            <rect x={x} y={y} width={w} height={Math.max(h, 0)} rx={6} fill={d.color || color} opacity={0.92}><animate attributeName="height" from="0" to={Math.max(h, 0)} dur=".5s" fill="freeze" /><animate attributeName="y" from={H - pad.b} to={y} dur=".5s" fill="freeze" /></rect>
                            <text x={x + w / 2} y={y - 6} textAnchor="middle" className="an-val">{format(d.value)}</text>
                            <text x={x + w / 2} y={H - 12} textAnchor="middle" className="an-axis">{d.label.length > 9 ? d.label.slice(0, 8) + '…' : d.label}</text>
                        </g>
                    );
                })}
            </svg>
        </div>
    );
}

/** Thanh ngang xếp hạng (CSS thuần, tự co giãn). */
export function HBars({ data, format = def, color = '#0ea5e9', max, onClick, sub }: {
    data: { label: string; value: number; color?: string; hint?: string }[]; format?: (v: number) => string; color?: string; max?: number; onClick?: (i: number) => void; sub?: boolean;
}) {
    const m = max ?? Math.max(1, ...data.map((d) => d.value));
    return (
        <div className={`an-hbars ${sub ? 'sub' : ''}`}>
            {data.map((d, i) => (
                <div key={i} className={`an-hb ${onClick ? 'click' : ''}`} onClick={() => onClick?.(i)} title={d.hint}>
                    <span className="an-hb-l">{d.label}</span>
                    <span className="an-hb-t"><i style={{ width: `${Math.max(2, (d.value / m) * 100)}%`, background: d.color || color }} /></span>
                    <b>{format(d.value)}</b>
                </div>
            ))}
        </div>
    );
}

/** Biểu đồ tròn rỗng với số ở giữa và chú thích. */
export function Donut({ data, size = 170, center, sub, colors, format = def }: {
    data: LV[]; size?: number; center?: ReactNode; sub?: ReactNode; colors?: Record<string, string>; format?: (v: number) => string;
}) {
    const total = data.reduce((s, d) => s + d.value, 0);
    const r = 52, c = 2 * Math.PI * r;
    let off = 0;
    const [hover, setHover] = useState<number | null>(null);
    return (
        <div className="an-donut">
            <div className="an-donut-svg" style={{ width: size, height: size }}>
                <svg viewBox="0 0 140 140" width={size} height={size}>
                    <circle cx="70" cy="70" r={r} fill="none" stroke="#eef2f7" strokeWidth="16" />
                    {total > 0 && data.map((d, i) => {
                        const len = (d.value / total) * c;
                        const el = (
                            <circle key={i} cx="70" cy="70" r={r} fill="none" stroke={colors?.[d.label] || PALETTE[i % PALETTE.length]} strokeWidth={hover === i ? 20 : 16}
                                    strokeDasharray={`${Math.max(len - 1.5, 0)} ${c}`} strokeDashoffset={-off} transform="rotate(-90 70 70)" style={{ transition: 'stroke-width .15s' }}
                                    onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}><title>{`${d.label}: ${format(d.value)}`}</title></circle>
                        );
                        off += len;
                        return el;
                    })}
                </svg>
                <div className="an-donut-c"><b>{hover != null ? format(data[hover].value) : center}</b><small>{hover != null ? data[hover].label : sub}</small></div>
            </div>
            <ul className="an-legend">
                {data.map((d, i) => (
                    <li key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                        <i style={{ background: colors?.[d.label] || PALETTE[i % PALETTE.length] }} /><span>{d.label}</span><b>{format(d.value)}</b>
                        <em>{total ? nf.format((d.value / total) * 100) : 0}%</em>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** Thanh xếp chồng 1 hàng (phân bố tỷ lệ). */
export function StackBar({ data, colors, height = 14 }: { data: LV[]; colors?: Record<string, string>; height?: number }) {
    const total = data.reduce((s, d) => s + d.value, 0) || 1;
    return (
        <div className="an-stack" style={{ height }}>
            {data.map((d, i) => d.value > 0 && <i key={i} title={`${d.label}: ${d.value}`} style={{ width: `${(d.value / total) * 100}%`, background: colors?.[d.label] || PALETTE[i % PALETTE.length] }} />)}
        </div>
    );
}

export interface Series { name: string; color: string; points: { x: string; y: number | null }[] }
/** Biểu đồ đường/vùng nhiều chuỗi, có đường mục tiêu. */
export function LineChart({ series, height = 220, format = def, target, min, max, area = true }: {
    series: Series[]; height?: number; format?: (v: number) => string; target?: number; min?: number; max?: number; area?: boolean;
}) {
    const xs = series[0]?.points.map((p) => p.x) ?? [];
    const ys = series.flatMap((s) => s.points.map((p) => p.y).filter((v): v is number => v != null));
    if (!xs.length || !ys.length) return <div className="an-nochart">Chưa có dữ liệu trong khoảng đã chọn</div>;
    const lo = min ?? Math.min(...ys, target ?? Infinity) * 0.97, hi = max ?? Math.max(...ys, target ?? -Infinity) * 1.03;
    const W = 640, H = height, p = { l: 40, r: 14, t: 14, b: 28 };
    const X = (i: number) => p.l + (xs.length === 1 ? (W - p.l - p.r) / 2 : (i * (W - p.l - p.r)) / (xs.length - 1));
    const Y = (v: number) => p.t + (H - p.t - p.b) * (1 - (v - lo) / Math.max(hi - lo, 0.0001));
    const [hv, setHv] = useState<number | null>(null);
    const step = Math.ceil(xs.length / 8);
    return (
        <div className="an-chart-scroll">
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height }} onMouseLeave={() => setHv(null)}>
                {[0, 0.25, 0.5, 0.75, 1].map((g) => { const v = lo + (hi - lo) * g; return <g key={g}><line x1={p.l} x2={W - p.r} y1={Y(v)} y2={Y(v)} className="an-grid" /><text x={p.l - 6} y={Y(v) + 3} textAnchor="end" className="an-axis">{format(v)}</text></g>; })}
                {target != null && <line x1={p.l} x2={W - p.r} y1={Y(target)} y2={Y(target)} className="an-target" />}
                {series.map((s, si) => {
                    const pts = s.points.map((q, i) => (q.y == null ? null : [X(i), Y(q.y)] as const));
                    const path = pts.map((q, i) => (q ? `${pts.slice(0, i).some(Boolean) && pts[i - 1] ? 'L' : 'M'}${q[0]},${q[1]}` : '')).join(' ');
                    const valid = pts.filter(Boolean) as (readonly [number, number])[];
                    const ar = valid.length > 1 ? `M${valid[0][0]},${H - p.b} ${valid.map((q) => `L${q[0]},${q[1]}`).join(' ')} L${valid[valid.length - 1][0]},${H - p.b} Z` : '';
                    return (
                        <g key={si}>
                            {area && si === 0 && ar && <path d={ar} fill={s.color} opacity={0.1} />}
                            <path d={path} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
                            {valid.length <= 40 && valid.map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r={2.8} fill="#fff" stroke={s.color} strokeWidth={1.8} />)}
                        </g>
                    );
                })}
                {xs.map((x, i) => (i % step === 0 ? <text key={i} x={X(i)} y={H - 8} textAnchor="middle" className="an-axis">{x}</text> : null))}
                {xs.map((_, i) => <rect key={i} x={X(i) - 10} y={p.t} width={20} height={H - p.t - p.b} fill="transparent" onMouseEnter={() => setHv(i)} />)}
                {hv != null && (
                    <g pointerEvents="none">
                        <line x1={X(hv)} x2={X(hv)} y1={p.t} y2={H - p.b} className="an-hair" />
                        <g transform={`translate(${Math.min(X(hv) + 8, W - 130)},${p.t + 4})`}>
                            <rect width={122} height={16 + series.length * 15} rx={8} className="an-tip" />
                            <text x={8} y={13} className="an-tip-t">{xs[hv]}</text>
                            {series.map((s, i) => <text key={i} x={8} y={28 + i * 15} className="an-tip-v" fill={s.color}>{s.name}: {s.points[hv].y == null ? '—' : format(s.points[hv].y as number)}</text>)}
                        </g>
                    </g>
                )}
            </svg>
            {series.length > 1 && <ul className="an-legend row">{series.map((s) => <li key={s.name}><i style={{ background: s.color }} /><span>{s.name}</span></li>)}</ul>}
        </div>
    );
}

/** Cột nhóm (so sánh 2 chuỗi theo nhóm). */
export function GroupBars({ groups, names, colors = ['#0ea5e9', '#6366f1'], format = def }: {
    groups: { label: string; values: (number | null)[] }[]; names: string[]; colors?: string[]; format?: (v: number) => string;
}) {
    const max = Math.max(1, ...groups.flatMap((g) => g.values.map((v) => v ?? 0))) * 1.15;
    return (
        <div>
            <div className="an-gb">
                {groups.map((g, i) => (
                    <div key={i} className="an-gb-g">
                        <div className="an-gb-cols">
                            {g.values.map((v, j) => (
                                <div key={j} className="an-gb-c" title={`${names[j]}: ${v == null ? '—' : format(v)}`}>
                                    <b>{v == null ? '' : format(v)}</b>
                                    <i style={{ height: `${((v ?? 0) / max) * 100}%`, background: colors[j % colors.length] }} />
                                </div>
                            ))}
                        </div>
                        <span>{g.label}</span>
                    </div>
                ))}
            </div>
            <ul className="an-legend row">{names.map((n, i) => <li key={n}><i style={{ background: colors[i % colors.length] }} /><span>{n}</span></li>)}</ul>
        </div>
    );
}

/** Bản đồ nhiệt (thứ × tiết). */
export function Heatmap({ rows, cols, value, label, hue = 350 }: {
    rows: string[]; cols: string[]; value: (r: number, c: number) => number | null; label?: (v: number) => string; hue?: number;
}) {
    const vals = rows.flatMap((_, r) => cols.map((_, c) => value(r, c))).filter((v): v is number => v != null);
    const max = Math.max(1, ...vals);
    return (
        <div className="an-heat" style={{ gridTemplateColumns: `64px repeat(${cols.length}, 1fr)` }}>
            <span />
            {cols.map((c) => <small key={c}>{c}</small>)}
            {rows.map((r, ri) => (
                <FragmentRow key={r} name={r}>
                    {cols.map((_, ci) => {
                        const v = value(ri, ci);
                        return <i key={ci} title={v == null ? 'Không có dữ liệu' : (label ? label(v) : String(v))} style={{ background: v == null ? '#f1f5f9' : `hsl(${hue} 85% ${96 - (v / max) * 46}%)`, color: v != null && v / max > 0.6 ? '#fff' : '#475569' }}>{v == null ? '' : label ? label(v) : v}</i>;
                    })}
                </FragmentRow>
            ))}
        </div>
    );
}
const FragmentRow = ({ name, children }: { name: string; children: ReactNode }) => <><small className="an-heat-r">{name}</small>{children}</>;

/** Vòng tiến độ KPI. */
export function Ring({ value, max = 100, color = '#0ea5e9', size = 64, children }: { value: number | null; max?: number; color?: string; size?: number; children?: ReactNode }) {
    const r = 26, c = 2 * Math.PI * r;
    const pct = value == null ? 0 : Math.max(0, Math.min(1, value / max));
    return (
        <span className="an-ring" style={{ width: size, height: size }}>
            <svg viewBox="0 0 64 64" width={size} height={size}>
                <circle cx="32" cy="32" r={r} fill="none" stroke="#e8eef5" strokeWidth="7" />
                <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 32 32)" style={{ transition: 'stroke-dasharray .6s' }} />
            </svg>
            <i>{children}</i>
        </span>
    );
}

export const Spark = ({ values, color = '#0ea5e9', w = 90, h = 28 }: { values: number[]; color?: string; w?: number; h?: number }) => {
    if (values.length < 2) return null;
    const lo = Math.min(...values), hi = Math.max(...values), rg = hi - lo || 1;
    const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 3 - ((v - lo) / rg) * (h - 6)}`).join(' ');
    return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}><polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg>;
};