'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Bar, Card, Chip, Empty, ErrorBox, Icon, Skeleton, Stat, useAsync } from '@/modules/accountant/dashboard/ui';
import { payApi } from '../api';
import { usePay } from '../ctx';
import type { Teaching } from '../types';

export default function TeachingTab() {
    const pay = usePay(); const st = useAsync<Teaching>(); const [q, setQ] = useState(''); const [f, setF] = useState<'' | 'over' | 'under' | 'home'>('');
    const load = () => st.run(() => payApi.teaching(pay.yearId));
    useEffect(() => { load(); }, [pay.yearId, pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    const d = st.data;
    if (!d) return <div className={s.stack}><Skeleton h={100} /><Skeleton h={340} /></div>;
    const rows = d.items.filter((r) => (!q || r.full_name.toLowerCase().includes(q.toLowerCase()) || r.code.toLowerCase().includes(q.toLowerCase())) && (f === '' || (f === 'over' && r.diff > 0) || (f === 'under' && r.diff < 0) || (f === 'home' && !!r.homeroom)));
    const max = Math.max(d.quota_week + 4, ...d.items.map((r) => r.periods));
    return (
        <div className={s.stack}>
            <div className={s.stats}>
                <Stat icon="users" tone="info" label="Giáo viên có lịch dạy" value={`${d.summary.teachers} người`} sub={`${d.items.filter((r) => r.homeroom).length} giáo viên chủ nhiệm`} />
                <Stat icon="clock" tone="ok" label="Tổng tiết dạy/tuần" value={`${d.summary.periods} tiết`} sub="Theo thời khóa biểu của năm học" />
                <Stat icon="coin" tone="warn" label="Dạy vượt định mức" value={`${d.summary.over} người`} sub="Được tính tiền dạy vượt giờ" onClick={() => setF('over')} />
                <Stat icon="info" tone="mute" label="Dưới định mức" value={`${d.summary.under} người`} sub="Không bị trừ lương" onClick={() => setF('under')} />
            </div>
            <div className={s.infoLine}><Icon name="info" size={15} /> Định mức {d.quota_week} tiết/tuần, giáo viên chủ nhiệm giảm {d.homeroom_reduce} tiết. Số tiết lấy trực tiếp từ thời khóa biểu thật; khi tính lương, phần vượt định mức được trả theo công thức ở tab Cài đặt.</div>
            <Card title="Giờ dạy từng giáo viên" sub="So với định mức tiết/tuần">
                <div className={s.filters}>
                    <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Tìm giáo viên…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                    <select className={s.input} value={f} onChange={(e) => setF(e.target.value as typeof f)} aria-label="Lọc"><option value="">Tất cả</option><option value="over">Vượt định mức</option><option value="under">Dưới định mức</option><option value="home">Giáo viên chủ nhiệm</option></select>
                </div>
                {rows.length === 0 ? <Empty icon="clock" title="Không có giáo viên phù hợp" /> : (
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Giáo viên</th><th>Bộ môn</th><th>Chủ nhiệm</th><th className={s.r}>Số lớp</th><th style={{ minWidth: 180 }}>Tiết/tuần</th><th className={s.r}>Định mức</th><th>Chênh lệch</th></tr></thead>
                        <tbody>{rows.map((r) => (
                            <tr key={r.teacher_id}>
                                <td><b>{r.full_name}</b><small className={s.sub}>{r.code}</small></td><td>{r.subject ?? '—'}</td><td>{r.homeroom ? `Lớp ${r.homeroom}` : '—'}</td><td className={s.r}>{r.classes}</td>
                                <td><div className={s.hbar}><Bar value={(r.periods / max) * 100} tone={r.diff > 0 ? 'warn' : 'info'} target={(r.quota / max) * 100} /><em>{r.periods}</em></div></td>
                                <td className={s.r}>{r.quota}</td><td><Chip tone={r.diff > 0 ? 'warn' : r.diff === 0 ? 'ok' : 'mute'}>{r.diff > 0 ? `Vượt ${r.diff} tiết` : r.diff === 0 ? 'Đủ định mức' : `Thiếu ${-r.diff} tiết`}</Chip></td>
                            </tr>))}</tbody>
                    </table></div>
                )}
            </Card>
        </div>
    );
}