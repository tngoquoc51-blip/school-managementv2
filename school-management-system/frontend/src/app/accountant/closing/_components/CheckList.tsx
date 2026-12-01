'use client';
import Link from 'next/link';
import React from 'react';
import { SEV, vnd } from '../_lib/cs';

export function CheckList({ checks }: { checks: any[] }) {
    const order = { fail: 0, pass: 1 } as any; const sev = { block: 0, warn: 1, info: 2 } as any;
    const rows = [...checks].sort((a, b) => order[a.status] - order[b.status] || sev[a.severity] - sev[b.severity]);
    return (
        <ul className="cs-checks">
            {rows.map((c) => {
                const bad = c.status === 'fail'; const tone = !bad ? 'ok' : c.severity === 'block' ? 'err' : 'warn';
                return (
                    <li key={c.key} className={tone}>
                        <span className="ic" aria-hidden>{!bad ? '✓' : c.severity === 'block' ? '×' : '!'}</span>
                        <div><b>{c.label}</b><p>{c.detail}</p>{bad && c.amount ? <small>Giá trị liên quan: {vnd(c.amount)}</small> : null}</div>
                        <div className="r">{bad ? <span className={`pd-chip ${SEV[c.severity].tone}`}>{SEV[c.severity].label}</span> : <span className="pd-chip ok">Đạt</span>}{bad && c.href && <Link className="pd-btn ghost sm" href={c.href}>Xử lý</Link>}</div>
                    </li>
                );
            })}
        </ul>
    );
}