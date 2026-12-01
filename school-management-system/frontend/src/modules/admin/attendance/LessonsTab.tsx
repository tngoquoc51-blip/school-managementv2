'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Empty, Field, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { dmy, errMsg, weekday } from '@/modules/admin/exams/lib';
import { LESSON_STATE } from './lib';
import type { AtCtx } from './types';

export default function LessonsTab({ ctx }: { ctx: AtCtx }) {
    const toast = useToast();
    const [d, setD] = useState<any>(null);
    const [f, setF] = useState({ q: '', state: '' });
    const [act, setAct] = useState<any>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        setD(null);
        adminAttendance.lessons(ctx.date).then(setD).catch((e) => { toast.error('Không tải được điểm danh tiết học', errMsg(e)); setD({ data: [], summary: {}, teachers: [] }); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ctx.date, ctx.tick]);

    const rows = useMemo(() => (d?.data || []).filter((x: any) => (!f.state || x.state === f.state || (f.state === 'overdue' && x.overdue) || (f.state === 'request' && x.request))
        && (!f.q || `${x.class_name} ${x.subject} ${x.teacher}`.toLowerCase().includes(f.q.toLowerCase()))), [d, f]);

    const run = async () => {
        setBusy(true);
        try {
            const r = await adminAttendance.lessonReopen({ class_subject_id: act.row.class_subject_id, period: act.row.period, date: ctx.date, action: act.action, note: act.note || '' });
            toast.success(r.message || 'Đã xử lý'); setAct(null); ctx.bump();
        } catch (e) { toast.error('Không thực hiện được', errMsg(e)); }
        setBusy(false);
    };
    const remind = async () => {
        try { const r = await adminAttendance.remind({ kind: 'teachers', date: ctx.date }); toast.success('Đã gửi nhắc giáo viên', `${r.data.count} giáo viên chưa nộp.`); ctx.bump(); }
        catch (e) { toast.error('Không gửi được', errMsg(e)); }
    };

    if (!d) return <Spinner />;
    const s = d.summary;
    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-kpis">
                <Kpi tone="indigo" icon="list" label="Tiết học trong ngày" value={s.lessons ?? 0} hint={`${weekday(ctx.date)}, ${dmy(ctx.date)}`} />
                <Kpi tone="green" icon="check" label="Đã nộp & khóa" value={s.locked ?? 0} hint={`${s.ready ?? 0} đủ, chưa nộp`} />
                <Kpi tone="amber" icon="alert" label="Quá hạn chưa nộp" value={s.overdue ?? 0} hint={`${s.draft ?? 0} đang nhập · ${s.todo ?? 0} chưa điểm danh`} />
                <Kpi tone={s.requests ? 'red' : 'violet'} icon="info" label="Yêu cầu mở khóa" value={s.requests ?? 0} hint="Giáo viên xin sửa điểm danh" />
            </div>
            <div className="ex-cols" style={{ gridTemplateColumns: '2.2fr 1fr' }}>
                <div className="ex-card">
                    <div className="ex-bar-row" style={{ marginBottom: 14 }}>
                        <input className="ex-in" style={{ minWidth: 220 }} placeholder="Tìm lớp, môn, giáo viên…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
                        <select className="ex-sel" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })}>
                            <option value="">Mọi trạng thái</option>{Object.entries(LESSON_STATE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                            <option value="overdue">Quá hạn chưa nộp</option><option value="request">Có yêu cầu mở khóa</option>
                        </select>
                    </div>
                    {rows.length === 0 ? <Empty title="Không có tiết học phù hợp" text="Ngày này có thể là cuối tuần hoặc chưa có thời khóa biểu." /> : (
                        <div className="ex-tw"><table className="ex-t"><thead><tr><th>Tiết</th><th>Lớp · Môn</th><th>Giáo viên</th><th>Điểm danh</th><th>Trạng thái</th><th /></tr></thead><tbody>
                        {rows.map((x: any) => (
                            <tr key={`${x.class_subject_id}-${x.period}`}>
                                <td><b>Tiết {x.period}</b><small>{x.start && `${x.start}–${x.end}`}</small></td>
                                <td><b>Lớp {x.class_name}</b><small>{x.subject}</small></td>
                                <td>{x.teacher || <span className="ex-miss">Chưa phân công</span>}</td>
                                <td>{x.marked}/{x.total}<div className="at-counts" style={{ marginTop: 4 }}><span className="late">{x.counts.late}</span><span className="excused">{x.counts.excused}</span><span className="unexcused">{x.counts.unexcused}</span></div></td>
                                <td><Badge tone={LESSON_STATE[x.state]?.tone || 'slate'}>{LESSON_STATE[x.state]?.label}</Badge>{x.overdue && <small className="ex-miss">Quá hạn</small>}{x.request && <small style={{ color: 'var(--ex-warn)', fontWeight: 700 }}>Xin mở khóa: {x.request.reason}</small>}</td>
                                <td><div className="ex-acts">
                                    {x.request && <><button className="ex-btn sm ok" onClick={() => setAct({ row: x, action: 'approve', note: '' })}>Duyệt</button><button className="ex-btn sm dng" onClick={() => setAct({ row: x, action: 'reject', note: '' })}>Từ chối</button></>}
                                    {!x.request && x.state === 'locked' && <button className="ex-btn sm" onClick={() => setAct({ row: x, action: 'unlock', note: '' })}>Mở khóa</button>}
                                </div></td>
                            </tr>
                        ))}
                        </tbody></table></div>
                    )}
                </div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Giáo viên nộp điểm danh</h3><button className="ex-btn sm pri" onClick={remind} disabled={!(s.overdue > 0)}><Icon name="info" size={15} />Nhắc</button></div>
                    <div className="ex-list">
                        {d.teachers.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có dữ liệu.</p> : d.teachers.slice(0, 14).map((t: any) => (
                            <div key={t.name} className="ex-row"><div className="ex-row-m"><b>{t.name}</b><small>{t.locked}/{t.lessons} tiết đã nộp</small></div>{t.overdue > 0 ? <Badge tone="red">{t.overdue} quá hạn</Badge> : <Badge tone="green">Đủ</Badge>}</div>
                        ))}
                    </div>
                </div>
            </div>
            <Modal open={!!act} onClose={() => setAct(null)} title={act?.action === 'approve' ? 'Duyệt mở khóa' : act?.action === 'reject' ? 'Từ chối yêu cầu mở khóa' : 'Mở khóa tiết học'} subtitle={act ? `Lớp ${act.row.class_name} · ${act.row.subject} · Tiết ${act.row.period}` : ''}
                   footer={<><button className="a-btn" onClick={() => setAct(null)}>Hủy</button><button className="a-btn pri" onClick={run} disabled={busy}>{busy ? 'Đang xử lý…' : 'Xác nhận'}</button></>}>
                <div className="ex ex-form" style={{ minHeight: 0 }}><Field label="Ghi chú cho giáo viên"><textarea className="ex-in" maxLength={255} value={act?.note || ''} onChange={(e) => setAct({ ...act, note: e.target.value })} /></Field></div>
            </Modal>
        </div>
    );
}