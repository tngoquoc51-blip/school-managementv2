'use client';

import s from '../wallet.module.css';
import { api } from '../api';
import { money, pct, short } from '../format';
import { useLoad } from '../hooks';
import { TxList } from '../parts';
import type { TabKey } from '../types';
import { Card, ErrorBox, Ico, Skeleton } from '../ui';

export default function OverviewView({ refreshKey, go, openTx }: { refreshKey: number; go: (t: TabKey) => void; openTx: (id: number) => void }) {
    const { data, err, reload } = useLoad(() => api.summary(), [refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={8} />;
    const max = Math.max(1, ...data.series.flatMap((x) => [x.in, x.out]));
    const L = data.limits;
    return (
        <div className={s.stack}>
            {data.fees.overdue > 0 && (
                <button className={`${s.alert} ${s.alert_danger}`} onClick={() => go('pay')}><span className={s.alertIc}><Ico name="alert" size={22} /></span>
                    <span><b>{data.fees.overdue} khoản học phí đã quá hạn</b><small>Tổng còn phải đóng {money(data.fees.balance)}. {data.balance >= data.fees.balance ? 'Số dư ví đủ để đóng ngay.' : 'Hãy nạp thêm tiền vào ví.'}</small></span><Ico name="chevR" /></button>
            )}
            {data.pending_orders.length > 0 && (
                <button className={`${s.alert} ${s.alert_warn}`} onClick={() => go('topup')}><span className={s.alertIc}><Ico name="clock" size={22} /></span>
                    <span><b>{data.pending_orders.length} giao dịch nạp đang chờ thanh toán</b><small>Mở tab Nạp tiền để hoàn tất, kiểm tra lại hoặc hủy.</small></span><Ico name="chevR" /></button>
            )}

            <div className={s.heroGrid}>
                <div className={s.balanceCard}>
                    <small>Số dư khả dụng</small>
                    <span className={s.balanceNum}>{money(data.balance)}</span>
                    <div className={s.balanceRow}>
                        <button className={s.btnPrimary} onClick={() => go('topup')}><Ico name="plus" size={17} />Nạp tiền</button>
                        <button className={s.btnGhost} onClick={() => go('pay')}><Ico name="receipt" size={17} />Đóng học phí{data.fees.count ? ` (${data.fees.count})` : ''}</button>
                    </div>
                </div>
                <div className={s.miniStats}>
                    <div className={`${s.kpi} ${s.kpiGreen}`}><small>Nạp trong tháng</small><strong className={s.kpiMoney}>{money(data.month_in)}</strong></div>
                    <div className={`${s.kpi} ${s.kpiAmber}`}><small>Chi trong tháng</small><strong className={s.kpiMoney}>{money(data.month_out)}</strong></div>
                    <div className={`${s.kpi} ${s.kpiSky}`}><small>Tổng đã nạp</small><strong className={s.kpiMoney}>{money(data.total_topup)}</strong></div>
                    <div className={`${s.kpi} ${s.kpiViolet}`}><small>Đã đóng học phí từ ví</small><strong className={s.kpiMoney}>{money(data.total_fee)}</strong></div>
                </div>
            </div>

            <div className={s.grid2}>
                <Card title="Thu – chi 6 tháng gần nhất" icon="trend">
                    <div className={s.bars}>
                        {data.series.map((m) => (
                            <div key={m.month} className={s.barCol}>
                                <span className={s.barVal}>{m.in || m.out ? short(Math.max(m.in, m.out)) : ''}</span>
                                <div className={s.barPair}><i className={s.barIn} style={{ height: `${(m.in / max) * 100}%` }} title={`Nạp ${money(m.in)}`} /><i className={s.barOut} style={{ height: `${(m.out / max) * 100}%` }} title={`Chi ${money(m.out)}`} /></div>
                                <small>{m.label}</small>
                            </div>
                        ))}
                    </div>
                    <p className={s.legend}><i style={{ background: '#0284c7', width: 12, height: 12, borderRadius: 4 }} />Nạp / nhận <i style={{ background: '#f59e0b', width: 12, height: 12, borderRadius: 4 }} />Chi học phí</p>
                </Card>
                <Card title="Hạn mức nạp tiền" icon="shield">
                    <p className={s.muted} style={{ marginTop: 0 }}>Hôm nay đã nạp / đang chờ: <b>{money(L.today_used)}</b> trên hạn mức <b>{money(L.daily)}</b></p>
                    <div className={s.progress}><i style={{ width: `${pct(L.today_used, L.daily)}%` }} /></div>
                    <ul className={s.list} style={{ marginTop: 12 }}>
                        <li><span>Tối thiểu mỗi lần</span><b>{money(L.min)}</b></li><li><span>Tối đa mỗi lần</span><b>{money(L.max)}</b></li>
                        <li><span>Giao dịch chờ tối đa</span><b>{L.max_pending}</b></li>
                    </ul>
                    <p className={s.muted} style={{ marginBottom: 0 }}>Cổng khả dụng: {data.gateways.momo ? 'MoMo' : ''}{data.gateways.momo && data.gateways.vnpay ? ' · ' : ''}{data.gateways.vnpay ? 'VNPay' : ''}{!data.gateways.momo && !data.gateways.vnpay ? (data.gateways.demo ? 'chế độ demo (cộng tiền thử, không qua cổng)' : 'chưa cấu hình') : ''}</p>
                </Card>
            </div>

            <Card title="Giao dịch gần đây" icon="history" right={<button className={s.link} onClick={() => go('history')}>Xem tất cả ({data.tx_count})</button>}>
                <TxList items={data.recent} onOpen={openTx} />
            </Card>
        </div>
    );
}