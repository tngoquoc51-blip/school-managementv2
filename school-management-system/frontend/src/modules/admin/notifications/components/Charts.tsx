'use client';

import s from '../notices.module.css';

/** Biểu đồ tròn dạng vòng, không dùng thư viện ngoài. */
export function Donut({ data, size = 150, center, sub }: { data: { label: string; value: number; color: string }[]; size?: number; center?: string; sub?: string }) {
    const total = data.reduce((a, d) => a + d.value, 0);
    const r = 52, c = 2 * Math.PI * r;
    let offset = 0;
    return (
        <div className={s.donutWrap}>
            <svg width={size} height={size} viewBox="0 0 140 140" role="img" aria-label="Biểu đồ phân bố">
                <circle cx="70" cy="70" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="18" />
                {total > 0 && data.filter((d) => d.value > 0).map((d) => {
                    const len = (d.value / total) * c;
                    const el = <circle key={d.label} cx="70" cy="70" r={r} fill="none" stroke={d.color} strokeWidth="18" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />;
                    offset += len;
                    return el;
                })}
                <text x="70" y="68" textAnchor="middle" className={s.donutNum}>{center ?? total}</text>
                {sub && <text x="70" y="88" textAnchor="middle" className={s.donutSub}>{sub}</text>}
            </svg>
            <ul className={s.legend}>
                {data.map((d) => <li key={d.label}><i style={{ background: d.color }} />{d.label}<b>{d.value.toLocaleString('vi-VN')}</b></li>)}
            </ul>
        </div>
    );
}

/** Cột theo ngày (14 ngày gần nhất). */
export function MiniBars({ data }: { data: { date: string; count: number }[] }) {
    const max = Math.max(1, ...data.map((d) => d.count));
    return (
        <div className={s.miniBars} role="img" aria-label="Số thông báo gửi theo ngày">
            {data.map((d) => (
                <div key={d.date} className={s.miniBar} title={`${d.date.split('-').reverse().slice(0, 2).join('/')}: ${d.count} thông báo`}>
                    <i style={{ height: `${Math.max(d.count ? 8 : 3, (d.count / max) * 100)}%`, opacity: d.count ? 1 : 0.35 }} />
                    <span>{d.date.slice(8)}</span>
                </div>
            ))}
        </div>
    );
}

export function RateBar({ value, color = 'var(--primary)' }: { value: number; color?: string }) {
    return <div className={s.rate}><i style={{ width: `${Math.min(100, value)}%`, background: color }} /></div>;
}