'use client';
import { useEffect, useMemo, useState } from 'react';
import { dashboardService, errMsg } from './dashboardService';
import { Progress, Skeleton } from './ui';

const tone = (v: number | null) => (v == null ? '' : v >= 8 ? 'ok' : v >= 6.5 ? 'sky' : v >= 5 ? 'warn' : 'bad');

export default function ClassDrawer({ classId, onClose }: { classId: number; onClose: () => void }) {
    const [data, setData] = useState<any>(null); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [onlyRisk, setOnlyRisk] = useState(false);

    useEffect(() => {
        let live = true; setData(null); setErr('');
        dashboardService.classDetail(classId).then((d) => live && setData(d)).catch((e) => live && setErr(errMsg(e)));
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', esc);
        return () => { live = false; window.removeEventListener('keydown', esc); };
    }, [classId, onClose]);

    const rows = useMemo(() => (data?.students || []).filter((s: any) =>
        (!onlyRisk || s.risk.length) && (!q || (s.name + ' ' + s.code).toLowerCase().includes(q.toLowerCase()))), [data, q, onlyRisk]);
    const dist = data?.summary?.dist;
    const total = dist ? dist.gioi + dist.kha + dist.tb + dist.yeu + dist.chua : 0;

    return (
        <div className="td-drawer-bg" onClick={onClose}>
            <aside className="td-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <header>
                    <div>
                        <h2>Lớp {data?.class?.name || '…'}</h2>
                        <p>{data ? `${data.subjects.join(', ') || 'Chủ nhiệm'} · HK${data.semester} · Phòng ${data.class.room || '—'} · GVCN: ${data.class.homeroom_name || '—'}` : 'Đang tải…'}</p>
                    </div>
                    <button type="button" className="td-x big" onClick={onClose} aria-label="Đóng">×</button>
                </header>
                {err && <div className="td-alert">{err}</div>}
                {!data && !err && <div style={{ padding: 20 }}><Skeleton h={200} /></div>}
                {data && (
                    <>
                        <div className="td-drawer-kpi">
                            <div><b>{data.summary.students}</b><span>Học sinh</span></div>
                            <div><b>{data.summary.gpa ?? '–'}</b><span>ĐTB lớp</span></div>
                            <div><b className="bad">{data.summary.at_risk}</b><span>Cần chú ý</span></div>
                        </div>
                        <div className="td-dist">
                            {[['gioi', 'Giỏi', '#059669'], ['kha', 'Khá', '#0ea5e9'], ['tb', 'TB', '#f59e0b'], ['yeu', 'Yếu', '#e11d48'], ['chua', 'Chưa có', '#cbd5e1']].map(([k, l, c]) => (
                                <div key={k} title={`${l}: ${dist[k]}`} style={{ flex: Math.max(dist[k], 0.001), background: c }} />
                            ))}
                        </div>
                        <div className="td-dist-l">{[['gioi', 'Giỏi'], ['kha', 'Khá'], ['tb', 'TB'], ['yeu', 'Yếu'], ['chua', 'Chưa có']].map(([k, l]) => <span key={k}>{l}: <b>{dist[k]}</b>{total ? ` (${Math.round((dist[k] * 100) / total)}%)` : ''}</span>)}</div>
                        <div className="td-drawer-tools">
                            <input placeholder="Tìm học sinh theo tên / mã…" value={q} onChange={(e) => setQ(e.target.value)} />
                            <button type="button" className={`td-chip ${onlyRisk ? 'on' : ''}`} onClick={() => setOnlyRisk(!onlyRisk)}>Chỉ học sinh cần chú ý</button>
                        </div>
                        <div className="td-tbl-wrap">
                            <table className="td-tbl">
                                <thead><tr><th>Mã</th><th>Họ tên</th><th>TX1</th><th>TX2</th><th>GK</th><th>CK</th><th>TBM</th><th>Chuyên cần</th><th>Cảnh báo</th></tr></thead>
                                <tbody>
                                {rows.map((s: any) => (
                                    <tr key={s.id}>
                                        <td className="mono">{s.code}</td><td><b>{s.name}</b></td>
                                        <td>{s.tx1 ?? '–'}</td><td>{s.tx2 ?? '–'}</td><td>{s.gk ?? '–'}</td><td>{s.ck ?? '–'}</td>
                                        <td><span className={`td-score ${tone(s.tbm)}`}>{s.tbm ?? '–'}</span></td>
                                        <td style={{ minWidth: 90 }}>{s.att_rate == null ? '–' : <><small>{s.att_rate}%</small><Progress value={s.att_rate} color={s.att_rate < 90 ? '#f59e0b' : '#059669'} /></>}</td>
                                        <td>{s.risk.map((r: string) => <em key={r} className="td-tag rose">{r}</em>)}</td>
                                    </tr>
                                ))}
                                {!rows.length && <tr><td colSpan={9} className="td-empty">Không có học sinh phù hợp.</td></tr>}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </aside>
        </div>
    );
}