'use client';
import { useState } from 'react';
import { fmtCompact, GROUP_COLORS, GROUP_LABELS } from './constants';

type Row = { bucket: string; payment: number; ledger: number; dispute: number; recon: number; system: number; money: number };
const KEYS = ['payment', 'ledger', 'dispute', 'recon', 'system'] as const;

const lbl = (b: string, daily: boolean) => (daily ? `${b.slice(8)}/${b.slice(5, 7)}` : `T${b.slice(5, 7)}/${b.slice(2, 4)}`);

export function StackedTrend({ data, daily }: { data: Row[]; daily: boolean }) {
    const [h, setH] = useState<number | null>(null);
    const max = Math.max(1, ...data.map((d) => KEYS.reduce((a, k) => a + d[k], 0)));
    const step = Math.ceil(data.length / 10);
    return (
        <div>
            <div className="au-stackbar" role="img" aria-label="Số hoạt động theo thời gian">
                {data.map((d, i) => {
                    const total = KEYS.reduce((a, k) => a + d[k], 0);
                    return (
                        <div key={d.bucket} className="col" style={{ opacity: h === null || h === i ? 1 : 0.55 }} onMouseEnter={() => setH(i)} onMouseLeave={() => setH(null)}>
                            {KEYS.map((k) => d[k] > 0 && <div key={k} className="seg" style={{ height: `${(d[k] / max) * 100}%`, background: GROUP_COLORS[k] }} title={`${GROUP_LABELS[k]}: ${d[k]}`} />)}
                            {total === 0 && <div className="seg" style={{ height: 2, background: '#e3eaf1' }} />}
                        </div>
                    );
                })}
            </div>
            <div className="au-axis">{data.map((d, i) => <span key={d.bucket}>{i % step === 0 ? lbl(d.bucket, daily) : ''}</span>)}</div>
            <div className="au-legend" style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12, color: 'var(--muted)', marginTop: 10 }}>
                {KEYS.map((k) => <span key={k}><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, marginRight: 6, background: GROUP_COLORS[k] }} />{GROUP_LABELS[k]}</span>)}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--muted)', minHeight: 20, marginTop: 6 }}>
                {h !== null
                    ? <>{lbl(data[h].bucket, daily)}: <b style={{ color: 'var(--text)' }}>{KEYS.reduce((a, k) => a + data[h][k], 0)}</b> hoạt động · đã thu <b style={{ color: 'var(--text)' }}>{fmtCompact(data[h].money)}</b></>
                    : 'Rê chuột vào cột để xem chi tiết'}
            </p>
        </div>
    );
}

const DOW = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
export function Heatmap({ matrix, offStart, offEnd }: { matrix: number[][]; offStart: number; offEnd: number }) {
    const [tip, setTip] = useState('');
    const max = Math.max(1, ...matrix.flat());
    return (
        <div>
            <div className="au-heat">
                <span />{Array.from({ length: 24 }).map((_, h) => <span key={h} className="h" style={{ color: h < offStart || h >= offEnd ? '#c42b45' : undefined }}>{h % 3 === 0 ? h : ''}</span>)}
                {matrix.map((row, d) => (
                    <span key={d} style={{ display: 'contents' }}>
            <span style={{ fontWeight: 600 }}>{DOW[d]}</span>
                        {row.map((n, h) => (
                            <span key={h} className="c" onMouseEnter={() => setTip(`${DOW[d]} lúc ${h}h: ${n} hoạt động`)} onMouseLeave={() => setTip('')}
                                  style={{ background: n === 0 ? '#edf2f7' : h < offStart || h >= offEnd ? `rgba(196,43,69,${0.25 + (n / max) * 0.75})` : `rgba(11,107,176,${0.18 + (n / max) * 0.82})` }} />
                        ))}
          </span>
                ))}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--muted)', minHeight: 20, marginTop: 8 }}>{tip || 'Ô đỏ là hoạt động ngoài giờ làm việc. Rê chuột để xem số lượng.'}</p>
        </div>
    );
}