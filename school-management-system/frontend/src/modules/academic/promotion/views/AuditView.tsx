'use client';

import { useState } from 'react';
import s from '../promotion.module.css';
import { api } from '../api';
import { ACTIONS, FINAL, fmtDateTime } from '../format';
import { useLoad } from '../hooks';
import type { Meta } from '../types';
import { Card, Empty, ErrorBox, Ico, Pill, Skeleton } from '../ui';

export default function AuditView({ meta, yearId, refreshKey }: { meta: Meta; yearId: number; refreshKey: number }) {
    const [page, setPage] = useState(1);
    const [cls, setCls] = useState(0);
    const { data, err, reload } = useLoad(() => api.audits(yearId, page, cls || null), [yearId, page, cls, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={8} />;
    const tone = (a: string) => (a === 'lock' ? 'violet' : a === 'unlock' ? 'warn' : a.startsWith('retake') ? 'info' : a === 'auto' ? 'ok' : 'good') as 'violet' | 'warn' | 'info' | 'ok' | 'good';
    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <b style={{ fontSize: 18 }}>{data.total} thao tác</b><span className={s.spacer} />
                <select className={s.select} value={cls} onChange={(e) => { setCls(Number(e.target.value)); setPage(1); }}>
                    <option value={0}>Tất cả các lớp</option>{meta.classes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
            </div>
            <Card>
                {data.rows.length === 0 ? <Empty text="Chưa có thao tác nào được ghi nhận." icon="history" /> : (
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Đối tượng</th><th>Thay đổi</th><th>Ghi chú</th></tr></thead><tbody>
                    {data.rows.map((a, i) => (
                        <tr key={a.id ?? i}><td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(a.created_at)}</td><td>{a.actor ?? '—'}</td>
                            <td><Pill tone={tone(a.action)}>{ACTIONS[a.action] ?? a.action}</Pill></td>
                            <td>{a.student ? <>{a.student}<small className={s.sub}>{a.class_name} · {a.code}</small></> : <>Lớp {a.class_name ?? '—'}</>}</td>
                            <td>{a.from_value || a.to_value ? `${FINAL[a.from_value ?? ''] ?? a.from_value ?? '—'} → ${FINAL[a.to_value ?? ''] ?? a.to_value ?? '—'}` : '—'}</td>
                            <td className={s.muted}>{a.note ?? ''}</td></tr>
                    ))}
                    </tbody></table></div>
                )}
                {data.pages > 1 && (
                    <div className={s.pager}>
                        <button className={s.iconBtn} disabled={page <= 1} onClick={() => setPage(page - 1)}><Ico name="chevL" /></button>
                        <span>Trang {data.page}/{data.pages}</span>
                        <button className={s.iconBtn} disabled={page >= data.pages} onClick={() => setPage(page + 1)}><Ico name="chevR" /></button>
                    </div>
                )}
            </Card>
        </div>
    );
}