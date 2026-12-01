'use client';

import { useEffect, useState } from 'react';
import { Donut } from '@/modules/homeroom/awards/components/Charts';
import { useToast } from '@/modules/homeroom/awards/components/Toast';
import { Empty, PageSkeleton } from '@/modules/homeroom/awards/components/ui';
import { fmtDate } from '@/modules/homeroom/awards/utils';
import { errMsg, refundApi } from '../refundService';
import type { Ctx, Overview } from '../types';
import R, { RName } from './ricons';
import { StatusBadge, vnd, vndShort } from './shared';

const COLORS = ['#0ea5e9', '#0f8b72', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6', '#64748b'];

export default function OverviewView({ ctx }: { ctx: Ctx }) {
    const { meta, tick, goto, newRequest, openRequest } = ctx;
    const toast = useToast();
    const [o, setO] = useState<Overview | null>(null);

    useEffect(() => { refundApi.overview().then(setO).catch((e) => toast.error('Không tải được tổng quan', errMsg(e))); }, [tick, toast]);
    if (!o) return <PageSkeleton />;

    const maxTrend = Math.max(1, ...o.trend.map((t) => Math.max(t.requested, t.paid)));
    const totalReason = o.by_reason.reduce((a, b) => a + b.amount, 0);

    return (
        <div className="emu-page">
            <section className="rf-hero">
                <div style={{ flex: 1, minWidth: 260 }}>
                    <div className="emu-badge" style={{ marginBottom: 10 }}><R name="shield" size={13} /> Kế toán · Hoàn trả</div>
                    <h2>Quản lý hoàn trả học phí</h2>
                    <p>Lập đề nghị → duyệt → chi tiền → ghi sổ. Mọi bước đều được lưu vết và đối soát với hóa đơn, ví học sinh.</p>
                </div>
                <div className="emu-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(120px, 1fr))', gap: 16, textAlign: 'center' }}>
                    {[['Chờ duyệt', o.counts.pending], ['Chờ chi', o.counts.approved], ['Đã chi tháng này', vndShort(o.paid_this_month)]].map(([k, v]) => <div key={String(k)}><div style={{ fontSize: 28, fontWeight: 800 }}>{v}</div><div style={{ fontSize: 12, opacity: .85 }}>{k}</div></div>)}
                </div>
                <div className="emu-col"><button className="emu-btn gold" onClick={() => newRequest()}><R name="plus" /> Lập đề nghị hoàn trả</button><button className="emu-btn" onClick={() => goto('suggest')}><R name="sparkles" /> Xem gợi ý ({o.suggestions})</button></div>
            </section>

            {(o.overdue > 0 || o.need_bgh > 0 || o.suggestions > 0) && (
                <div className="emu-col" style={{ gap: 8 }}>
                    {o.overdue > 0 && <div className="rf-alert bad"><R name="clock" /> {o.overdue} phiếu chờ duyệt quá {o.settings.sla_days} ngày. <button className="emu-btn sm" style={{ marginLeft: 'auto' }} onClick={() => goto('approve')}>Xử lý ngay</button></div>}
                    {o.need_bgh > 0 && <div className="rf-alert"><R name="shield" /> {o.need_bgh} phiếu từ {vnd(o.settings.approval_threshold)} trở lên đang chờ Hiệu trưởng / Phó hiệu trưởng duyệt.</div>}
                    {o.suggestions > 0 && <div className="rf-alert"><R name="sparkles" /> Hệ thống phát hiện {o.suggestions} hóa đơn học sinh nộp thừa chưa có phiếu hoàn. <button className="emu-btn sm" style={{ marginLeft: 'auto' }} onClick={() => goto('suggest')}>Xem danh sách</button></div>}
                </div>
            )}

            <div className="rf-tiles">
                {([
                    { k: 'requests', t: 'Phiếu hoàn trả', d: 'Tìm kiếm, lọc, xem chi tiết mọi phiếu', i: 'list', c: 'var(--info)', b: 'var(--info-soft)' },
                    { k: 'suggest', t: 'Gợi ý tự động', d: 'Hóa đơn nộp thừa chưa được hoàn', i: 'sparkles', c: 'var(--gold)', b: 'var(--gold-soft)' },
                    { k: 'approve', t: 'Chờ duyệt', d: 'Duyệt hoặc từ chối hàng loạt', i: 'shield', c: 'var(--violet)', b: 'var(--violet-soft)' },
                    { k: 'pay', t: 'Chi tiền', d: 'Chi tiền mặt, chuyển khoản, ví, bù trừ', i: 'banknote', c: 'var(--ok)', b: 'var(--ok-soft)' },
                    { k: 'report', t: 'Báo cáo & Đối soát', d: 'Tổng hợp theo kỳ, xuất CSV', i: 'chart', c: 'var(--brand)', b: 'var(--brand-soft)' },
                    { k: 'settings', t: 'Cấu hình', d: 'Ngưỡng duyệt, trần, minh chứng, SLA', i: 'sliders', c: 'var(--danger)', b: 'var(--danger-soft)' },
                ] as { k: 'requests' | 'suggest' | 'approve' | 'pay' | 'report' | 'settings'; t: string; d: string; i: RName; c: string; b: string }[]).map((x) => (
                    <button key={x.k} className="rf-tile" onClick={() => goto(x.k)}><div className="ic" style={{ background: x.b, color: x.c }}><R name={x.i} size={22} /></div><div style={{ flex: 1, minWidth: 0 }}><b>{x.t}</b><span>{x.d}</span></div><R name="right" size={16} /></button>
                ))}
            </div>

            <div className="emu-grid emu-g-21">
                <div className="emu-card">
                    <div className="emu-card-h"><h3>12 tháng gần đây</h3><span className="emu-sub">đề nghị vs đã chi</span><span className="emu-spacer" /><span className="emu-badge info">Đề nghị</span><span className="emu-badge ok">Đã chi</span></div>
                    <div className="emu-card-b">
                        {o.trend.length === 0 ? <Empty icon="chart" title="Chưa có dữ liệu" /> : (
                            <div className="rf-bars">
                                {o.trend.map((t) => (
                                    <div key={t.month} className="rf-bar-col" title={`${t.month}: đề nghị ${vnd(t.requested)}, đã chi ${vnd(t.paid)}`}>
                                        <div className="rf-bar-pair"><i style={{ height: `${(t.requested / maxTrend) * 100}%`, background: 'var(--info)' }} /><i style={{ height: `${(t.paid / maxTrend) * 100}%`, background: 'var(--ok)' }} /></div>
                                        <span className="emu-muted" style={{ fontSize: 10.5 }}>{t.month.slice(5)}/{t.month.slice(2, 4)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
                <div className="emu-card">
                    <div className="emu-card-h"><h3>Theo lý do</h3></div>
                    <div className="emu-card-b emu-row" style={{ gap: 14 }}>
                        <Donut size={120} stroke={16} segments={o.by_reason.map((x, i) => ({ label: x.label, value: x.amount, color: COLORS[i % COLORS.length] }))} center={<div><b style={{ fontSize: 14 }}>{vndShort(totalReason)}</b></div>} />
                        <div className="emu-legend">{o.by_reason.length === 0 && <span className="emu-muted">Chưa có phiếu</span>}{o.by_reason.map((x, i) => <div key={x.key} style={{ fontSize: 12 }}><i className="emu-dot" style={{ background: COLORS[i % COLORS.length] }} />{x.label}<b>{x.count}</b></div>)}</div>
                    </div>
                </div>
            </div>

            <div className="emu-card">
                <div className="emu-card-h"><h3>Phiếu gần đây</h3><span className="emu-spacer" /><button className="emu-btn ghost sm" onClick={() => goto('requests')}>Xem tất cả <R name="right" size={14} /></button></div>
                <div className="emu-tw" style={{ marginTop: 10 }}>
                    {o.recent.length === 0 ? <Empty icon="receipt" title="Chưa có phiếu hoàn trả" action={<button className="emu-btn primary" onClick={() => newRequest()}><R name="plus" /> Lập phiếu đầu tiên</button>} /> : (
                        <table className="emu-table"><thead><tr><th>Mã phiếu</th><th>Học sinh</th><th>Lý do</th><th className="r">Số tiền</th><th>Trạng thái</th><th>Ngày lập</th></tr></thead>
                            <tbody>{o.recent.map((r) => <tr key={r.id} className="click" onClick={() => openRequest(r.id)}><td><b>{r.code}</b></td><td>{r.student_name}<div className="emu-muted" style={{ fontSize: 11.5 }}>{r.student_code}</div></td><td>{meta.reasons[r.reason]}</td><td className="r rf-money">{vnd(r.amount)}</td><td><StatusBadge meta={meta} status={r.status} /></td><td className="emu-num">{fmtDate(r.created_at)}</td></tr>)}</tbody></table>
                    )}
                </div>
            </div>
        </div>
    );
}