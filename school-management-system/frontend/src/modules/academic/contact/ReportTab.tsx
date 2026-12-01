'use client';

import { useEffect, useState } from 'react';
import { academicContact } from '@/services/academicContact';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Bar, Empty, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { dm, downloadCsv } from '@/modules/admin/exams/lib';
import { useNotify } from './ui';
import { errMsg, span } from './lib';
import type { CtCtx } from './lib';

export default function ReportTab({ ctx }: { ctx: CtCtx }) {
    const notify = useNotify();
    const [days, setDays] = useState(30);
    const [d, setD] = useState<any>(null);
    useEffect(() => { setD(null); academicContact.report(days).then((r) => setD(r.data)).catch((e) => { notify('err', 'Không tạo được báo cáo', errMsg(e)); setD({ total: 0, series: [], topics: [], staff: [] }); }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [days, ctx.tick]);

    const exportCsv = () => {
        if (!d) return;
        downloadCsv(`bao-cao-lien-he-${days}-ngay.csv`, [['BÁO CÁO TIN NHẮN LIÊN HỆ', `${days} ngày gần nhất`], [], ['Chủ đề', 'Số tin', 'Đã trả lời', 'Phản hồi TB (phút)'], ...d.topics.map((t: any) => [t.topic, t.n, t.done, t.avg_min == null ? '' : Math.round(t.avg_min)]), [], ['Nhân viên', 'Được giao', 'Đã xong'], ...d.staff.map((s: any) => [s.name, s.n, s.done])]);
        notify('ok', 'Đã xuất file Excel (CSV)');
    };
    if (!d) return <Spinner />;
    const max = Math.max(1, ...d.series.map((x: any) => x.n)); const tmax = Math.max(1, ...d.topics.map((x: any) => x.n));

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card"><div className="ex-bar-row"><div className="ct-seg">{[7, 30, 90, 365].map((n) => <button key={n} className={days === n ? 'on' : ''} onClick={() => setDays(n)}>{n === 365 ? '1 năm' : `${n} ngày`}</button>)}</div><div className="ex-grow" /><button className="ex-btn pri" onClick={exportCsv}><Icon name="download" size={15} />Xuất Excel</button></div></div>
            {d.total === 0 ? <div className="ex-card"><Empty icon="chart" title="Chưa có dữ liệu" text="Không có tin nhắn nào trong khoảng thời gian đã chọn." /></div> : (
                <>
                    <div className="ex-kpis">
                        <Kpi tone="indigo" icon="list" label="Tổng tin nhắn" value={d.total} hint={`${d.spam} spam`} />
                        <Kpi tone="green" icon="check" label="Đã trả lời" value={d.answered} hint={`${d.done} tin đã đóng`} />
                        <Kpi tone="cyan" icon="history" label="Phản hồi trung bình" value={<span style={{ fontSize: 22 }}>{span(d.avg_response_minutes)}</span>} />
                        <Kpi tone={d.sla_rate != null && d.sla_rate < 80 ? 'amber' : 'green'} icon="chart" label={`Đúng cam kết ${d.sla_hours} giờ`} value={d.sla_rate == null ? '—' : `${d.sla_rate}%`} hint="Tỉ lệ trả lời đầu trong thời hạn" />
                    </div>
                    <div className="ex-card"><div className="ex-card-h"><h3>Số tin theo thời gian</h3></div>
                        <div className="ct-bars">{d.series.map((x: any) => <div key={x.date} className="ct-bar" title={`${x.date}: ${x.n}`}><b>{x.n || ''}</b><i style={{ height: `${Math.max(x.n ? 8 : 2, (x.n / max) * 100)}%` }} /><span>{d.series.length > 40 ? '' : dm(x.date)}</span></div>)}</div></div>
                    <div className="ex-cols">
                        <div className="ex-card"><div className="ex-card-h"><h3>Theo chủ đề</h3></div>
                            <div className="ex-tw"><table className="ex-t" style={{ minWidth: 0 }}><thead><tr><th>Chủ đề</th><th>Số tin</th><th>Đã trả lời</th><th>Phản hồi TB</th></tr></thead><tbody>{d.topics.map((t: any) => (
                                <tr key={t.topic}><td><b>{t.topic}</b></td><td><div className="ex-prog"><Bar value={(t.n / tmax) * 100} /><span>{t.n}</span></div></td><td>{t.done}</td><td>{span(t.avg_min == null ? null : Math.round(t.avg_min))}</td></tr>))}</tbody></table></div></div>
                        <div className="ex-card"><div className="ex-card-h"><h3>Theo người phụ trách</h3></div>
                            {d.staff.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có tin nào được giao.</p> : <div className="ex-tw"><table className="ex-t" style={{ minWidth: 0 }}><thead><tr><th>Nhân viên</th><th>Được giao</th><th>Đã xong</th></tr></thead><tbody>{d.staff.map((s: any) => <tr key={s.name}><td><b>{s.name}</b></td><td>{s.n}</td><td>{s.done}</td></tr>)}</tbody></table></div>}</div>
                    </div>
                </>
            )}
        </div>
    );
}