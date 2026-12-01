'use client';

import { useEffect, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Bar, Empty, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { dmy, errMsg, ymd } from '@/modules/admin/exams/lib';
import { CASE_STATUS, LEAVE_STATUS, ST, pct, rateTone } from './lib';
import type { AtCtx } from './types';

const FILTERS: [string, string][] = [['all', 'Tất cả'], ['risk', 'Có nguy cơ'], ['absent', 'Có vắng'], ['perfect', 'Chuyên cần tốt']];

export default function StudentsTab({ ctx }: { ctx: AtCtx }) {
    const toast = useToast();
    const good = Number(ctx.meta.settings?.good_rate ?? 95); const warn = Number(ctx.meta.settings?.warn_rate ?? 85);
    const [f, setF] = useState({ q: '', class_id: '', grade: '', filter: 'all', from: ymd(new Date(Date.now() - 29 * 864e5)), to: ctx.date });
    const [page, setPage] = useState(1);
    const [d, setD] = useState<any>(null);
    const [sid, setSid] = useState<number | null>(ctx.studentId);
    const [det, setDet] = useState<any>(null);

    useEffect(() => { setPage(1); }, [f]);
    useEffect(() => {
        const t = setTimeout(() => {
            setD(null);
            adminAttendance.students({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page, per: 15 }).then(setD)
                .catch((e) => { toast.error('Không tải được học sinh', errMsg(e)); setD({ data: [], counts: {}, meta: { pages: 1, total: 0 } }); });
        }, 250);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [f, page, ctx.tick]);
    useEffect(() => { setSid(ctx.studentId); }, [ctx.studentId]);
    useEffect(() => {
        setDet(null);
        if (sid) adminAttendance.student(sid, { from: f.from, to: f.to }).then((r) => setDet(r.data)).catch((e) => { toast.error('Không tải được hồ sơ', errMsg(e)); setSid(null); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sid, ctx.tick]);

    const openCase = async () => {
        const title = window.prompt('Tiêu đề hồ sơ theo dõi (ví dụ: Vắng nhiều không phép)');
        if (!title || title.trim().length < 3) return;
        try { await adminAttendance.caseStore({ student_id: sid, title: title.trim() }); toast.success('Đã mở hồ sơ theo dõi'); ctx.bump(); }
        catch (e) { toast.error('Không mở được hồ sơ', errMsg(e)); }
    };

    const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
    const c = d?.counts || {};
    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card">
                <div className="ex-bar-row">
                    <input className="ex-in" style={{ minWidth: 240 }} placeholder="Tìm tên hoặc mã học sinh…" value={f.q} onChange={(e) => set('q', e.target.value)} />
                    <select className="ex-sel" value={f.grade} onChange={(e) => set('grade', e.target.value)}><option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                    <select className="ex-sel" value={f.class_id} onChange={(e) => set('class_id', e.target.value)}><option value="">Mọi lớp</option>{ctx.meta.classes.map((x: any) => <option key={x.id} value={x.id}>Lớp {x.name}</option>)}</select>
                    <input type="date" className="ex-in" value={f.from} max={f.to} onChange={(e) => set('from', e.target.value)} />
                    <input type="date" className="ex-in" value={f.to} min={f.from} onChange={(e) => set('to', e.target.value)} />
                </div>
                <div className="at-sub" style={{ marginTop: 14 }}>{FILTERS.map(([k, l]) => <button key={k} className={f.filter === k ? 'on' : ''} onClick={() => set('filter', k)}>{l}{c[k] != null ? ` (${c[k]})` : ''}</button>)}</div>
            </div>
            {!d ? <Spinner /> : d.data.length === 0 ? <div className="ex-card"><Empty icon="users" title="Không có học sinh phù hợp" /></div> : (
                <>
                    <div className="ex-tw"><table className="ex-t"><thead><tr><th>Học sinh</th><th>Lớp</th><th>Có mặt</th><th>Muộn</th><th>Vắng P</th><th>Vắng K</th><th>Chuyên cần</th></tr></thead><tbody>
                    {d.data.map((s: any) => (
                        <tr key={s.id} style={{ cursor: 'pointer' }} onClick={() => setSid(s.id)}>
                            <td><b>{s.name}</b><small>{s.code}</small></td><td>{s.class_name}</td><td>{s.present}</td><td>{s.late}</td><td>{s.excused}</td><td>{s.unexcused}</td>
                            <td><div className="ex-prog"><Bar value={s.rate ?? 0} tone={rateTone(s.rate, good, warn) === 'green' ? 'green' : rateTone(s.rate, good, warn) === 'amber' ? 'amber' : 'red'} /><span>{s.total ? pct(s.rate) : '—'}</span></div></td>
                        </tr>
                    ))}
                    </tbody></table></div>
                    <div className="at-pager"><span>{d.meta.total} học sinh · Trang {d.meta.page}/{d.meta.pages}</span>
                        <button className="ex-btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button className="ex-btn sm" disabled={page >= d.meta.pages} onClick={() => setPage(page + 1)}>Sau</button></div>
                </>
            )}

            <Modal open={!!sid} onClose={() => setSid(null)} title={det ? det.student.name : 'Hồ sơ chuyên cần'} subtitle={det ? `${det.student.code} · Lớp ${det.student.class_name} · ${dmy(det.from)} → ${dmy(det.to)}` : ''} size="lg"
                   footer={<><button className="a-btn" onClick={() => setSid(null)}>Đóng</button>{det && <button className="a-btn pri" onClick={openCase}>Mở hồ sơ theo dõi</button>}</>}>
                {!det ? <Spinner /> : (
                    <div className="ex" style={{ minHeight: 0, gap: 16 }}>
                        <div className="ex-kpis" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                            <Kpi tone={rateTone(det.summary.rate, good, warn) === 'green' ? 'green' : rateTone(det.summary.rate, good, warn) === 'amber' ? 'amber' : 'red'} icon="chart" label="Chuyên cần" value={pct(det.summary.rate)} />
                            <Kpi tone="red" icon="alert" label="Vắng" value={det.summary.absent} hint={`${det.summary.unexcused} không phép`} />
                            <Kpi tone="amber" icon="info" label="Đi muộn" value={det.summary.late} />
                            <Kpi tone="violet" icon="history" label="Vắng liên tiếp" value={det.streak} />
                        </div>
                        <div><b>6 tháng gần nhất</b><div className="ex-list" style={{ marginTop: 8 }}>{det.months.map((m: any) => (
                            <div key={m.m} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 60px', gap: 12, alignItems: 'center' }}><span>{m.m}</span><Bar value={m.rate ?? 0} /><b>{pct(m.rate)}</b></div>
                        ))}</div></div>
                        <div><b>Lịch sử điểm danh</b><div className="ex-tw" style={{ marginTop: 8, maxHeight: 240, overflowY: 'auto' }}><table className="ex-t" style={{ minWidth: 0 }}><tbody>
                        {det.records.filter((r: any) => r.status !== 'present').slice(0, 40).map((r: any) => <tr key={r.date}><td>{dmy(r.date)}</td><td><Badge tone={ST[r.status]?.tone || 'slate'}>{ST[r.status]?.label}</Badge></td><td>{r.note || ''}<small>{r.by}</small></td></tr>)}
                        {det.records.every((r: any) => r.status === 'present') && <tr><td>Không có buổi vắng hoặc muộn.</td></tr>}
                        </tbody></table></div></div>
                        {det.leaves.length > 0 && <div><b>Đơn nghỉ</b><div className="ex-list" style={{ marginTop: 8 }}>{det.leaves.slice(0, 6).map((l: any) => <div key={l.id} className="ex-row"><div className="ex-row-m"><b>{dmy(l.from_date)} → {dmy(l.to_date)}</b><small>{l.kind_label} · {l.reason}</small></div><Badge tone={LEAVE_STATUS[l.status]?.tone || 'slate'}>{LEAVE_STATUS[l.status]?.label}</Badge></div>)}</div></div>}
                        {det.cases.length > 0 && <div><b>Hồ sơ theo dõi</b><div className="ex-list" style={{ marginTop: 8 }}>{det.cases.map((x: any) => <div key={x.id} className="ex-row"><div className="ex-row-m"><b>{x.title}</b><small>{x.note}</small></div><Badge tone={CASE_STATUS[x.status]?.tone || 'slate'}>{CASE_STATUS[x.status]?.label}</Badge></div>)}</div></div>}
                    </div>
                )}
            </Modal>
        </div>
    );
}