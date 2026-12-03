'use client';

import { vnd } from './lib';

const short = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

/** Biểu đồ cột 12 tháng: học phí đã nộp và tiền nạp ví. Vẽ bằng SVG, không cần thư viện. */
export function MonthChart({ data }: { data: { month: string; fee: number; topup: number }[] }) {
    const max = Math.max(1, ...data.flatMap((d) => [d.fee, d.topup]));
    const W = 720, H = 220, pad = { l: 44, r: 8, t: 12, b: 28 };
    const bw = (W - pad.l - pad.r) / data.length;
    const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
    const ticks = [0, 0.5, 1].map((t) => t * max);
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="lg-chart" role="img" aria-label="Biểu đồ giao dịch 12 tháng gần nhất">
            {ticks.map((t, i) => (<g key={i}><line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" /><text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="ax">{short(t)}</text></g>))}
            {data.map((d, i) => {
                const x = pad.l + i * bw;
                return (
                    <g key={d.month}>
                        <rect x={x + bw * 0.14} y={y(d.fee)} width={bw * 0.34} height={Math.max(0, H - pad.b - y(d.fee))} rx={3} className="fee"><title>{`${d.month}: học phí đã nộp ${vnd(d.fee)}`}</title></rect>
                        <rect x={x + bw * 0.52} y={y(d.topup)} width={bw * 0.34} height={Math.max(0, H - pad.b - y(d.topup))} rx={3} className="top"><title>{`${d.month}: nạp ví ${vnd(d.topup)}`}</title></rect>
                        <text x={x + bw / 2} y={H - 8} textAnchor="middle" className="ax">{i === 0 || d.month.startsWith('01') ? d.month : d.month.slice(0, 2)}</text>
                    </g>
                );
            })}
        </svg>
    );
}

export function MethodBars({ data }: { data: { method: string; amount: number }[] }) {
    const total = data.reduce((s, d) => s + d.amount, 0) || 1;
    if (data.length === 0) return <p className="lg-mu">Chưa có giao dịch thành công.</p>;
    return (
        <ul className="lg-methods">
            {data.map((d, i) => (
                <li key={d.method}><span>{d.method}</span><div className="lg-bar"><i style={{ width: `${(d.amount / total) * 100}%`, opacity: 1 - i * 0.12 }} /></div><b>{Math.round((d.amount / total) * 100)}%</b><em>{vnd(d.amount)}</em></li>
            ))}
        </ul>
    );
}