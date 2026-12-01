'use client';

import { useEffect, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Empty, Field, Spinner } from '@/modules/admin/exams/ui';
import { dmy, errMsg } from '@/modules/admin/exams/lib';
import { CASE_STATUS } from './lib';
import type { AtCtx } from './types';

export default function AlertsTab({ ctx }: { ctx: AtCtx }) {
    const toast = useToast();
    const [sub, setSub] = useState<'alerts' | 'cases'>('alerts');
    const [filter, setFilter] = useState('all');
    const [status, setStatus] = useState('all');
    const [al, setAl] = useState<any>(null);
    const [cs, setCs] = useState<any>(null);
    const [edit, setEdit] = useState<any>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        setAl(null);
        adminAttendance.alerts({ filter, from: undefined, to: ctx.date }).then(setAl).catch((e) => { toast.error('Không tải được cảnh báo', errMsg(e)); setAl({ data: [], counts: {}, meta: { rules: {} } }); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filter, ctx.date, ctx.tick]);
    useEffect(() => {
        setCs(null);
        adminAttendance.cases(status).then(setCs).catch((e) => { toast.error('Không tải được hồ sơ', errMsg(e)); setCs({ data: [], counts: {} }); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status, ctx.tick]);

    const open = async (a: any) => {
        try { await adminAttendance.caseStore({ student_id: a.student_id, title: `Theo dõi chuyên cần: ${a.reasons?.[0] || 'vắng nhiều'}` }); toast.success('Đã mở hồ sơ theo dõi', a.name); ctx.bump(); setSub('cases'); }
        catch (e) { toast.error('Không mở được hồ sơ', errMsg(e)); }
    };
    const save = async () => {
        setBusy(true);
        try { await adminAttendance.caseUpdate(edit.id, { status: edit.status, note: edit.note }); toast.success('Đã cập nhật hồ sơ'); setEdit(null); ctx.bump(); }
        catch (e) { toast.error('Không cập nhật được', errMsg(e)); }
        setBusy(false);
    };

    const rules = al?.meta?.rules || {};
    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-bar-row">
                <div className="at-sub"><button className={sub === 'alerts' ? 'on' : ''} onClick={() => setSub('alerts')}>Cảnh báo{al?.counts?.all != null ? ` (${al.counts.all})` : ''}</button><button className={sub === 'cases' ? 'on' : ''} onClick={() => setSub('cases')}>Hồ sơ theo dõi{cs?.counts?.all != null ? ` (${cs.counts.all})` : ''}</button></div>
                <div className="ex-grow" />
                {sub === 'alerts' ? <select className="ex-sel" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">Mọi mức</option><option value="high">Mức cao</option></select>
                    : <select className="ex-sel" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">Mọi trạng thái</option>{Object.entries(CASE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>}
            </div>

            {sub === 'alerts' && (!al ? <Spinner /> : (
                <>
                    {rules.alert_absent && <div className="ex-note"><span>Quy tắc cảnh báo: vắng từ <b>{rules.alert_absent}</b> buổi, hoặc vắng liên tiếp từ <b>{rules.alert_streak}</b> buổi, hoặc đi muộn từ <b>{rules.alert_late}</b> lần (đổi ở tab Cài đặt).</span></div>}
                    {al.data.length === 0 ? <div className="ex-card"><Empty icon="check" title="Không có cảnh báo" text="Chưa có học sinh nào vượt ngưỡng chuyên cần." /></div> : (
                        <div className="ex-tw"><table className="ex-t"><thead><tr><th>Học sinh</th><th>Lý do cảnh báo</th><th>Mức</th><th>Hồ sơ</th><th /></tr></thead><tbody>
                        {al.data.map((a: any) => (
                            <tr key={a.student_id}>
                                <td><b>{a.name}</b><small>{a.code} · Lớp {a.class_name}</small></td>
                                <td>{(a.reasons || []).map((r: string) => <div key={r}>{r}</div>)}</td>
                                <td><Badge tone={a.level === 'high' ? 'red' : 'amber'}>{a.level === 'high' ? 'Cao' : 'Trung bình'}</Badge></td>
                                <td>{a.case_status ? <Badge tone={CASE_STATUS[a.case_status]?.tone || 'slate'}>{CASE_STATUS[a.case_status]?.label}</Badge> : '—'}</td>
                                <td><div className="ex-acts"><button className="ex-btn sm" onClick={() => ctx.go('students', { studentId: a.student_id })}>Xem</button>{(!a.case_status || a.case_status === 'resolved') && <button className="ex-btn sm pri" onClick={() => open(a)}>Mở hồ sơ</button>}</div></td>
                            </tr>
                        ))}
                        </tbody></table></div>
                    )}
                </>
            ))}

            {sub === 'cases' && (!cs ? <Spinner /> : cs.data.length === 0 ? <div className="ex-card"><Empty icon="list" title="Chưa có hồ sơ theo dõi" text="Mở hồ sơ từ danh sách cảnh báo hoặc từ trang chi tiết học sinh." /></div> : (
                <div className="ex-list">{cs.data.map((c: any) => (
                    <div key={c.id} className="ex-row" style={{ alignItems: 'flex-start' }}>
                        <div className="ex-row-m"><b>{c.title}</b><small>{c.name} · {c.code} · Lớp {c.class_name} · tạo {dmy(c.created_at)} {c.created_by_name ? `bởi ${c.created_by_name}` : ''}</small>{c.note && <p style={{ marginTop: 6, color: 'var(--ex-ink2)' }}>{c.note}</p>}</div>
                        <Badge tone={CASE_STATUS[c.status]?.tone || 'slate'}>{CASE_STATUS[c.status]?.label}</Badge>
                        <button className="ex-btn sm" onClick={() => setEdit({ ...c })}>Cập nhật</button>
                    </div>
                ))}</div>
            ))}

            <Modal open={!!edit} onClose={() => setEdit(null)} title="Cập nhật hồ sơ theo dõi" subtitle={edit ? `${edit.name} · ${edit.title}` : ''}
                   footer={<><button className="a-btn" onClick={() => setEdit(null)}>Hủy</button><button className="a-btn pri" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button></>}>
                {edit && <div className="ex ex-form" style={{ minHeight: 0 }}>
                    <Field label="Trạng thái"><select className="ex-sel" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>{Object.entries(CASE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
                    <Field label="Ghi chú xử lý"><textarea className="ex-in" style={{ height: 140 }} maxLength={4000} value={edit.note || ''} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
                </div>}
            </Modal>
        </div>
    );
}