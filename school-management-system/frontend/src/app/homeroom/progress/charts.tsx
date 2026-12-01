'use client';

/** Biểu đồ đường SVG đơn giản (không cần thư viện). series: nhiều đường, null = không có dữ liệu */
export function LineChart({ labels, series, min = 0, max = 10 }: { labels: string[]; series: { name: string; color: string; points: (number | null)[] }[]; min?: number; max?: number }) {
    const W = 620, H = 220, pl = 34, pr = 14, pt = 14, pb = 34;
    const iw = W - pl - pr, ih = H - pt - pb;
    const x = (i: number) => pl + (labels.length <= 1 ? iw / 2 : (iw / (labels.length - 1)) * i);
    const y = (v: number) => pt + ih - ((v - min) / (max - min)) * ih;
    const ticks = [min, (min + max) / 2, max];
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className="pt-line" role="img" aria-label="Biểu đồ điểm trung bình qua các kỳ">
            {ticks.map((t) => <g key={t}><line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="#e3e9f2" /><text x={pl - 6} y={y(t) + 4} textAnchor="end">{t}</text></g>)}
            {labels.map((l, i) => <text key={l + i} x={x(i)} y={H - 10} textAnchor="middle">{l}</text>)}
            {series.map((s) => {
                const pts = s.points.map((v, i) => (v === null ? null : [x(i), y(v)] as [number, number]));
                const path = pts.filter(Boolean).map((p, i) => `${i ? 'L' : 'M'}${p![0]},${p![1]}`).join(' ');
                return (
                    <g key={s.name}>
                        <path d={path} fill="none" stroke={s.color} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
                        {pts.map((p, i) => p && (
                            <g key={i}><circle cx={p[0]} cy={p[1]} r={4.5} fill="#fff" stroke={s.color} strokeWidth={2.4} /><title>{`${s.name} – ${labels[i]}: ${s.points[i]}`}</title>
                                <text x={p[0]} y={p[1] - 10} textAnchor="middle" style={{ fontWeight: 700, fill: s.color }}>{s.points[i]?.toString().replace('.', ',')}</text></g>
                        ))}
                    </g>
                );
            })}
        </svg>
    );
}