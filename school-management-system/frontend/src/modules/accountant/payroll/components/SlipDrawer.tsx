'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Chip, Drawer, ErrorBox, Icon, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import { usePay } from '../ctx';
import { METHOD, PSTATUS, fmtDT, monthLabel, num, vnd } from '../format';
import type { Slip } from '../types';
import PayDialog from './PayDialog';

const PRINT = '@media print{body *{visibility:hidden!important}.pay-print,.pay-print *{visibility:visible!important}.pay-print{position:absolute;left:0;top:0;width:100%;background:#fff;padding:12mm}}';

export default function SlipDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const pay = usePay(); const toast = useToast(); const st = useAsync<Slip>(); const [paying, setPaying] = useState(false);
    const load = () => st.run(() => payApi.slip(id));
    useEffect(() => { load(); }, [id, pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const d = st.data;
    const income = d?.lines.filter((l) => l.kind === 'income') ?? []; const cut = d?.lines.filter((l) => l.kind !== 'income') ?? [];
    const canPay = !!d && pay.me.can_write && d.period_status === 'approved' && d.status === 'calculated';
    return (
        <Drawer title={d ? `Phiếu lương ${d.full_name}` : 'Phiếu lương'} sub={d ? `Tháng ${monthLabel(d.month)} · ${d.code}` : undefined} onClose={onClose}
                actions={d && <button className={s.iconBtn} onClick={() => window.print()} aria-label="In phiếu lương" title="In phiếu lương"><Icon name="print" /></button>}>
            <style>{PRINT}</style>
            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={420} /> : (
                <div className={`${s.stack} pay-print`}>
                    <div className={s.reportHead}><span>{d.school_name.toUpperCase()}</span><h2>PHIẾU LƯƠNG THÁNG {monthLabel(d.month)}</h2><p>{d.full_name} · {d.code} · {d.subject ?? '—'}{d.rank_code ? ` · ${d.rank_code}` : ''}</p></div>
                    <div className={s.miniStats}>
                        <div><em>Hệ số lương</em><b>{String(d.coefficient).replace('.', ',')}</b><small>Lương cơ sở {vnd(d.base_salary)}</small></div>
                        <div><em>Ngày công</em><b>{d.std_days - d.unpaid_days}/{d.std_days}</b><small>{d.unpaid_days > 0 ? `Nghỉ không lương ${d.unpaid_days} ngày` : 'Đủ công'}</small></div>
                        <div><em>Tiết dạy/tuần</em><b>{d.teach_periods}/{d.quota_periods}</b><small>{d.ot_periods > 0 ? `Vượt ${d.ot_periods} tiết/tháng` : 'Trong định mức'}</small></div>
                        <div><em>Người phụ thuộc</em><b>{d.dependents}</b><small>Giảm trừ gia cảnh</small></div>
                    </div>
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Khoản thu nhập</th><th className={s.r}>Số tiền</th></tr></thead>
                        <tbody>{income.map((l, i) => <tr key={i}><td>{l.name}</td><td className={s.r}>{vnd(l.amount)}</td></tr>)}
                        <tr><td><b>Tổng thu nhập</b></td><td className={s.r}><b>{vnd(d.gross)}</b></td></tr></tbody>
                    </table></div>
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Khoản khấu trừ</th><th className={s.r}>Số tiền</th></tr></thead>
                        <tbody>{cut.map((l, i) => <tr key={i}><td>{l.name}</td><td className={`${s.r} ${s.neg}`}>−{num(l.amount)}đ</td></tr>)}
                        <tr><td><b>Tổng khấu trừ</b></td><td className={`${s.r} ${s.neg}`}><b>−{num(d.bhxh + d.bhyt + d.bhtn + d.pit + d.other_deduct)}đ</b></td></tr></tbody>
                    </table></div>
                    <div className={s.hero} style={{ gridTemplateColumns: '1fr auto', padding: '16px 20px' }}>
                        <div className={s.heroMain}><span className={s.eyebrow}>Thực lĩnh</span><h2><b>{vnd(d.net)}</b></h2></div>
                        <div className={s.heroSide}><Chip tone={d.status === 'paid' ? 'ok' : PSTATUS[d.period_status].tone}>{d.status === 'paid' ? 'Đã chi' : PSTATUS[d.period_status].label}</Chip></div>
                    </div>
                    <div className={s.kv}>
                        <span>Thu nhập tính thuế</span><b>{vnd(d.taxable_income)}</b>
                        <span>Lương đóng bảo hiểm</span><b>{vnd(d.insured_base)}</b>
                        <span>Tài khoản nhận</span><b>{d.bank_no ? `${d.bank_name ?? ''} ${d.bank_no}`.trim() : 'Chưa có'}</b>
                        {d.status === 'paid' && <><span>Đã chi</span><b>{fmtDT(d.paid_at)} · {METHOD[d.paid_method ?? ''] ?? d.paid_method}{d.paid_ref ? ` · ${d.paid_ref}` : ''}</b></>}
                    </div>
                    <div className={`${s.infoLine} ${s.noPrint}`}>Chi phí đơn vị đóng thêm cho giáo viên này: BHXH {vnd(d.employer.bhxh)}, BHYT {vnd(d.employer.bhyt)}, BHTN {vnd(d.employer.bhtn)}, kinh phí công đoàn {vnd(d.employer.union)}.</div>
                    <div className={`${s.btnRow} ${s.noPrint}`}>
                        {canPay && <button className={`${s.btn} ${s.primary}`} onClick={() => setPaying(true)}><Icon name="wallet" size={16} /> Ghi nhận chi lương</button>}
                        <button className={s.btn} onClick={() => { onClose(); pay.openStaff(d.teacher_id); }}><Icon name="edit" size={16} /> Hồ sơ lương giáo viên</button>
                    </div>
                </div>
            )}
            {paying && d && <PayDialog title="Ghi nhận chi lương" sub={`${d.full_name} · ${vnd(d.net)}`} cta="Xác nhận đã chi" onClose={() => setPaying(false)}
                                       onSubmit={async (m, r) => { try { const res = await payApi.paySlip(d.id, m, r); toast('ok', res.message); setPaying(false); pay.reload(); } catch (e) { throw new Error(errorMessage(e)); } }} />}
        </Drawer>
    );
}