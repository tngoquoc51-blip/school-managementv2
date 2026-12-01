'use client';

import s from '@/modules/accountant/dashboard/acc.module.css';
import { monthLabel, short } from './format';

/** Cột đôi: tổng thu nhập (nhạt) và thực lĩnh (đậm) theo từng tháng. */
export function PayChart({ data }: { data: { month: string; gross: number; net: number }[] }) {
    const W = 640, H = 230, L = 58, B = 28, T = 14, R = 10;
    const max = Math.max(1, ...data.map((d) => d.gross));
    const step = (W - L - R) / Math.max(1, data.length), bw = Math.min(22, step * 0.34);
    const y = (v: number) => T + (H - T - B) * (1 - v / max);
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className={s.chart} role="img" aria-label="Biểu đồ tổng thu nhập và thực lĩnh theo tháng">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(max * t)} y2={y(max * t)} className={s.grid} /><text x={L - 6} y={y(max * t) + 4} textAnchor="end" className={s.axis}>{short(max * t)}</text></g>)}
            {data.map((d, i) => {
                const cx = L + step * i + step / 2;
                return (
                    <g key={d.month}>
                        <rect x={cx - bw - 1} y={y(d.gross)} width={bw} height={Math.max(0, H - B - y(d.gross))} rx={4} fill="#9fd3ee"><title>{`${monthLabel(d.month)}: tổng thu nhập ${short(d.gross)}đ`}</title></rect>
                        <rect x={cx + 1} y={y(d.net)} width={bw} height={Math.max(0, H - B - y(d.net))} rx={4} className={s.barFill}><title>{`${monthLabel(d.month)}: thực lĩnh ${short(d.net)}đ`}</title></rect>
                        <text x={cx} y={H - 9} textAnchor="middle" className={s.axis}>{monthLabel(d.month)}</text>
                    </g>
                );
            })}
        </svg>
    );
}