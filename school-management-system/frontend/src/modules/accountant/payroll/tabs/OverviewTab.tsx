'use client';

import { useEffect } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Bar, Card, Chip, Donut, Empty, ErrorBox, Icon, Skeleton, Stat, useAsync } from '@/modules/accountant/dashboard/ui';
import { payApi } from '../api';
import { usePay } from '../ctx';
import { PSTATUS, monthLabel, num, pct, short, vnd } from '../format';
import { PayChart } from '../PayCharts';
import type { Overview } from '../types';

const STRUCT: { key: keyof NonNullable<Overview['structure']>; label: string }[] = [
    { key: 'basic', label: 'Lương theo hệ số' }, { key: 'preferential', label: 'Phụ cấp ưu đãi theo nghề' }, { key: 'seniority', label: 'Phụ cấp thâm niên' },
    { key: 'position', label: 'Phụ cấp chức vụ' }, { key: 'allowance', label: 'Phụ cấp khác' }, { key: 'ot', label: 'Dạy vượt giờ' }, { key: 'bonus', label: 'Thưởng & cộng thêm' },
];

export default function OverviewTab() {
    const pay = usePay(); const st = useAsync<Overview>();
    const load = () => st.run(() => payApi.overview(pay.month));
    useEffect(() => { load(); }, [pay.month, pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    const d = st.data;
    if (!d) return <div className={s.stack}><Skeleton h={110} /><Skeleton h={300} /><Skeleton h={220} /></div>;
    const p = d.period; const delta = p && d.prev && d.prev.net > 0 ? ((p.net - d.prev.net) / d.prev.net) * 100 : null;
    const totalStruct = d.structure ? STRUCT.reduce((a, r) => a + (d.structure![r.key] || 0), 0) : 0;

    return (
        <div className={s.stack}>
            <section className={s.hero}>
                <div className={s.heroMain}>
                    <span className={s.eyebrow}>Bảng lương tháng {monthLabel(d.month)} · {p ? PSTATUS[p.status].label : 'Chưa tạo'}</span>
                    {p && p.headcount > 0 ? (<>
                        <h2>Thực lĩnh <b>{short(p.net)}đ</b></h2>
                        <p>{p.headcount} giáo viên, tổng thu nhập <b>{vnd(p.gross)}</b>, bảo hiểm khấu trừ {vnd(p.insurance)}, thuế TNCN {vnd(p.pit)}.{delta !== null && ` ${delta >= 0 ? 'Tăng' : 'Giảm'} ${pct(Math.abs(delta))} so với tháng ${monthLabel(d.prev!.month)}.`}</p>
                        <Bar value={p.headcount ? (p.paid_count / p.headcount) * 100 : 0} tone="ok" />
                        <div className={s.heroFoot}><span>Đã chi {p.paid_count}/{p.headcount} phiếu</span><span>Lương cơ sở {vnd(d.base_salary)}</span></div>
                    </>) : (<>
                        <h2>Chưa có số liệu lương</h2>
                        <p>{p ? 'Bảng lương đã tạo nhưng chưa tính. Hãy kiểm tra chấm công, thưởng và khấu trừ rồi bấm Tính lương.' : 'Tạo bảng lương cho tháng này để hệ thống tính lương từ hồ sơ, giờ dạy và chấm công thật.'}</p>
                    </>)}
                </div>
                <div className={s.heroSide}>
                    <button className={`${s.btn} ${s.light}`} onClick={() => pay.goTab('periods')}><Icon name="wallet" size={16} /> Mở bảng lương</button>
                    <button className={`${s.btn} ${s.ghostLight}`} onClick={() => pay.goTab('timekeeping')}><Icon name="calendar" size={16} /> Chấm công tháng</button>
                    <button className={`${s.btn} ${s.ghostLight}`} onClick={() => pay.goTab('staff')}><Icon name="users" size={16} /> Hồ sơ lương</button>
                </div>
            </section>

            <div className={s.stats}>
                <Stat icon="users" tone="info" label="Giáo viên hưởng lương" value={`${d.headcount} người`} sub={d.profiles.inactive ? `${d.profiles.inactive} người tạm dừng` : 'Tất cả đang hưởng lương'} onClick={() => pay.goTab('staff')} />
                <Stat icon="coin" tone="ok" label="Tổng thu nhập" value={p ? short(p.gross) + 'đ' : '—'} sub={p && p.headcount ? `Bình quân ${short(p.gross / p.headcount)}đ/người` : 'Chưa tính'} onClick={() => pay.goTab('periods')} />
                <Stat icon="wallet" tone="ok" label="Thực lĩnh" value={p ? short(p.net) + 'đ' : '—'} sub={p && p.headcount ? `Bình quân ${short(p.net / p.headcount)}đ/người` : 'Chưa tính'} onClick={() => pay.goTab('periods')} />
                <Stat icon="shield" tone="warn" label="Bảo hiểm khấu trừ" value={p ? short(p.insurance) + 'đ' : '—'} sub="BHXH, BHYT, BHTN phần người lao động" onClick={() => pay.goTab('reports')} />
                <Stat icon="receipt" tone="danger" label="Thuế TNCN" value={p ? short(p.pit) + 'đ' : '—'} sub={p && p.pit === 0 && p.headcount ? 'Thu nhập chưa vượt mức giảm trừ' : 'Đã khấu trừ tại nguồn'} onClick={() => pay.goTab('reports')} />
                <Stat icon="alert" tone={d.profiles.unverified ? 'warn' : 'ok'} label="Hồ sơ chưa đối chiếu" value={`${d.profiles.unverified} hồ sơ`} sub={d.profiles.no_bank ? `${d.profiles.no_bank} chưa có số tài khoản` : 'Đã đủ số tài khoản'} onClick={() => pay.goTab('staff', 'unverified')} />
            </div>

            <div className={s.grid2}>
                <Card title="Quỹ lương theo tháng" sub="Cột nhạt: tổng thu nhập · Cột đậm: thực lĩnh" right={<Chip tone="info">{d.trend.length} kỳ gần nhất</Chip>}>
                    {d.trend.length === 0 ? <Empty icon="chart" title="Chưa có kỳ lương nào được tính" hint="Biểu đồ xuất hiện sau khi tính bảng lương đầu tiên." /> : <PayChart data={d.trend} />}
                </Card>
                <Card title="Thông báo hệ thống" sub={`${d.alerts.length} mục cần chú ý`}>
                    {d.alerts.length === 0 ? <Empty icon="check" title="Không có cảnh báo" hint="Mọi chỉ số đang ổn định." /> : (
                        <ul className={s.alerts}>{d.alerts.map((a, i) => (
                            <li key={i}><button className={`${s.alert} ${s['al_' + a.tone]}`} onClick={() => pay.goTab(a.tab, a.tab === 'staff' ? 'unverified' : '')}>
                                <span className={s.alertIcon}><Icon name={a.tone === 'info' ? 'info' : 'alert'} size={18} /></span><span><b>{a.title}</b><small>{a.text}</small></span><Icon name="arrow" size={15} />
                            </button></li>
                        ))}</ul>
                    )}
                </Card>
            </div>

            <div className={s.grid3}>
                <Card title="Cơ cấu thu nhập" sub="Tỷ trọng từng khoản trong tổng thu nhập">
                    {!d.structure || totalStruct === 0 ? <Empty title="Chưa có dữ liệu" /> : STRUCT.filter((r) => d.structure![r.key] > 0).map((r) => (
                        <div key={r.key} className={s.hrow}><div><b>{r.label}</b><small>{short(d.structure![r.key])}đ</small></div><div className={s.hbar}><Bar value={(d.structure![r.key] / totalStruct) * 100} tone="info" /><em>{pct((d.structure![r.key] / totalStruct) * 100)}</em></div></div>
                    ))}
                </Card>
                <Card title="Quỹ lương theo tổ bộ môn" sub="Theo tổng thu nhập">
                    {d.by_subject.length === 0 ? <Empty title="Chưa có dữ liệu" /> : <Donut rows={d.by_subject.map((x) => ({ label: x.label, value: x.gross })).slice(0, 5)} center={String(d.headcount)} sub="giáo viên" />}
                </Card>
                <Card title="Thu nhập cao nhất tháng" sub="Thực lĩnh, kèm dạy vượt giờ nếu có" flush>
                    {d.top.length === 0 ? <Empty title="Chưa có dữ liệu" /> : <table className={s.table}><tbody>{d.top.map((t) => <tr key={t.id} className={s.click} onClick={() => pay.openSlip(t.id)}><td><b>{t.full_name}</b><small className={s.sub}>{t.subject ?? '—'}</small></td><td className={s.r}><b>{num(t.net)}đ</b></td></tr>)}</tbody></table>}
                </Card>
            </div>
        </div>
    );
}