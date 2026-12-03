'use client';

import { useState } from 'react';
import s from './wallet.module.css';
import { api, errorMessage } from './api';
import { fmtDateTime, money, signed } from './format';
import { useLoad } from './hooks';
import type { Tx } from './types';
import { Empty, ErrorBox, Ico, Modal, Pill, Skeleton, useFb } from './ui';

export const statusTone = (st: string): 'good' | 'warn' | 'bad' | 'mute' => (st === 'success' ? 'good' : st === 'pending' ? 'warn' : st === 'failed' ? 'bad' : 'mute');

const iconOf = (t: Tx) => (t.type === 'topup' ? 'download' : t.type === 'pay_fee' ? 'up' : t.type === 'refund' ? 'repeat' : 'trophy');

export function TxList({ items, onOpen }: { items: Tx[]; onOpen: (id: number) => void }) {
    if (items.length === 0) return <Empty text="Chưa có giao dịch nào." icon="history" />;
    return (
        <ul className={s.txList}>
            {items.map((t) => (
                <li key={t.id}>
                    <button className={`${s.txItem} ${t.amount >= 0 ? (t.type === 'refund' ? s.txRef : s.txIn) : s.txOut}`} onClick={() => onOpen(t.id)}>
                        <span className={s.txIc}><Ico name={iconOf(t)} size={20} /></span>
                        <span className={s.txBody}><b>{t.title}</b><small>{fmtDateTime(t.time)} · {t.method_label}</small></span>
                        <span className={`${s.txAmt} ${t.amount >= 0 ? s.plus : s.minus}`}>{signed(t.amount)}<small className={s['st_' + t.status]}>{t.status_label}</small></span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

/** Chi tiết giao dịch + biên lai in được. */
export function ReceiptModal({ id, onClose }: { id: number; onClose: () => void }) {
    const fb = useFb();
    const { data, err, reload } = useLoad(() => api.receipt(id), [id]);
    const [copied, setCopied] = useState(false);
    const copy = async (v: string) => {
        try { await navigator.clipboard.writeText(v); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { fb.error('Không sao chép được'); }
    };
    return (
        <Modal title="Chi tiết giao dịch" onClose={onClose}>
            {err && <ErrorBox message={errorMessage(err)} onRetry={reload} />}
            {!data && !err && <Skeleton rows={6} />}
            {data && (
                <div className={s.stack}>
                    <div className={`${s.rcpt} ${s.printArea}`}>
                        <h4>{data.school.name}</h4>
                        <p>{data.school.address}{data.school.hotline ? ` · ${data.school.hotline}` : ''}</p>
                        <h4 style={{ fontSize: 17, marginBottom: 10 }}>{data.amount >= 0 ? 'BIÊN LAI NẠP / NHẬN TIỀN VÀO VÍ' : 'BIÊN LAI THANH TOÁN TỪ VÍ'}</h4>
                        <dl className={s.kv}>
                            <dt>Mã giao dịch</dt><dd className={s.mono}>{data.receipt_code}<button className={s.copyBtn} onClick={() => copy(data.receipt_code)} aria-label="Sao chép"><Ico name={copied ? 'success' : 'copy'} size={16} /></button></dd>
                            <dt>Học sinh</dt><dd>{data.student.name} · {data.student.code}{data.student.class ? ` · Lớp ${data.student.class}` : ''}</dd>
                            <dt>Nội dung</dt><dd>{data.title}</dd>
                            <dt>Số tiền</dt><dd style={{ fontSize: 20 }} className={data.amount >= 0 ? s.plus : s.minus}>{signed(data.amount)}</dd>
                            <dt>Bằng chữ</dt><dd>{data.amount_words}</dd>
                            <dt>Hình thức</dt><dd>{data.method_label}</dd>
                            <dt>Thời gian</dt><dd>{fmtDateTime(data.paid_at ?? data.time)}</dd>
                            {data.gateway_trans_id && <><dt>Mã cổng</dt><dd className={s.mono}>{data.gateway_trans_id}</dd></>}
                            {data.invoice && <><dt>Hóa đơn</dt><dd>{data.invoice.code} – {data.invoice.title}<br />Phiếu thu {data.invoice.receipt_code}</dd></>}
                            <dt>Trạng thái</dt><dd><Pill tone={statusTone(data.status)}>{data.status_label}</Pill></dd>
                        </dl>
                    </div>
                    <div className={s.actions} style={{ marginTop: 0 }}>
                        <button className={s.btnGhost} onClick={onClose}>Đóng</button>
                        {data.status === 'success' && <button className={s.btnPrimary} onClick={() => window.print()}><Ico name="printer" size={17} />In biên lai</button>}
                    </div>
                    {data.status === 'pending' && <p className={s.muted} style={{ margin: 0 }}>Giao dịch đang chờ cổng thanh toán xác nhận. Nếu bạn đã thanh toán, vào tab Nạp tiền và bấm “Kiểm tra lại”.</p>}
                </div>
            )}
        </Modal>
    );
}

export const moneyShort = money;