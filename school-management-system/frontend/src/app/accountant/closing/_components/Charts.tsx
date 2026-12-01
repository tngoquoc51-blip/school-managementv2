'use client';
import React from 'react';
import { vnd, vndShort } from '../_lib/cs';

export function MethodBars({ items }: { items: { label: string; amount: number; count: number }[] }) {
    const max = Math.max(1, ...items.map((i) => i.amount)); const tot = items.reduce((a, b) => a + b.amount, 0) || 1;
    const col = ['#0369a1', '#0891b2', '#7c3aed', '#f59e0b'];
    if (!items.length) return <p className="pd-muted">Chưa có thu trong kỳ.</p>;
    return (
        <ul className="cs-bars">{items.map((i, k) => (
            <li key={i.label}><span className="l">{i.label}<small>{i.count} phiếu · {((i.amount / tot) * 100).toFixed(1)}%</small></span>
                <span className="t"><span style={{ width: `${(i.amount / max) * 100}%`, background: col[k % col.length] }} /></span><b>{vndShort(i.amount)}</b></li>))}</ul>
    );
}

export function DailyChart({ data }: { data: { date: string; amount: number; count: number }[] }) {
    if (!data.length) return <p className="pd-muted">Chưa có thu trong kỳ.</p>;
    const max = Math.max(1, ...data.map((d) => d.amount));
    return (
        <div className="cs-cols" role="img" aria-label="Thu theo ngày">
            {data.map((d) => (
                <div key={d.date} className="c" title={`${d.date.split('-').reverse().join('/')}: ${vnd(d.amount)} (${d.count} phiếu)`}><span style={{ height: `${Math.max(3, (d.amount / max) * 100)}%` }} /><small>{d.date.slice(8)}</small></div>))}
        </div>
    );
}

/** Cầu nối công nợ: Đầu kỳ + Phát sinh − Thu − Điều chỉnh = Cuối kỳ. */
export function Bridge({ r }: { r: any }) {
    const rows: [string, number, string][] = [['Công nợ đầu kỳ', r.opening, ''], ['+ Phát sinh phải thu (hóa đơn lập trong kỳ)', r.issued, 'plus'], ['− Đã thu trong kỳ', -r.collected, 'minus']];
    if (r.adjust_cash) rows.push(['± Điều chỉnh thu', -r.adjust_cash, r.adjust_cash < 0 ? 'plus' : 'minus']);
    if (r.write_off) rows.push(['− Xóa nợ', -r.write_off, 'minus']);
    return (
        <div className="cs-bridge">
            {rows.map(([l, v, c]) => <div key={l} className={`row ${c}`}><span>{l}</span><b>{v < 0 ? '−' : ''}{vnd(Math.abs(v))}</b></div>)}
            <div className="row total"><span>Công nợ cuối kỳ</span><b>{vnd(r.closing)}</b></div>
        </div>
    );
}