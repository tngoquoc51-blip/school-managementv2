'use client';
import { useEffect, useState } from 'react';
import { auditService, errMsg } from './auditService';
import { fmtDT, fmtMoney } from './constants';
import { SevDot } from './parts';
import type { RiskCheck, TabProps } from './types';
import { Badge, Empty, Icon, Skel, useUI } from './ui';

export default function RiskTab({ meta, days, tick, goTab, openEvent, refresh }: TabProps) {
    const { toast } = useUI();
    const [d, setD] = useState<{ generated_at: string; checks: RiskCheck[]; totals: Record<string, number>; issues: number } | null>(null);
    const [open, setOpen] = useState<Record<string, boolean>>({});
    const [busy, setBusy] = useState(false);
    const s = meta.settings;

    const load = () => { setBusy(true); auditService.anomalies({ days }).then(setD).catch((e) => toast('error', 'Không chạy được kiểm tra', errMsg(e))).finally(() => setBusy(false)); };
    useEffect(() => { setD(null); load(); }, [days, tick]);

    const FILTER: Record<string, Record<string, string>> = {
        big_amount: { action: 'payment.confirm', min_amount: String(s.big_amount) }, off_hours: { off_hours: '1' },
        rejected_void: { category: 'payment', severity: 'warning,critical' }, pending_stale: { action: 'payment.pending' },
        waiver_full: { category: 'waiver' }, dispute_open: { category: 'dispute' }, burst: { category: 'payment' }, unreconciled: { category: 'payment', action: 'payment.confirm' },
    };

    if (!d) return <div className="au-risk">{Array.from({ length: 6 }).map((_, i) => <Skel key={i} h={200} />)}</div>;
    const tot = d.totals;

    return (
        <div className="au-stack">
            <section className="au-card"><div className="au-card-b" style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 260 }}>
                    <h3 style={{ fontSize: 16 }}>Phát hiện bất thường</h3>
                    <p style={{ color: 'var(--muted)', marginTop: 4 }}>10 phép kiểm tra chạy trực tiếp trên dữ liệu giao dịch thật · cập nhật lúc {fmtDT(d.generated_at)}</p>
                </div>
                <Badge tone="bad">{tot.critical} nghiêm trọng</Badge><Badge tone="warn">{tot.warning} cảnh báo</Badge><Badge tone="info">{tot.notice} lưu ý</Badge>
                <button className="au-btn" disabled={busy} onClick={() => { load(); refresh(); }}><Icon n="refresh" />{busy ? 'Đang kiểm tra…' : 'Kiểm tra lại'}</button>
            </div></section>

            <div className="au-risk">
                {[...d.checks].sort((a, b) => Number(b.count > 0) - Number(a.count > 0) || ['critical', 'warning', 'notice', 'info'].indexOf(a.severity) - ['critical', 'warning', 'notice', 'info'].indexOf(b.severity)).map((c) => {
                    const zero = c.count === 0; const show = open[c.key] ? c.items : c.items.slice(0, 4);
                    return (
                        <article key={c.key} className={`au-risk-card ${zero ? 'zero' : c.severity}`}>
                            <header>
                                {zero ? <Icon n="ok" className="" /> : <SevDot s={c.severity} />}
                                <div><b>{c.title}</b><small>{c.description}</small></div>
                                <span className="au-risk-n" style={{ color: zero ? 'var(--ok)' : `var(--s${['info', 'notice', 'warning', 'critical'].indexOf(c.severity) + 1})` }}>{c.count}</span>
                            </header>
                            {zero ? <p style={{ padding: '0 16px 16px', color: 'var(--ok)', fontWeight: 600 }}>Không phát hiện trường hợp nào</p> : (
                                <>
                                    <div className="au-list" style={{ borderTop: '1px solid var(--line-2)' }}>
                                        {show.map((it, i) => (
                                            <div key={i} className="au-item click" onClick={() => (it.uid ? openEvent(it.uid) : it.entity_code ? goTab('events', { entity_code: it.entity_code }) : undefined)}>
                                                <div className="grow"><span style={{ fontWeight: 600 }}>{it.label}</span><small>{it.detail}{it.at ? ` · ${fmtDT(it.at)}` : ''}{it.actor ? ` · ${it.actor}` : ''}</small></div>
                                                {it.amount != null && <span className="au-money">{fmtMoney(it.amount)}</span>}
                                            </div>))}
                                    </div>
                                    <div style={{ padding: '10px 14px', display: 'flex', gap: 8, borderTop: '1px solid var(--line-2)' }}>
                                        {c.items.length > 4 && <button className="au-btn sm ghost" onClick={() => setOpen((o) => ({ ...o, [c.key]: !o[c.key] }))}>{open[c.key] ? 'Thu gọn' : `Xem ${c.items.length - 4} dòng nữa`}</button>}
                                        {FILTER[c.key] && <button className="au-btn sm" style={{ marginLeft: 'auto' }} onClick={() => goTab('events', FILTER[c.key])}>Xem trong nhật ký</button>}
                                    </div>
                                </>)}
                        </article>);
                })}
            </div>
            {!d.checks.length && <Empty text="Không có dữ liệu kiểm tra" />}
        </div>
    );
}