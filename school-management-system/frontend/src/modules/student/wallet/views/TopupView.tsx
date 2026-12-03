'use client';

import { useState } from 'react';
import s from '../wallet.module.css';
import { api, errorMessage } from '../api';
import { fmtDateTime, minutesLeft, money, pct } from '../format';
import { useLoad } from '../hooks';
import { Card, ErrorBox, Ico, Pill, Skeleton, useFb } from '../ui';

const PRESETS = [100000, 200000, 500000, 1000000, 2000000, 5000000];

export default function TopupView({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
    const fb = useFb();
    const { data, err, reload } = useLoad(() => api.summary(), [refreshKey]);
    const [amount, setAmount] = useState(200000);
    const [custom, setCustom] = useState('');
    const [method, setMethod] = useState<'momo' | 'vnpay'>('momo');
    const [busy, setBusy] = useState(false);
    const [busyRef, setBusyRef] = useState<string | null>(null);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={8} />;
    const L = data.limits;
    const value = custom ? Number(custom) || 0 : amount;
    const bad = value < L.min ? `Tối thiểu ${money(L.min)}` : value > L.max ? `Tối đa ${money(L.max)} mỗi lần` : value + L.today_used > L.daily ? `Vượt hạn mức trong ngày (còn ${money(Math.max(0, L.daily - L.today_used))})` : '';
    const gw = (m: 'momo' | 'vnpay') => data.gateways[m] || data.gateways.demo;

    const start = async () => {
        setBusy(true);
        try {
            const r = await api.topup(value, method);
            if (r.pay_url) { window.location.href = r.pay_url; return; }
            fb.success('Đã nạp tiền (chế độ demo)', `+${money(value)} vào ví`);
            onChanged(); reload();
        } catch (e) { fb.error('Không tạo được giao dịch', errorMessage(e)); } finally { setBusy(false); }
    };
    const check = async (ref: string) => {
        setBusyRef(ref);
        try {
            const o = await api.order(ref);
            if (o.status === 'paid') fb.success('Nạp tiền thành công', `Số dư hiện tại ${money(o.balance)}`);
            else if (o.status === 'pending') fb.info('Giao dịch vẫn đang chờ', 'Nếu bạn đã thanh toán, vui lòng đợi vài giây rồi kiểm tra lại.');
            else fb.error('Giao dịch không thành công', `Trạng thái: ${o.status}`);
            onChanged(); reload();
        } catch (e) { fb.error('Không kiểm tra được', errorMessage(e)); } finally { setBusyRef(null); }
    };
    const cancel = async (ref: string) => {
        if (!(await fb.confirm({ title: 'Hủy giao dịch nạp tiền?', message: 'Nếu bạn đã chuyển tiền thành công, hệ thống vẫn sẽ cộng vào ví khi cổng xác nhận.', confirmLabel: 'Hủy giao dịch', danger: true }))) return;
        setBusyRef(ref);
        try { await api.cancelOrder(ref); fb.success('Đã hủy giao dịch'); onChanged(); reload(); }
        catch (e) { fb.error('Không hủy được', errorMessage(e)); } finally { setBusyRef(null); }
    };

    return (
        <div className={s.stack}>
            {data.pending_orders.length > 0 && (
                <Card title="Giao dịch đang chờ thanh toán" icon="clock">
                    <ul className={s.list}>
                        {data.pending_orders.map((o) => (
                            <li key={o.order_ref}>
                                <span><b>{money(o.amount)}</b> · {o.method === 'momo' ? 'MoMo' : o.method === 'vnpay' ? 'VNPay' : 'Demo'}<small>Tạo lúc {fmtDateTime(o.created_at)} · còn khoảng {minutesLeft(o.expires_at)} phút · <span className={s.mono}>{o.order_ref}</span></small></span>
                                <span className={s.toolbar}>
                  <button className={s.btnSoft} disabled={busyRef === o.order_ref} onClick={() => check(o.order_ref)}><Ico name="refresh" size={16} />Kiểm tra lại</button>
                  <button className={s.btnGhost} disabled={busyRef === o.order_ref} onClick={() => cancel(o.order_ref)}>Hủy</button>
                </span>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            <div className={s.grid2}>
                <Card title="Nạp tiền vào ví" icon="wallet" right={<Pill tone="info">Sandbox</Pill>}>
                    <div className={s.stack}>
                        <div>
                            <p className={s.muted} style={{ margin: '0 0 8px' }}><b>Chọn số tiền</b></p>
                            <div className={s.presets}>
                                {PRESETS.map((p) => <button key={p} type="button" className={!custom && amount === p ? s.on : ''} onClick={() => { setAmount(p); setCustom(''); }}>{money(p)}</button>)}
                            </div>
                        </div>
                        <div>
                            <p className={s.muted} style={{ margin: '0 0 8px' }}><b>Hoặc nhập số khác</b></p>
                            <label className={s.amountIn}><input inputMode="numeric" placeholder="VD: 300000" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 9))} aria-label="Số tiền nạp" /><span>đ</span></label>
                            {bad && <p className={`${s.note} ${s.noteErr}`} style={{ marginBottom: 0 }}>{bad}</p>}
                        </div>
                        <div>
                            <p className={s.muted} style={{ margin: '0 0 8px' }}><b>Phương thức thanh toán</b></p>
                            <div className={s.methods}>
                                <button type="button" className={`${s.method} ${method === 'momo' ? s.on : ''}`} disabled={!gw('momo')} onClick={() => setMethod('momo')}><span className={`${s.logo} ${s.logoMomo}`}>MoMo</span><span><b>Ví MoMo</b><small>{data.gateways.momo ? 'Sandbox – thẻ ATM test' : 'Chưa cấu hình'}</small></span></button>
                                <button type="button" className={`${s.method} ${method === 'vnpay' ? s.on : ''}`} disabled={!gw('vnpay')} onClick={() => setMethod('vnpay')}><span className={`${s.logo} ${s.logoVnp}`}>VNPAY</span><span><b>VNPay</b><small>{data.gateways.vnpay ? 'Sandbox – thẻ NCB test' : 'Chưa cấu hình'}</small></span></button>
                            </div>
                        </div>
                        <div className={s.sumBox}><span>Số tiền nạp</span><strong>{money(value)}</strong></div>
                        <button className={s.btnPrimary} style={{ justifyContent: 'center', padding: '14px 18px', fontSize: 18 }} disabled={busy || !!bad || value <= 0} onClick={start}>
                            <Ico name="shield" size={19} />{busy ? 'Đang tạo giao dịch…' : `Thanh toán ${money(value)} bằng ${method === 'momo' ? 'MoMo' : 'VNPay'}`}
                        </button>
                        {!data.gateways.momo && !data.gateways.vnpay && data.gateways.demo && <p className={s.note} style={{ margin: 0 }}>Máy chủ đang ở chế độ demo (chưa có khóa MoMo/VNPay): bấm thanh toán sẽ cộng tiền thử ngay, không qua cổng.</p>}
                    </div>
                </Card>

                <div className={s.stack}>
                    <Card title="Hạn mức hôm nay" icon="shield">
                        <p className={s.muted} style={{ marginTop: 0 }}>Đã nạp / đang chờ: <b>{money(L.today_used)}</b> / {money(L.daily)}</p>
                        <div className={s.progress}><i style={{ width: `${pct(L.today_used, L.daily)}%` }} /></div>
                    </Card>
                    <Card title="Thông tin kiểm thử (sandbox)" icon="info">
                        <ul className={s.list}>
                            <li><span><b>VNPay</b> – Ngân hàng NCB<small className={s.mono}>9704198526191432198 · NGUYEN VAN A · 07/15 · OTP 123456</small></span></li>
                            <li><span><b>MoMo</b> – thẻ ATM nội địa<small className={s.mono}>9704 0000 0000 0018 · NGUYEN VAN A · 03/07 · OTP</small></span></li>
                        </ul>
                        <p className={s.muted} style={{ marginBottom: 0 }}>Đây là thông tin công khai trong tài liệu sandbox của từng cổng. Nếu cổng đổi dữ liệu thử, hãy đối chiếu trên trang hướng dẫn của họ. Tiền sandbox không phải tiền thật.</p>
                    </Card>
                </div>
            </div>
        </div>
    );
}