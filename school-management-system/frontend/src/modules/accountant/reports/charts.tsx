// Đặt tại: frontend/src/modules/accountant/reports/charts.tsx
'use client';
import { compact, monthLabel, PALETTE } from './format';

export function BarChart({ data, height = 220 }: { data: { label: string; value: number }[]; height?: number }) {
    if (!data.length) return <div className="rp-empty">Chưa có dữ liệu</div>;
    const W = 640, P = { l: 48, r: 12, t: 12, b: 28 };
    const max = Math.max(...data.map((d) => d.value), 1);
    const bw = (W - P.l - P.r) / data.length;
    return (
        <svg viewBox={`0 0 ${W} ${height}`} className="rp-svg" role="img" aria-label="Biểu đồ cột">
            {[0, 0.5, 1].map((t) => {
                const y = P.t + (height - P.t - P.b) * (1 - t);
                return <g key={t}><line x1={P.l} x2={W - P.r} y1={y} y2={y} className="rp-grid" /><text x={P.l - 6} y={y + 4} textAnchor="end" className="rp-axis">{compact(max * t)}</text></g>;
            })}
            {data.map((d, i) => {
                const h = ((height - P.t - P.b) * d.value) / max, w = Math.min(bw * 0.64, 70), x = P.l + i * bw + (bw - w) / 2, y = height - P.b - h;
                return <g key={i}><rect x={x} y={y} width={w} height={Math.max(h, 1)} rx={6} className="rp-bar"><title>{d.label}: {compact(d.value)}</title></rect>
                    {data.length <= 14 && <text x={x + w / 2} y={height - 10} textAnchor="middle" className="rp-axis">{d.label}</text>}</g>;
            })}
        </svg>
    );
}

export function Donut({ data, total }: { data: { label: string; value: number }[]; total?: string }) {
    const sum = data.reduce((s, d) => s + d.value, 0);
    if (!sum) return <div className="rp-empty">Chưa có dữ liệu</div>;
    let acc = 0; const R = 54, C = 2 * Math.PI * R;
    return (
        <div className="rp-donut">
            <svg viewBox="0 0 140 140" width={150} height={150}>
                <circle cx="70" cy="70" r={R} fill="none" stroke="#e2e8f0" strokeWidth="20" />
                {data.map((d, i) => {
                    const len = (d.value / sum) * C, el = <circle key={i} cx="70" cy="70" r={R} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="20"
                                                                  strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)"><title>{d.label}</title></circle>;
                    acc += len; return el;
                })}
                <text x="70" y="66" textAnchor="middle" className="rp-donut-t">{total ?? compact(sum)}</text>
                <text x="70" y="82" textAnchor="middle" className="rp-axis">Tổng</text>
            </svg>
            <ul className="rp-legend">{data.map((d, i) => (
                <li key={i}><i style={{ background: PALETTE[i % PALETTE.length] }} />{d.label}<b>{((d.value / sum) * 100).toFixed(0)}%</b></li>))}</ul>
        </div>
    );
}

export function FlowChart({ rows, height = 260 }: { rows: { month: string; income: number; expense: number }[]; height?: number }) {
    if (!rows.length) return <div className="rp-empty">Chưa có dữ liệu</div>;
    const W = 720, P = { l: 52, r: 12, t: 14, b: 28 };
    const max = Math.max(...rows.flatMap((r) => [r.income, r.expense]), 1);
    const g = (W - P.l - P.r) / rows.length;
    return (
        <svg viewBox={`0 0 ${W} ${height}`} className="rp-svg" role="img" aria-label="Biểu đồ thu chi">
            {[0, 0.5, 1].map((t) => { const y = P.t + (height - P.t - P.b) * (1 - t);
                return <g key={t}><line x1={P.l} x2={W - P.r} y1={y} y2={y} className="rp-grid" /><text x={P.l - 6} y={y + 4} textAnchor="end" className="rp-axis">{compact(max * t)}</text></g>; })}
            {rows.map((r, i) => { const x = P.l + i * g, h1 = ((height - P.t - P.b) * r.income) / max, h2 = ((height - P.t - P.b) * r.expense) / max;
                return <g key={i}>
                    <rect x={x + g * 0.12} y={height - P.b - h1} width={g * 0.36} height={Math.max(h1, 1)} rx={3} fill="#10b981"><title>Thu {monthLabel(r.month)}: {compact(r.income)}</title></rect>
                    <rect x={x + g * 0.52} y={height - P.b - h2} width={g * 0.36} height={Math.max(h2, 1)} rx={3} fill="#f43f5e"><title>Chi {monthLabel(r.month)}: {compact(r.expense)}</title></rect>
                    {rows.length <= 16 && <text x={x + g / 2} y={height - 10} textAnchor="middle" className="rp-axis">{monthLabel(r.month)}</text>}
                </g>; })}
        </svg>
    );
}