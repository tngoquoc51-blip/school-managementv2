// Đặt tại: frontend/src/modules/academic/assignments/views/HistoryView.tsx
'use client';
import { useEffect, useState } from 'react';
import { fmtDT } from '@/app/academic/_components/ui';
import { asg } from '../api';
import { ACTION, Card, Ctx, Empty, Skel } from '../ui';

export default function HistoryView({ ctx }: { ctx: Ctx }) {
    const [q, setQ] = useState(''); const [action, setAction] = useState(''); const [page, setPage] = useState(1);
    const [d, setD] = useState<any>(null);
    useEffect(() => { setPage(1); }, [q, action, ctx.year]);
    useEffect(() => {
        const h = setTimeout(() => { setD(null); asg.history(ctx.year, { q, action, page, per_page: 15 }).then(setD).catch((e) => ctx.notify(false, e.message)); }, q ? 300 : 0);
        return () => clearTimeout(h);
    }, [ctx.year, q, action, page, ctx.rev]); // eslint-disable-line
    const undo = async (r: any) => {
        if (!window.confirm(`Hoàn tác: trả môn ${r.d.subject} lớp ${r.class_name} về ${r.d.fromName}?`)) return;
        try { const x = await asg.undo(r.id); ctx.notify(true, x.message); ctx.changed(); } catch (e: any) { ctx.notify(false, e.message); }
    };
    const pages = d ? Math.max(Math.ceil(d.total / d.per_page), 1) : 1;
    return (
        <Card title="Nhật ký phân công" right={<button className="as-btn" onClick={() => asg.exportCsv('history', { year: ctx.year }).catch((e) => ctx.notify(false, e.message))}>⬇ Xuất Excel</button>}>
            <div className="as-tool">
                <input className="as-in" placeholder="🔍 Tìm lớp, giáo viên, người thực hiện…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
                <select className="as-sel" value={action} onChange={(e) => setAction(e.target.value)}><option value="">Mọi thao tác</option>
                    {Object.entries(ACTION).map(([k, v]) => <option key={k} value={k.replace('assign.', '')}>{v}</option>)}</select>
            </div>
            {!d ? <Skel rows={5} /> : d.rows.length === 0 ? <Empty text="Chưa có thao tác nào." /> : (
                <>
                    <div className="as-tw"><table className="as-t">
                        <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Lớp</th><th>Nội dung</th><th /></tr></thead>
                        <tbody>{d.rows.map((r: any) => (
                            <tr key={r.id}>
                                <td style={{ whiteSpace: 'nowrap' }}>{fmtDT(r.created_at)}</td><td>{r.staff ?? 'Hệ thống'}</td>
                                <td><span className="as-pill">{ACTION[r.action] ?? r.action}</span></td><td><b>{r.class_name}</b></td>
                                <td>{r.d.subject}{r.d.fromName ? <>: {r.d.fromName} ➜ <b>{r.d.toName}</b></> : r.d.toName ? <>: <b>{r.d.toName}</b></> : ''}</td>
                                <td className="n">{r.can_undo && <button className="as-btn sm warn" onClick={() => undo(r)}>↶ Hoàn tác</button>}</td>
                            </tr>))}</tbody>
                    </table></div>
                    <div className="as-pg"><span>{d.total} thao tác</span><div>
                        <button className="as-btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button><b>{page}/{pages}</b>
                        <button className="as-btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau ›</button></div></div>
                </>
            )}
        </Card>
    );
}