'use client';

import { useState } from 'react';
import s from '../wallet.module.css';
import { api, errorMessage } from '../api';
import { fmtDate, money } from '../format';
import { useLoad } from '../hooks';
import type { Invoice, PayResult, TabKey } from '../types';
import { Card, Empty, ErrorBox, Ico, Modal, Pill, Skeleton, useFb } from '../ui';

export default function PayView({ refreshKey, onChanged, go }: { refreshKey: number; onChanged: () => void; go: (t: TabKey) => void }) {
    const { data, err, reload } = useLoad(() => api.invoices(), [refreshKey]);
    const [sel, setSel] = useState<Invoice | null>(null);
    const [done, setDone] = useState<PayResult | null>(null);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={6} />;
    return (
        <div className={s.stack}>
            <div className={s.kpis}>
                <div className={`${s.kpi} ${s.kpiSky}`}><small>Số dư ví</small><strong className={s.kpiMoney}>{money(data.balance)}</strong></div>
                <div className={`${s.kpi} ${s.kpiAmber}`}><small>Học phí còn phải đóng</small><strong className={s.kpiMoney}>{money(data.total_balance)}</strong><span className={s.kpiFoot}>{data.items.length} hóa đơn</span></div>
                <div className={`${s.kpi} ${s.kpiRose}`}><small>Quá hạn</small><strong>{data.overdue_count}</strong></div>
            </div>
            {data.items.length === 0 ? <Card><Empty text="Bạn không còn khoản học phí nào cần đóng." icon="success" /></Card> : (
                <div className={s.invList}>
                    {data.items.map((v) => (
                        <div key={v.id} className={s.invCard}>
                            <div>
                                <h4>{v.title} {v.overdue && <Pill tone="bad">Quá hạn</Pill>}{v.paid > 0 && <Pill tone="info">Đã đóng một phần</Pill>}{v.pending > 0 && <Pill tone="warn">Có khoản chờ xác nhận</Pill>}</h4>
                                <small>{v.code} · {v.year} · Hạn đóng {fmtDate(v.due_date)}</small>
                                <small>Tổng {money(v.total)} · đã đóng {money(v.paid)}</small>
                            </div>
                            <div className={s.right}>
                                <strong>{money(v.balance)}</strong>
                                <button className={s.btnPrimary} disabled={v.payable <= 0} onClick={() => setSel(v)}><Ico name="wallet" size={17} />{v.payable > 0 ? 'Đóng bằng ví' : 'Đang chờ xác nhận'}</button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
            {sel && <PayModal inv={sel} balance={data.balance} min={data.min} onClose={() => setSel(null)} onTopup={() => { setSel(null); go('topup'); }}
                              onDone={(r) => { setSel(null); setDone(r); onChanged(); reload(); }} />}
            {done && (
                <Modal title="Đóng học phí thành công" onClose={() => setDone(null)} small>
                    <div className={`${s.bannerWarn} ${s.bannerOk}`}><Ico name="success" size={24} /><span><b>Đã đóng {money(done.amount)}</b><small>Hóa đơn {done.invoice_code} · còn lại {money(done.remaining)}</small></span></div>
                    <dl className={s.kv} style={{ marginTop: 14 }}><dt>Phiếu thu</dt><dd className={s.mono}>{done.receipt_code}</dd><dt>Mã giao dịch</dt><dd className={s.mono}>{done.reference}</dd><dt>Số dư ví còn</dt><dd>{money(done.balance)}</dd></dl>
                    <div className={s.actions}><button className={s.btnPrimary} onClick={() => setDone(null)}>Đóng</button></div>
                </Modal>
            )}
        </div>
    );
}

function PayModal({ inv, balance, min, onClose, onDone, onTopup }: { inv: Invoice; balance: number; min: number; onClose: () => void; onDone: (r: PayResult) => void; onTopup: () => void }) {
    const fb = useFb();
    const maxNow = Math.min(inv.payable, balance);
    const [val, setVal] = useState(String(Math.max(0, maxNow)));
    const [busy, setBusy] = useState(false);
    const n = Number(val) || 0;
    const short = inv.payable > balance;
    const bad = n < 1 ? 'Nhập số tiền' : n > inv.payable ? `Tối đa ${money(inv.payable)}` : n > balance ? 'Số dư ví không đủ' : n < min && n !== inv.payable ? `Tối thiểu ${money(min)} (hoặc đóng nốt phần còn lại)` : '';
    const go = async () => {
        setBusy(true);
        try { onDone(await api.pay(inv.id, n)); } catch (e) { fb.error('Không đóng được học phí', errorMessage(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title={`Đóng học phí: ${inv.title}`} onClose={onClose} small>
            <dl className={s.kv}><dt>Hóa đơn</dt><dd>{inv.code}</dd><dt>Còn phải đóng</dt><dd>{money(inv.payable)}</dd><dt>Số dư ví</dt><dd>{money(balance)}</dd></dl>
            {short && <p className={s.note}>Số dư chưa đủ để đóng hết. Bạn có thể đóng một phần hoặc nạp thêm tiền.</p>}
            <div className={s.form} style={{ marginTop: 12 }}>
                <label className={s.wide}>Số tiền đóng
                    <span className={s.amountIn}><input inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value.replace(/\D/g, '').slice(0, 9))} /><span>đ</span></span>
                    {bad && <em>{bad}</em>}
                </label>
            </div>
            <div className={s.chips}>
                {maxNow > 0 && <button className={s.btnSoft} onClick={() => setVal(String(maxNow))}>{maxNow === inv.payable ? 'Đóng đủ' : 'Tối đa theo số dư'}</button>}
                {short && <button className={s.btnGhost} onClick={onTopup}><Ico name="plus" size={16} />Nạp thêm tiền</button>}
            </div>
            <div className={s.actions}><button className={s.btnGhost} onClick={onClose}>Hủy</button><button className={s.btnPrimary} disabled={busy || !!bad} onClick={go}>{busy ? 'Đang xử lý…' : `Đóng ${money(n)}`}</button></div>
        </Modal>
    );
}