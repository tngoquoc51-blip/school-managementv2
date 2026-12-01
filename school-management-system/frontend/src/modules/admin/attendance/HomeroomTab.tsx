'use client';

import { useEffect, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Bar, Empty, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { dmy, errMsg } from '@/modules/admin/exams/lib';
import { pct, rateTone } from './lib';
import type { AtCtx } from './types';

export default function HomeroomTab({ ctx }: { ctx: AtCtx }) {
    const toast = useToast();
    const [d, setD] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const good = Number(ctx.meta.settings?.good_rate ?? 95); const warn = Number(ctx.meta.settings?.warn_rate ?? 85);

    useEffect(() => {
        setD(null);
        adminAttendance.homeroom(ctx.date).then(setD).catch((e) => { toast.error('Không tải được dữ liệu GVCN', errMsg(e)); setD({ data: [], summary: {} }); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ctx.date, ctx.tick]);

    const remind = async () => {
        setBusy(true);
        try { const r = await adminAttendance.remind({ kind: 'homeroom', date: ctx.date }); toast.success('Đã gửi nhắc điểm danh', `${r.data.count} lớp chưa điểm danh.`); ctx.bump(); }
        catch (e) { toast.error('Không gửi được', errMsg(e)); }
        setBusy(false);
    };

    if (!d) return <Spinner />;
    const s = d.summary; const missing = s.classes - s.marked;
    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-kpis">
                <Kpi tone="indigo" icon="users" label="Lớp / GVCN" value={s.classes} hint={`${s.students} học sinh`} />
                <Kpi tone={missing ? 'amber' : 'green'} icon="check" label="Đã điểm danh" value={`${s.marked}/${s.classes}`} hint={missing ? `${missing} lớp chưa điểm danh` : 'Đủ tất cả lớp'} />
                <Kpi tone="red" icon="alert" label="Vắng hôm nay" value={s.excused + s.unexcused} hint={`${s.unexcused} không phép · ${s.late} muộn`} />
                <Kpi tone="amber" icon="list" label="Đơn nghỉ chờ GVCN duyệt" value={s.pending_leaves} />
            </div>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Theo dõi 18 giáo viên chủ nhiệm – {dmy(d.date)}</h3>
                    <button className="ex-btn pri" disabled={busy || !missing || d.is_weekend} onClick={remind}><Icon name="info" size={15} />Nhắc các lớp chưa điểm danh</button></div>
                {d.data.length === 0 ? <Empty title="Chưa có lớp" /> : (
                    <div className="ex-tw"><table className="ex-t"><thead><tr><th>Lớp</th><th>GVCN</th><th>Điểm danh ngày</th><th>Số liệu</th><th>Tiết đã khóa</th><th>Chuyên cần 30 ngày</th><th>Đơn chờ</th><th /></tr></thead><tbody>
                    {d.data.map((c: any) => (
                        <tr key={c.id}>
                            <td><b>{c.name}</b><small>{c.students} HS</small></td>
                            <td><b>{c.teacher || <span className="ex-miss">Chưa có GVCN</span>}</b><small>{c.account ? `Tài khoản: ${c.account}` : c.teacher_code || ''}</small></td>
                            <td>{c.marked ? <Badge tone="green">Đã điểm danh</Badge> : <Badge tone={d.is_weekend ? 'slate' : 'red'}>Chưa điểm danh</Badge>}</td>
                            <td>{c.marked ? <div className="at-counts"><span className="present">{c.counts.present}</span><span className="late">{c.counts.late}</span><span className="excused">{c.counts.excused}</span><span className="unexcused">{c.counts.unexcused}</span></div> : '—'}</td>
                            <td>{c.lessons_total ? `${c.lessons_locked}/${c.lessons_total}` : '—'}</td>
                            <td><div className="ex-prog"><Bar value={c.rate30 ?? 0} tone={rateTone(c.rate30, good, warn) === 'green' ? 'green' : rateTone(c.rate30, good, warn) === 'amber' ? 'amber' : 'red'} /><span>{pct(c.rate30)}</span></div></td>
                            <td>{c.pending_leaves ? <Badge tone="amber">{c.pending_leaves}</Badge> : '—'}</td>
                            <td><div className="ex-acts"><button className="ex-btn sm" onClick={() => ctx.go('sheet', { classId: c.id })}>Mở điểm danh</button></div></td>
                        </tr>
                    ))}
                    </tbody></table></div>
                )}
            </div>
        </div>
    );
}