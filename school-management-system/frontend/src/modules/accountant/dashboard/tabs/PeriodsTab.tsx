'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { PERIOD_STATUS, TERM, fmtD, fmtDT, pct, rateTone, vnd } from '../format';
import type { PeriodRow } from '../types';
import { Bar, Card, Chip, Empty, ErrorBox, Field, Icon, Modal, Skeleton, useAsync, useToast } from '../ui';

export default function PeriodsTab() {
    const acc = useAcc(); const toast = useToast(); const st = useAsync<PeriodRow[]>();
    const [ext, setExt] = useState<PeriodRow | null>(null); const [open, setOpen] = useState<number | null>(null);
    const load = () => st.run(() => accApi.periods(acc.yearId));
    useEffect(() => { load(); }, [acc.yearId, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { const v = acc.tabFilter?.tab === 'periods' ? Number(acc.tabFilter.value) : 0; if (v) setOpen(v); }, [acc.tabFilter]);
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    if (!st.data) return <Skeleton h={360} />;
    const target = Number(acc.lk.settings.target_rate) || 95;
    if (st.data.length === 0) return <Card><Empty icon="calendar" title="Năm học này chưa có đợt thu" /></Card>;
    return (
        <div className={s.stack}>
            <div className={s.grid3}>{st.data.map((p) => (
                <section key={p.id} className={`${s.card} ${s.period} ${open === p.id ? s.periodOn : ''}`}>
                    <header className={s.cardHead}><div><h3>{p.name}</h3><p>{TERM[p.term] ?? p.term} · {p.grade ? 'Khối ' + p.grade : 'Toàn trường'}</p></div><Chip tone={PERIOD_STATUS[p.status]?.tone ?? 'mute'}>{PERIOD_STATUS[p.status]?.label ?? p.status}</Chip></header>
                    <div className={s.cardBody}>
                        <div className={s.bigRate}><b>{pct(p.rate)}</b><span>đã thu · mục tiêu {target}%</span></div>
                        <Bar value={p.rate} tone={rateTone(p.rate, target)} target={target} />
                        <div className={s.kv}><span>Phải thu</span><b>{vnd(p.expected)}</b><span>Đã thu</span><b className={s.pos}>{vnd(p.collected)}</b><span>Còn nợ</span><b className={s.neg}>{vnd(p.balance)}</b><span>Hóa đơn đủ</span><b>{p.paid_inv}/{p.invoices}</b><span>Mở – Hạn</span><b>{fmtD(p.open_date)} – {fmtD(p.due_date)}</b></div>
                        {p.status === 'open' && <div className={p.days_left < 0 ? s.errLine : s.infoLine}>{p.days_left < 0 ? `Đã quá hạn ${-p.days_left} ngày` : `Còn ${p.days_left} ngày đến hạn`}</div>}
                        <button className={s.link} onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? 'Thu gọn' : 'Xem khoản thu & nhật ký'}</button>
                        {open === p.id && (
                            <div className={s.stack}>
                                <h4 className={s.h4}>Các khoản trong đợt</h4>
                                {p.items.map((i) => <div key={i.name} className={s.rowLine}><span>{i.name}</span><b>{vnd(i.amount)}</b></div>)}
                                {p.log.length > 0 && <><h4 className={s.h4}>Nhật ký đợt thu</h4>{p.log.map((l, i) => <div key={i} className={s.quote}><p>{l.detail}</p><small>{fmtDT(l.created_at)} · {l.actor}</small></div>)}</>}
                            </div>
                        )}
                        <div className={s.btnRow}>
                            <button className={s.btn} onClick={() => acc.goTab('debts', '')}><Icon name="list" size={15} /> Công nợ</button>
                            {acc.me.can_write && p.status === 'open' && <button className={`${s.btn} ${s.primary}`} onClick={() => setExt(p)}><Icon name="calendar" size={15} /> Gia hạn</button>}
                        </div>
                    </div>
                </section>))}
            </div>
            {ext && <ExtendDialog p={ext} onClose={() => setExt(null)} onDone={() => { setExt(null); acc.reloadAll(); toast('ok', 'Đã gia hạn đợt thu'); }} />}
        </div>
    );
}

function ExtendDialog({ p, onClose, onDone }: { p: PeriodRow; onClose: () => void; onDone: () => void }) {
    const [d, setD] = useState(() => { const x = new Date(Math.max(Date.now(), new Date(p.due_date).getTime())); x.setDate(x.getDate() + 14); return x.toISOString().slice(0, 10); });
    const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { setBusy(true); setErr(''); try { await accApi.extend(p.id, d, reason.trim()); onDone(); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title={`Gia hạn: ${p.name}`} sub={`Hạn hiện tại ${fmtD(p.due_date)} — áp dụng cho ${p.invoices} hóa đơn của đợt`} onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang lưu…' : 'Gia hạn'}</button></>}>
            <Field label="Hạn nộp mới"><input className={s.input} type="date" value={d} onChange={(e) => setD(e.target.value)} /></Field>
            <Field label="Lý do gia hạn" hint="Ghi vào nhật ký đợt thu"><input className={s.input} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} /></Field>
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}