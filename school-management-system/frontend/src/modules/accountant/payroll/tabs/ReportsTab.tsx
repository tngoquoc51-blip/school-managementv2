'use client';

import { useEffect } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Card, Chip, Empty, ErrorBox, Icon, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import { usePay } from '../ctx';
import { PSTATUS, monthLabel, num, vnd } from '../format';
import type { Report } from '../types';

export default function ReportsTab() {
    const pay = usePay(); const toast = useToast(); const st = useAsync<Report>();
    const load = () => st.run(() => payApi.report(pay.month));
    useEffect(() => { load(); }, [pay.month, pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    const d = st.data;
    if (!d) return <div className={s.stack}><Skeleton h={220} /><Skeleton h={260} /></div>;
    const ins = d.insurance; const emp = d.employer;
    return (
        <div className={s.stack}>
            <div className={`${s.btnRow} ${s.noPrint}`} style={{ justifyContent: 'flex-end', marginTop: 0 }}>
                <button className={s.btn} onClick={() => payApi.exportReport(pay.month).catch((e) => toast('err', errorMessage(e)))}><Icon name="download" size={15} /> Xuất CSV</button>
                <button className={`${s.btn} ${s.primary}`} onClick={() => window.print()}><Icon name="print" size={15} /> In báo cáo</button>
            </div>
            <style>{'@media print{body *{visibility:hidden!important}.pay-print,.pay-print *{visibility:visible!important}.pay-print{position:absolute;left:0;top:0;width:100%;background:#fff}}'}</style>
            <div className={`${s.report} pay-print`}>
                <div className={s.reportHead}><span>BÁO CÁO QUỸ LƯƠNG VÀ PHỤ CẤP</span><h2>Tháng {monthLabel(d.month)}</h2><p>Dữ liệu tổng hợp từ các phiếu lương đã tính trong cơ sở dữ liệu</p></div>

                <h4 className={s.h4}>1. Tổng hợp theo tháng (12 kỳ gần nhất)</h4>
                {d.months.length === 0 ? <Empty icon="chart" title="Chưa có kỳ lương nào được tính" /> : (
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Tháng</th><th>Trạng thái</th><th className={s.r}>Số GV</th><th className={s.r}>Tổng thu nhập</th><th className={s.r}>Bảo hiểm</th><th className={s.r}>Thuế TNCN</th><th className={s.r}>Thực lĩnh</th></tr></thead>
                        <tbody>{d.months.map((m) => <tr key={m.id} className={m.month === d.month ? s.click : ''}><td><b>{monthLabel(m.month)}</b></td><td><Chip tone={PSTATUS[m.status].tone}>{PSTATUS[m.status].label}</Chip></td><td className={s.r}>{m.headcount}</td><td className={s.r}>{num(m.gross)}</td><td className={s.r}>{num(m.insurance)}</td><td className={s.r}>{num(m.pit)}</td><td className={s.r}><b>{num(m.net)}</b></td></tr>)}</tbody>
                    </table></div>
                )}

                <h4 className={s.h4}>2. Bảo hiểm và chi phí của đơn vị, tháng {monthLabel(d.month)}</h4>
                {!ins || !emp ? <Empty icon="shield" title={`Tháng ${monthLabel(d.month)} chưa có bảng lương đã tính`} hint="Chọn tháng khác ở góc trên hoặc tính bảng lương trước." /> : (
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Khoản</th><th className={s.r}>Người lao động đóng</th><th className={s.r}>Đơn vị đóng</th><th className={s.r}>Tổng</th></tr></thead>
                        <tbody>
                        <tr><td>Bảo hiểm xã hội</td><td className={s.r}>{num(ins.bhxh)}</td><td className={s.r}>{num(emp.bhxh)}</td><td className={s.r}>{num(ins.bhxh + emp.bhxh)}</td></tr>
                        <tr><td>Bảo hiểm y tế</td><td className={s.r}>{num(ins.bhyt)}</td><td className={s.r}>{num(emp.bhyt)}</td><td className={s.r}>{num(ins.bhyt + emp.bhyt)}</td></tr>
                        <tr><td>Bảo hiểm thất nghiệp</td><td className={s.r}>{num(ins.bhtn)}</td><td className={s.r}>{num(emp.bhtn)}</td><td className={s.r}>{num(ins.bhtn + emp.bhtn)}</td></tr>
                        <tr><td>Kinh phí công đoàn</td><td className={s.r}>—</td><td className={s.r}>{num(emp.union)}</td><td className={s.r}>{num(emp.union)}</td></tr>
                        <tr><td><b>Thuế TNCN khấu trừ</b></td><td className={s.r}><b>{num(ins.pit)}</b></td><td className={s.r}>—</td><td className={s.r}><b>{num(ins.pit)}</b></td></tr>
                        <tr><td><b>Tổng chi phí nhân sự của đơn vị</b><small className={s.sub}>Tổng thu nhập + phần bảo hiểm, công đoàn đơn vị đóng</small></td><td /><td /><td className={s.r}><b>{vnd(d.total_cost ?? 0)}</b></td></tr>
                        </tbody>
                    </table></div>
                )}

                <h4 className={s.h4}>3. Theo tổ bộ môn, tháng {monthLabel(d.month)}</h4>
                {d.by_subject.length === 0 ? <p className={s.muted}>Chưa có dữ liệu.</p> : (
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Bộ môn</th><th className={s.r}>Số GV</th><th className={s.r}>Tổng thu nhập</th><th className={s.r}>Thực lĩnh</th><th className={s.r}>Thực lĩnh bình quân</th></tr></thead>
                        <tbody>{d.by_subject.map((b) => <tr key={b.label}><td>{b.label}</td><td className={s.r}>{b.count}</td><td className={s.r}>{num(b.gross)}</td><td className={s.r}>{num(b.net)}</td><td className={s.r}>{num(b.avg_net)}</td></tr>)}</tbody>
                    </table></div>
                )}
                <div className={s.signRow}><div><b>Người lập biểu</b><small>(Ký, ghi rõ họ tên)</small></div><div><b>Kế toán trưởng</b><small>(Ký, ghi rõ họ tên)</small></div><div><b>Hiệu trưởng</b><small>(Ký, đóng dấu)</small></div></div>
            </div>
        </div>
    );
}