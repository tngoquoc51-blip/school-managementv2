// Đặt tại: frontend/src/modules/academic/assignments/views/OverviewView.tsx
'use client';
import { fmtDT } from '@/app/academic/_components/ui';
import { ACTION, Card, Ctx, Empty, Kpi, Skel, subjColor } from '../ui';

export default function OverviewView({ ctx, ov }: { ctx: Ctx; ov: any }) {
    if (!ov) return <Skel rows={6} />;
    const k = ov.kpi, lim = ctx.meta.limits;
    const maxN = Math.max(1, ...ov.histogram.map((h: any) => h.teachers));
    const lv = k.levels, tot = Math.max(1, lv.free + lv.under + lv.ok + lv.high + lv.over);
    const seg = [['Thiếu giờ', lv.under, '#0284c7'], ['Đủ giờ', lv.ok, '#10b981'], ['Gần tối đa', lv.high, '#f59e0b'], ['Quá tải', lv.over, '#e11d48'], ['Chưa dạy', lv.free, '#94a3b8']] as [string, number, string][];
    return (
        <>
            <div className="as-kpis">
                <Kpi icon="🏫" label="Lớp đã phân công" value={`${k.classes - k.empty_classes}/${k.classes}`} sub={`${k.assignments} lượt phân công`} onClick={() => ctx.go('classes')} />
                <Kpi icon="👩‍🏫" tone="green" label="Giáo viên đang dạy" value={`${k.teaching}/${k.teachers}`} sub="trên tổng giáo viên hoạt động" onClick={() => ctx.go('teachers')} />
                <Kpi icon="⏱️" tone="violet" label="Tiết/tuần trung bình" value={k.avg_periods} sub={`Định mức ${lim.std} · tối đa ${lim.max}`} onClick={() => ctx.go('suggest')} />
                <Kpi icon="⚠️" tone={k.conflicts ? 'red' : 'green'} label="Trùng lịch giảng dạy" value={k.conflicts} sub={k.conflicts ? 'Cần xử lý ngay' : 'Không có xung đột'} onClick={() => ctx.go('conflicts')} />
                <Kpi icon="🧩" tone={k.missing + k.unqualified + k.inactive ? 'amber' : 'green'} label="Phân công cần rà soát" value={k.missing + k.unqualified + k.inactive} sub={`${k.missing} thiếu môn · ${k.unqualified} sai chuyên môn`} onClick={() => ctx.go('matrix')} />
            </div>

            <div className="as-cols as-c32">
                <Card title="Phân bố tải giảng dạy (số giáo viên theo tiết/tuần)" right={<button className="as-btn sm" onClick={() => ctx.go('suggest')}>⚖️ Cân bằng tải</button>}>
                    <div className="as-hist">
                        {ov.histogram.map((h: any) => {
                            const c = h.periods > lim.max ? 'over' : h.periods >= lim.max - 1 ? 'high' : h.periods >= lim.min ? 'ok' : '';
                            return <div key={h.periods}>{h.teachers}<i className={c} style={{ height: `${(h.teachers / maxN) * 85}%` }} /><small>{h.periods}t</small></div>;
                        })}
                    </div>
                    <div className="as-stack">{seg.map(([l, n, c]) => n > 0 && <i key={l} style={{ width: `${(n / tot) * 100}%`, background: c }} title={`${l}: ${n}`} />)}</div>
                    <div className="as-legend">{seg.map(([l, n, c]) => <span key={l} style={{ ['--c' as any]: c }}>{l}: <b>{n}</b></span>)}</div>
                </Card>
                <Card title="Thông báo hệ thống">
                    <div className="as-alerts">
                        {ov.alerts.map((a: any, i: number) => (
                            <button key={i} className={`as-alert ${a.level}`} onClick={() => ctx.go(a.tab)}>
                                <i>{a.level === 'danger' ? '🔴' : a.level === 'warn' ? '🟠' : a.level === 'ok' ? '🟢' : '🔵'}</i>
                                <div><b>{a.title}</b><span>{a.text}</span></div>
                            </button>
                        ))}
                    </div>
                </Card>
            </div>

            <div style={{ height: 14 }} />
            <div className="as-cols as-c32">
                <Card title="Độ phủ theo môn học">
                    <div className="as-tw"><table className="as-t">
                        <thead><tr><th>Môn</th><th className="n">Tiết/tuần</th><th className="n">Số lớp</th><th className="n">GV đang dạy</th><th className="n">GV đủ chuyên môn</th></tr></thead>
                        <tbody>{ov.by_subject.map((s: any) => (
                            <tr key={s.id} className="click" onClick={() => ctx.go('teachers', { subject_id: s.id })}>
                                <td><span className="as-dot" style={{ background: subjColor(s.color) }} /><b>{s.name}</b></td>
                                <td className="n">{s.periods}</td><td className="n">{s.classes}</td><td className="n">{s.teachers}</td>
                                <td className="n"><span className={`as-pill ${s.qualified <= s.teachers ? 'a' : 'g'}`}>{s.qualified}</span></td>
                            </tr>))}</tbody>
                    </table></div>
                </Card>
                <Card title="Thao tác gần đây" right={<button className="as-btn sm" onClick={() => ctx.go('history')}>Xem tất cả</button>}>
                    {ov.recent.length === 0 ? <Empty text="Chưa có thao tác phân công nào." /> : (
                        <div className="as-alerts">{ov.recent.map((r: any) => (
                            <div key={r.id} className="as-alert info" style={{ cursor: 'default' }}>
                                <i>🕘</i><div><b>{ACTION[r.action] ?? r.action} · Lớp {r.class_name}</b>
                                <span>{r.d?.subject}{r.d?.fromName ? `: ${r.d.fromName} → ${r.d.toName}` : ''}<br />{r.staff ?? 'Hệ thống'} · {fmtDT(r.created_at)}</span></div>
                            </div>))}</div>
                    )}
                </Card>
            </div>
        </>
    );
}