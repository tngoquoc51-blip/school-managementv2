// Đặt tại: frontend/src/modules/accountant/reports/views/StudentDrawer.tsx
'use client';
import { useEffect, useState } from 'react';
import { Filters, rp, errMsg } from '../api';
import { METHOD, PAY_STATUS, TERM, dmy, dmyHm, vnd } from '../format';
import { Badge, Skeleton } from '../ui';

export default function StudentDrawer({ id, f, onClose, notify }: { id: number; f: Filters; onClose: () => void; notify: (t: 'ok' | 'err' | 'info', s: string) => void }) {
    const [d, setD] = useState<any>(null);
    useEffect(() => { rp.student(id, f).then(setD).catch((e) => { notify('err', errMsg(e)); onClose(); }); }, [id]); // eslint-disable-line
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
    return (
        <>
            <div className="rp-drawer-bg" onClick={onClose} />
            <aside className="rp-drawer" role="dialog" aria-label="Hồ sơ thu chi học sinh">
                <div className="rp-drawer-h">
                    <div>
                        <h3>{d?.student.full_name ?? 'Đang tải…'}</h3>
                        {d && <div style={{ opacity: .85, marginTop: 4 }}>{d.student.code} · Lớp {d.student.class_name ?? '—'} · GVCN: {d.student.teacher ?? '—'}</div>}
                    </div>
                    <button className="rp-x" onClick={onClose}>×</button>
                </div>
                <div className="rp-drawer-b">
                    {!d ? <Skeleton rows={5} /> : (
                        <>
                            <div className="rp-grid-kpi" style={{ margin: 0 }}>
                                <div className="rp-kpi"><div><div className="rp-kpi-lbl">Phải thu</div><div className="rp-kpi-val">{vnd(d.totals.billed)}</div></div></div>
                                <div className="rp-kpi green"><div><div className="rp-kpi-lbl">Đã nộp</div><div className="rp-kpi-val">{vnd(d.totals.paid)}</div></div></div>
                                <div className="rp-kpi red"><div><div className="rp-kpi-lbl">Còn nợ</div><div className="rp-kpi-val">{vnd(d.totals.outstanding)}</div></div></div>
                            </div>
                            {d.invoices.map((i: any) => (
                                <div className="rp-inv" key={i.id}>
                                    <div className="rp-inv-h">
                                        <div><b>{i.code}</b> · {TERM[i.term] ?? i.term}<div className="rp-sub">{i.title} · Hạn {dmy(i.due_date)}</div></div>
                                        <Badge c={i.outstanding === 0 ? 'ok' : i.paid > 0 ? 'warn' : 'bad'}>{i.outstanding === 0 ? 'Đã đủ' : `Nợ ${vnd(i.outstanding)}`}</Badge>
                                    </div>
                                    {i.lines.map((l: any) => <div className="rp-line" key={l.id}><span>{l.description}</span><b>{vnd(l.amount)}</b></div>)}
                                    {i.discount > 0 && <div className="rp-line"><span>Miễn giảm</span><b>-{vnd(i.discount)}</b></div>}
                                </div>
                            ))}
                            <div className="rp-inv">
                                <b>Lịch sử nộp tiền</b>
                                {d.payments.length === 0 && <div className="rp-sub" style={{ marginTop: 6 }}>Chưa có phiếu thu</div>}
                                {d.payments.map((p: any) => (
                                    <div className="rp-line" key={p.id}>
                                        <span>{p.receipt_code} · {dmyHm(p.paid_at)} · {METHOD[p.method] ?? p.method ?? '—'}</span>
                                        <span><b>{vnd(p.amount)}</b> <Badge c={PAY_STATUS[p.status]?.c ?? 'mute'}>{PAY_STATUS[p.status]?.l ?? p.status}</Badge></span>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </div>
            </aside>
        </>
    );
}