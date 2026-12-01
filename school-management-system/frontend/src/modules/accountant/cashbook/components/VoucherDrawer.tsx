'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Drawer, ErrorState, formatDateTime } from '@/modules/admin/categories/components/ui';
import s from '../cashbook.module.css';
import { cashApi, errorMessage } from '../cashApi';
import { vnd } from '../format';
import type { Voucher } from '../types';
import CIcon from './CIcon';
import { DirPill, StatusBadge } from './Bits';
import ReasonModal from './ReasonModal';

interface Props { voucherId: number | null; onClose: () => void; onChanged: () => void; onEdit: (v: Voucher) => void }

const ACT: Record<string, string> = { create: 'Tạo phiếu', update: 'Chỉnh sửa', submit: 'Gửi duyệt', approve: 'Duyệt & ghi sổ', reject: 'Từ chối', void: 'Hủy phiếu' };

export default function VoucherDrawer({ voucherId, onClose, onChanged, onEdit }: Props) {
    const fb = useFeedback();
    const [v, setV] = useState<Voucher | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [reason, setReason] = useState<'reject' | 'void' | null>(null);

    const load = useCallback(() => {
        if (!voucherId) return;
        setErr(null);
        cashApi.voucher(voucherId).then(setV).catch((e) => setErr(errorMessage(e)));
    }, [voucherId]);
    useEffect(() => { setV(null); load(); }, [load]);

    const run = async (fn: () => Promise<unknown>, ok: string, close = false) => {
        setBusy(true);
        try { await fn(); fb.success(ok); onChanged(); if (close) onClose(); else load(); }
        catch (e) { fb.error('Không thực hiện được', errorMessage(e)); } finally { setBusy(false); }
    };

    const footer = v && (
        <div className={s.actionRow}>
            {(v.status === 'draft' || v.status === 'rejected') && <>
                <button className={c.btnPrimary} disabled={busy} onClick={() => run(() => cashApi.submitVoucher(v.id), 'Đã gửi duyệt')}><CIcon name="stamp" size={16} /> Gửi duyệt</button>
                <button className={c.btnSoft} disabled={busy} onClick={() => run(() => cashApi.approveVoucher(v.id), 'Đã ghi sổ')}>Ghi sổ ngay</button>
                <button className={c.btnSoft} onClick={() => onEdit(v)}>Sửa</button>
                <button className={c.btnDangerSoft} disabled={busy} onClick={async () => { if (await fb.confirm({ title: 'Xóa phiếu này?', tone: 'danger', confirmLabel: 'Xóa' })) run(() => cashApi.deleteVoucher(v.id), 'Đã xóa phiếu', true); }}>Xóa</button>
            </>}
            {v.status === 'pending' && <>
                <button className={c.btnPrimary} disabled={busy} onClick={async () => { if (await fb.confirm({ title: 'Duyệt và ghi sổ?', message: `${vnd(v.amount)} sẽ được ghi vào sổ quỹ ngay.`, confirmLabel: 'Duyệt' })) run(() => cashApi.approveVoucher(v.id), 'Đã duyệt và ghi sổ'); }}><CIcon name="check" size={16} /> Duyệt & ghi sổ</button>
                <button className={c.btnDangerSoft} disabled={busy} onClick={() => setReason('reject')}>Từ chối</button>
            </>}
            {v.status === 'approved' && <button className={c.btnDangerSoft} disabled={busy} onClick={() => setReason('void')}><CIcon name="undo" size={16} /> Hủy phiếu</button>}
            <button className={c.btnSoft} disabled={busy} onClick={() => run(() => cashApi.duplicateVoucher(v.id), 'Đã nhân bản thành bản nháp mới')}><CIcon name="copy" size={16} /> Nhân bản</button>
            <button className={c.btnSoft} onClick={() => window.print()}><CIcon name="printer" size={16} /> In phiếu</button>
        </div>
    );

    return (
        <>
            <Drawer open={voucherId !== null} title={v ? `${v.direction === 'in' ? 'Phiếu thu' : v.direction === 'out' ? 'Phiếu chi' : 'Phiếu chuyển quỹ'} ${v.code}` : 'Chi tiết phiếu'} subtitle={v?.description} onClose={onClose} footer={footer}>
                {err && <ErrorState message={err} onRetry={load} />}
                {!v && !err && <div className={s.empty}>Đang tải…</div>}
                {v && (
                    <>
                        <div className={s.actionRow}><DirPill d={v.direction} /><StatusBadge st={v.status} /></div>
                        <div className={s.bigMoney} style={{ margin: '12px 0' }}><span className={v.direction === 'in' ? s.in : v.direction === 'out' ? s.out : s.neutral}>{vnd(v.amount)}</span></div>
                        {v.status === 'rejected' && v.reject_reason && <div className={s.badBox}><CIcon name="alert" /> Lý do từ chối: {v.reject_reason}</div>}
                        {v.status === 'void' && <div className={s.warnBox}><CIcon name="alert" /> Đã hủy bởi {v.voided_by} lúc {formatDateTime(v.voided_at)}: {v.void_reason}</div>}
                        <dl className={s.kv}>
                            <dt>{v.direction === 'transfer' ? 'Từ quỹ' : 'Quỹ'}</dt><dd>{v.account_name}</dd>
                            {v.to_account_name && <><dt>Sang quỹ</dt><dd>{v.to_account_name}</dd></>}
                            {v.category_name && <><dt>Hạng mục</dt><dd>{v.category_name}</dd></>}
                            <dt>Ngày chứng từ</dt><dd>{formatDateTime(v.voucher_at)}</dd>
                            {v.counterparty && <><dt>{v.direction === 'in' ? 'Người nộp' : 'Người nhận'}</dt><dd>{v.counterparty}</dd></>}
                            {v.student_name && <><dt>Học sinh liên quan</dt><dd>{v.student_name} ({v.student_code})</dd></>}
                            {v.reference && <><dt>Chứng từ gốc</dt><dd>{v.reference}</dd></>}
                            <dt>Người lập</dt><dd>{v.created_by ?? '—'}</dd>
                            {v.approved_by && <><dt>Người duyệt</dt><dd>{v.approved_by} · {formatDateTime(v.approved_at)}</dd></>}
                        </dl>
                        <div className={s.sectionTitle}><CIcon name="history" size={18} /> Lịch sử xử lý</div>
                        <div className={s.timeline}>
                            {(v.log ?? []).map((l, i) => <div key={i}><b>{ACT[l.action] ?? l.action}</b> · {l.actor}<br /><small className={s.muted}>{formatDateTime(l.created_at)}{l.detail ? ` — ${l.detail}` : ''}</small></div>)}
                            {(v.log ?? []).length === 0 && <div className={s.muted}>Chưa có lịch sử.</div>}
                        </div>
                    </>
                )}
            </Drawer>
            <ReasonModal open={reason !== null} danger title={reason === 'reject' ? 'Từ chối phiếu' : 'Hủy phiếu đã ghi sổ'} label={reason === 'reject' ? 'Lý do từ chối' : 'Lý do hủy'} confirm={reason === 'reject' ? 'Từ chối' : 'Hủy phiếu'} busy={busy}
                         onClose={() => setReason(null)} onSubmit={(r) => { const k = reason; setReason(null); if (v && k) run(() => (k === 'reject' ? cashApi.rejectVoucher(v.id, r) : cashApi.voidVoucher(v.id, r)), k === 'reject' ? 'Đã từ chối phiếu' : 'Đã hủy phiếu'); }} />
        </>
    );
}