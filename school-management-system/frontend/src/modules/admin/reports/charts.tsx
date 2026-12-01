'use client';

import { ReactNode, useState } from 'react';

export const PALETTE = ['#0b63ce', '#06b6d4', '#16a34a', '#f59e0b', '#e11d48', '#8b5cf6', '#64748b'];
export const LEVEL_COLORS: Record<string, string> = { 'Giỏi': '#16a34a', 'Khá': '#0b63ce', 'Trung bình': '#f59e0b', 'Yếu': '#f97316', 'Kém': '#e11d48',
    'Tốt': '#16a34a', 'Đạt': '#f59e0b', 'Chưa đạt': '#e11d48', 'Nam': '#0b63ce', 'Nữ': '#ec4899' };

interface Item { label: string; value: number; color?: string; [k: string]: any }

/** Cột đứng */
export function Bars({ data, height = 220, fmt = (v: number) => String(v), color = 'var(--st-primary)', max, onClick }:
                     { data: Item[]; height?: number; fmt?: (v: number) => string; color?: string; max?: number; onClick?: (i: Item) => void }) {
    const m = max ?? Math.max(1, ...data.map((d) => d.value));
    const dense = data.length > 9;
    return (
        <div className="rp-bars" style={{ height }}>
            {data.map((d, i) => (
                <div key={i} className="rp-bcol" title={`${d.label}: ${fmt(d.value)}`} onClick={() => onClick?.(d)} style={{ cursor: onClick ? 'pointer' : undefined }}>
                    <span className="rp-bval" style={{ fontSize: dense ? 10 : 11.5 }}>{fmt(d.value)}</span>
                    <div className="rp-btrack"><i style={{ height: `${Math.max(2, (d.value / m) * 100)}%`, background: d.color || color }} /></div>
                    <span className="rp-blab" style={{ fontSize: dense ? 10 : 11.5 }}>{d.label}</span>
                </div>
            ))}
        </div>
    );
}

/** Thanh ngang (xếp hạng) */
export function HBars({ data, fmt = (v: number) => String(v), max, color = 'var(--st-primary)', limit, onClick, sub }:
                      { data: Item[]; fmt?: (v: number) => string; max?: number; color?: string; limit?: number; onClick?: (i: Item) => void; sub?: (i: Item) => ReactNode }) {
    const m = max ?? Math.max(1, ...data.map((d) => d.value));
    const rows = limit ? data.slice(0, limit) : data;
    return (
        <div className="rp-hbars">
            {rows.map((d, i) => (
                <div key={i} className="rp-hrow" onClick={() => onClick?.(d)} style={{ cursor: onClick ? 'pointer' : undefined }} title={`${d.label}: ${fmt(d.value)}`}>
                    <span className="rp-hlab">{d.label}{sub && <small>{sub(d)}</small>}</span>
                    <div className="rp-htrack"><i style={{ width: `${Math.max(1.5, (d.value / m) * 100)}%`, background: d.color || color }} /></div>
                    <b className="rp-hval">{fmt(d.value)}</b>
                </div>
            ))}
        </div>
    );
}

