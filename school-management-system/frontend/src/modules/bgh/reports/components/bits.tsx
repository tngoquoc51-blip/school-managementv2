'use client';

import s from '../bgh.module.css';
import { HK_COLOR, HK_TONE, HL_COLOR, HL_TONE, pc, score, scoreTone } from '../format';
import type { Dist } from '../types';
import { Chip } from '../ui';

export const HlChip = ({ v }: { v: string | null | undefined }) => (v ? <Chip tone={HL_TONE[v] ?? 'mute'}>{v}</Chip> : <span className={s.muted}>—</span>);
export const HkChip = ({ v }: { v: string | null | undefined }) => (v ? <Chip tone={HK_TONE[v] ?? 'mute'}>{v}</Chip> : <span className={s.muted}>—</span>);
export const Score = ({ v }: { v: number | null | undefined }) => <span className={`${s.scoreCell} ${s['sc_' + scoreTone(v)]}`}>{score(v)}</span>;
export const Rank = ({ n }: { n: number | null | undefined }) => (n ? <span className={`${s.rankNo} ${n <= 3 ? s.rankGold : ''}`}>{n}</span> : <span className={s.muted}>—</span>);

/** Thanh xếp chồng nhiều phần (phân bố học lực / hạnh kiểm). */
export function StackBar({ data, kind }: { data: Dist[]; kind: 'hl' | 'hk' }) {
    const col = kind === 'hl' ? HL_COLOR : HK_COLOR;
    const total = data.reduce((a, d) => a + d.count, 0);
    return (
        <div>
            <div className={s.stackBar} role="img" aria-label={data.map((d) => `${d.label} ${d.count}`).join(', ')}>
                {total === 0 ? null : data.filter((d) => d.count > 0).map((d) => <i key={d.label} style={{ width: (d.count / total) * 100 + '%', background: col[d.label] }} title={`${d.label}: ${d.count} (${pc(d.pct)})`} />)}
            </div>
            <div className={s.stackLegend}>{data.map((d) => <span key={d.label}><i className={s.sw} style={{ ['--c' as string]: col[d.label] }} />{d.label}: <b>{d.count}</b> ({pc(d.pct)})</span>)}</div>
        </div>
    );
}

/** Biểu đồ vòng (donut) có số ở giữa. */
export function Donut({ data, kind, centre, sub }: { data: Dist[]; kind: 'hl' | 'hk'; centre: string; sub: string }) {
    const col = kind === 'hl' ? HL_COLOR : HK_COLOR;
    const total = data.reduce((a, d) => a + d.count, 0); const R = 52; const C = 2 * Math.PI * R; let off = 0;
    return (
        <div className={s.donutWrap}>
            <svg className={s.donut} viewBox="0 0 140 140" role="img" aria-label={`Phân bố ${sub}`}>
                <circle className={s.donutBg} cx="70" cy="70" r={R} />
                {total > 0 && data.filter((d) => d.count > 0).map((d) => {
                    const len = (d.count / total) * C; const el = <circle key={d.label} cx="70" cy="70" r={R} fill="none" stroke={col[d.label]} strokeWidth={18} strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 70 70)"><title>{`${d.label}: ${d.count}`}</title></circle>;
                    off += len; return el;
                })}
                <text className={s.donutNum} x="70" y="68" textAnchor="middle">{centre}</text>
                <text className={s.donutSub} x="70" y="82" textAnchor="middle">{sub}</text>
            </svg>
            <ul className={s.legend}>{data.map((d) => <li key={d.label}><i className={s.sw} style={{ ['--c' as string]: col[d.label] }} /><span>{d.label}</span><b>{d.count}</b><em className={s.muted}>{pc(d.pct)}</em></li>)}</ul>
        </div>
    );
}

/** Cột đứng đơn giản. */
export function Columns({ data, fmt }: { data: { label: string; value: number }[]; fmt?: (v: number) => string }) {
    const max = Math.max(1, ...data.map((d) => d.value));
    return (
        <div className={s.colChart} role="img" aria-label="Biểu đồ cột">
            {data.map((d) => <div className={s.colItem} key={d.label}><b>{fmt ? fmt(d.value) : d.value}</b><i style={{ height: `${Math.max(2, (d.value / max) * 100)}%` }} /><span>{d.label}</span></div>)}
        </div>
    );
}

/** Đường xu hướng nhiều năm (ĐTB). */
export function TrendLine({ pts }: { pts: { label: string; value: number | null }[] }) {
    const v = pts.filter((p) => p.value !== null) as { label: string; value: number }[];
    if (v.length < 1) return <div className={s.muted}>Chưa có dữ liệu nhiều năm.</div>;
    const W = 420; const H = 150; const pad = 30; const lo = Math.min(...v.map((p) => p.value)) - 0.3; const hi = Math.max(...v.map((p) => p.value)) + 0.3;
    const x = (i: number) => (v.length === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (v.length - 1)); const y = (t: number) => H - 28 - ((t - lo) / (hi - lo || 1)) * (H - 56);
    return (
        <svg className={s.lineSvg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Xu hướng điểm trung bình theo năm học">
            <line className={s.grid} x1={pad} x2={W - pad} y1={H - 28} y2={H - 28} />
            {v.length > 1 && <polyline className={s.lineFill} points={v.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />}
            {v.map((p, i) => <g key={p.label}><circle className={s.dot} cx={x(i)} cy={y(p.value)} r={5} /><text className={s.axis} x={x(i)} y={y(p.value) - 10} textAnchor="middle" fontWeight={700}>{score(p.value)}</text><text className={s.axis} x={x(i)} y={H - 10} textAnchor="middle">{p.label}</text></g>)}
        </svg>
    );
}

export function Initials({ name }: { name: string }) {
    const p = name.trim().split(/\s+/); return <span className={s.avatar} aria-hidden="true">{(p[p.length - 1] || '?').charAt(0).toUpperCase()}</span>;
}