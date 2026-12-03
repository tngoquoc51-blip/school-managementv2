'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import a from '../attendance.module.css';
import { Avatar, Badge, Empty, Spinner } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { monthLabel, RISK } from '../format';
import { Ico, RateBar, StatCard } from '../ui';
import type { StudentsResponse, StudentStat } from '../types';

type SortKey = 'name' | 'rate' | 'unexcused' | 'late' | 'streak';
type Quick = 'all' | 'risk' | 'streak' | 'late';

export default function StudentsTab({ version, onOpen, onData }: {
    version: number; onOpen: (id: number) => void; onData: (s: StudentStat[]) => void;
}) {
    const n = useNotify();
    const [data, setData] = useState<StudentsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [q, setQ] = useState('');
    const [quick, setQuick] = useState<Quick>('all');
    const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: 'name', dir: 1 });

    const load = useCallback(async () => {
        setLoading(true);
        try { const r = await attApi.students(); setData(r); onData(r.data); } catch (e) { n.error(errText(e)); } finally { setLoading(false); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { load(); }, [load, version]);

    const rows = useMemo(() => {
        if (!data) return [];
        const t = q.trim().toLowerCase();
        const list = data.data.filter((r) => {
            if (t && !`${r.name} ${r.code}`.toLowerCase().includes(t)) return false;
            if (quick === 'risk') return r.risk.length > 0;
            if (quick === 'streak') return r.streak > 0;
            if (quick === 'late') return r.month.late > 0;
            return true;
        });
        const val = (r: StudentStat): number | string => {
            switch (sort.k) {
                case 'rate': return r.rate ?? 101;
                case 'unexcused': return r.month.unexcused;
                case 'late': return r.month.late;
                case 'streak': return r.streak;
                default: return 0;
            }
        };
        if (sort.k !== 'name') list.sort((x, y) => ((val(x) as number) - (val(y) as number)) * sort.dir);
        return list;
    }, [data, q, quick, sort]);

    if (loading && !data) return <Spinner label="Đang tổng hợp chuyên cần…" />;
    if (!data) return <Empty icon="alert" title="Không tải được dữ liệu" action={<button className={a.btnPrimary} onClick={load}>Tải lại</button>} />;

    const all = data.data;
    const risky = all.filter((r) => r.risk.length).length;
    const avg = all.filter((r) => r.rate !== null);
    const classRate = avg.length ? Math.round((avg.reduce((s, r) => s + (r.rate as number), 0) * 10) / avg.length) / 10 : null;
    const th = (k: SortKey, label: string) => (
        <th className="sortable" style={{ cursor: 'pointer' }} onClick={() => setSort((s) => (s.k === k ? { k, dir: (-s.dir as 1 | -1) } : { k, dir: k === 'rate' ? 1 : -1 }))}>
            {label}{sort.k === k && (sort.dir === 1 ? ' ▲' : ' ▼')}
        </th>
    );

    return (
        <>
            <div className={a.stats}>
                <StatCard icon="users" tone="info" value={all.length} label="Học sinh" onClick={() => setQuick('all')} active={quick === 'all'} />
                <StatCard icon="trend" tone="ok" value={classRate === null ? '—' : `${classRate}%`} label="Chuyên cần TB cả năm" />
                <StatCard icon="alert" tone="bad" value={risky} label="Học sinh cần chú ý" onClick={() => setQuick('risk')} active={quick === 'risk'} />
                <StatCard icon="xmark" tone="warn" value={all.filter((r) => r.streak > 0).length} label="Đang vắng liên tiếp" onClick={() => setQuick('streak')} active={quick === 'streak'} />
                <StatCard icon="clock" tone="violet" value={all.filter((r) => r.month.late > 0).length} label={`Đi muộn ${monthLabel(data.month).toLowerCase()}`} onClick={() => setQuick('late')} active={quick === 'late'} />
            </div>

            <section className={a.panel}>
                <div className={a.panelHead}>
                    <div><h3>Chuyên cần từng học sinh</h3><span className={a.sub}>Số liệu cả năm học · cột tháng tính theo {monthLabel(data.month).toLowerCase()}</span></div>
                    <div className={a.search}><Ico name="search" size={16} /><input className={a.input} placeholder="Tìm học sinh…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                </div>
                <div className={a.tableWrap}>
                    <table className={a.table}>
                        <thead>
                        <tr>
                            <th>Học sinh</th>
                            {th('rate', 'Chuyên cần')}
                            <th className="num">Có mặt</th><th className="num">Muộn</th><th className="num">Có phép</th><th className="num">Không phép</th>
                            {th('unexcused', 'KP tháng')}{th('late', 'Muộn tháng')}{th('streak', 'Vắng liên tiếp')}
                            <th>Cảnh báo</th>
                        </tr>
                        </thead>
                        <tbody>
                        {rows.length === 0 && <tr><td colSpan={10}><Empty title="Không có học sinh phù hợp" /></td></tr>}
                        {rows.map((r) => (
                            <tr key={r.id} className="clickable" onClick={() => onOpen(r.id)}>
                                <td>
                                    <div className={a.who}><Avatar name={r.name} gender={r.gender as any} size={34} /><span><b>{r.name}</b><small>{r.code}</small></span></div>
                                </td>
                                <td><RateBar value={r.rate} /></td>
                                <td className={a.num}>{r.present}</td><td className={a.num}>{r.late}</td><td className={a.num}>{r.excused}</td><td className={a.num}>{r.unexcused}</td>
                                <td className={a.num}>{r.month.unexcused}</td><td className={a.num}>{r.month.late}</td>
                                <td className={a.num}>{r.streak > 0 ? <Badge tone={r.streak >= data.settings.consecutive_absent ? 'bad' : 'warn'}>{r.streak}</Badge> : '—'}</td>
                                <td>
                                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                        {r.risk.map((k) => <Badge key={k} tone="bad">{RISK[k]}</Badge>)}
                                        {r.open_cases > 0 && <Badge tone="violet" icon="archive">Hồ sơ {r.open_cases}</Badge>}
                                    </div>
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </>
    );
}