/** Biểu đồ đường + vùng */
export function Line({ data, min, max, fmt = (v: number) => String(v), height = 220, color = 'var(--st-primary)' }:
                     { data: Item[]; min?: number; max?: number; fmt?: (v: number) => string; height?: number; color?: string }) {
    const [hover, setHover] = useState<number | null>(null);
    if (!data.length) return <div className="st-empty">Chưa có dữ liệu</div>;
    const W = 480, H = height, pl = 38, pr = 14, pt = 16, pb = 28;
    const vals = data.map((d) => d.value);
    let lo = min ?? Math.min(...vals), hi = max ?? Math.max(...vals);
    if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.12; if (min == null) lo -= pad; if (max == null) hi += pad;
    const x = (i: number) => pl + (data.length === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (data.length - 1));
    const y = (v: number) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
    const area = `${path} L${x(data.length - 1)},${H - pb} L${x(0)},${H - pb} Z`;
    const ticks = [0, 1, 2, 3, 4].map((t) => lo + ((hi - lo) * t) / 4);
    const step = Math.ceil(data.length / 8);
    const gid = 'g' + Math.abs(Math.round(vals.reduce((a, b) => a + b, 0) * 100)) + data.length;
    return (
        <div style={{ position: 'relative' }}>
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} onMouseLeave={() => setHover(null)}>
                <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
                {ticks.map((t, i) => (
                    <g key={i}><line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="var(--st-line)" strokeDasharray="3 4" /><text x={pl - 6} y={y(t) + 4} textAnchor="end" fontSize="10.5" fill="var(--st-muted)">{fmt(Math.round(t * 10) / 10)}</text></g>
                ))}
                <path d={area} fill={`url(#${gid})`} />
                <path d={path} fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
                {data.map((d, i) => (
                    <g key={i} onMouseEnter={() => setHover(i)}>
                        <rect x={x(i) - 14} y={pt} width="28" height={H - pt - pb} fill="transparent" />
                        <circle cx={x(i)} cy={y(d.value)} r={hover === i ? 5.5 : 3.2} fill="var(--st-card)" stroke={color} strokeWidth="2.4" />
                        {i % step === 0 && <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10.5" fill="var(--st-muted)">{d.label}</text>}
                    </g>
                ))}
                {hover != null && (
                    <g>
                        <rect x={Math.min(Math.max(x(hover) - 42, 2), W - 86)} y={Math.max(y(data[hover].value) - 44, 2)} width="84" height="34" rx="9" fill="#0f2742" />
                        <text x={Math.min(Math.max(x(hover), 44), W - 44)} y={Math.max(y(data[hover].value) - 29, 17)} textAnchor="middle" fontSize="10" fill="#9fb4cf">{data[hover].label}</text>
                        <text x={Math.min(Math.max(x(hover), 44), W - 44)} y={Math.max(y(data[hover].value) - 16, 30)} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#fff">{fmt(data[hover].value)}</text>
                    </g>
                )}
            </svg>
        </div>
    );
}

/** Biểu đồ tròn rỗng */
export function Donut({ data, size = 168, center, fmt = (v: number) => v.toLocaleString('vi-VN') }:
                      { data: Item[]; size?: number; center?: { top: string; bottom: string }; fmt?: (v: number) => string }) {
    const total = data.reduce((a, b) => a + b.value, 0);
    const R = 52, C = 2 * Math.PI * R;
    let acc = 0;
    const col = (d: Item, i: number) => d.color || LEVEL_COLORS[d.label] || PALETTE[i % PALETTE.length];
    return (
        <div className="rp-donut">
            <svg width={size} height={size} viewBox="0 0 140 140" role="img">
                <circle cx="70" cy="70" r={R} fill="none" stroke="var(--st-line)" strokeWidth="18" />
                {total > 0 && data.map((d, i) => {
                    const len = (d.value / total) * C;
                    const el = <circle key={i} cx="70" cy="70" r={R} fill="none" stroke={col(d, i)} strokeWidth="18" strokeDasharray={`${Math.max(len - 1.5, 0)} ${C}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)"><title>{`${d.label}: ${fmt(d.value)}`}</title></circle>;
                    acc += len; return el;
                })}
                <text x="70" y="68" textAnchor="middle" fontSize="19" fontWeight="800" fill="var(--st-ink)">{center?.top ?? fmt(total)}</text>
                <text x="70" y="85" textAnchor="middle" fontSize="9.5" fill="var(--st-muted)">{center?.bottom ?? 'Tổng'}</text>
            </svg>
            <ul className="rp-legend">
                {data.map((d, i) => (
                    <li key={i}><i style={{ background: col(d, i) }} /><span>{d.label}</span><b>{fmt(d.value)}</b><small>{total ? Math.round((d.value / total) * 1000) / 10 : 0}%</small></li>
                ))}
            </ul>
        </div>
    );
}

/** Thẻ chỉ số */
export function Kpi({ label, value, sub, color, icon }: { label: string; value: ReactNode; sub?: ReactNode; color?: string; icon?: ReactNode }) {
    return (
        <div className="st-stat rp-kpi" style={{ ['--c' as any]: color || 'var(--st-primary)' }}>
            <small>{label}</small><b>{value}</b>{sub && <span>{sub}</span>}
            {icon && <em className="rp-kicon">{icon}</em>}
        </div>
    );
}

/** Thanh tiến độ nhỏ */
export function Meter({ value, color, warnBelow, label }: { value: number; color?: string; warnBelow?: number; label?: string }) {
    const c = color || (warnBelow != null && value < warnBelow ? 'var(--st-warn)' : 'var(--st-ok)');
    return <div className="rp-meter" title={label}><i style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: c }} /></div>;
}