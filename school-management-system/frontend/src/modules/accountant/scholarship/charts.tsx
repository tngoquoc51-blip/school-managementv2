'use client';
import { useState } from 'react';
import { fmtCompact } from './constants';

export function MonthBars({ data }: { data: { month: string; n: number; total: number }[] }) {
    const [h, setH] = useState<number | null>(null);
    const max = Math.max(1, ...data.map((d) => d.total));
    return (
        <div>
            <div className="sc-monthbars" role="img" aria-label="Số tiền đã chi theo tháng">
                {data.map((d, i) => (
                    <div key={d.month} className="col" onMouseEnter={() => setH(i)} onMouseLeave={() => setH(null)} title={`${d.month}: ${d.total.toLocaleString('vi-VN')}đ`}>
                        <div className="bar" style={{ height: `${(d.total / max) * 100}%`, opacity: h === null || h === i ? 1 : 0.55 }} />
                    </div>
                ))}
            </div>
            <div className="sc-axis" style={{ display: 'flex', gap: 8, fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
                {data.map((d, i) => <span key={d.month} style={{ flex: 1, textAlign: 'center' }}>{i % 2 === 0 ? `T${d.month.slice(5)}` : ''}</span>)}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--muted)', minHeight: 20, marginTop: 6 }}>
                {h !== null ? <>T{data[h].month.slice(5)}/{data[h].month.slice(0, 4)}: <b style={{ color: 'var(--text)' }}>{fmtCompact(data[h].total)}đ</b> · {data[h].n} khoản chi</> : 'Rê chuột vào cột để xem số tiền đã chi từng tháng'}
            </p>
        </div>
    );
}