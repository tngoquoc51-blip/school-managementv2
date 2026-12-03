'use client';

import { useCallback, useEffect, useState } from 'react';
import a from '../attendance.module.css';
import { Avatar, Badge, Empty, Spinner } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { CASE_STATUS, dmy, LEAVE_STATUS, LEAVE_TYPE, LEVEL, REASONS, STATUS } from '../format';
import { Ico, RateBar } from '../ui';
import type { AttStatus, StudentDetail } from '../types';
import { CaseDialog, ContactDialog } from './dialogs';

export default function StudentDrawer({ id, students, onClose, onChanged }: {
    id: number; students: { id: number; name: string; code: string }[]; onClose: () => void; onChanged: () => void;
}) {
    const n = useNotify();
    const [d, setD] = useState<StudentDetail | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [dlg, setDlg] = useState<'case' | 'contact' | null>(null);

    const load = useCallback(async () => {
        setErr(null);
        try { setD(await attApi.student(id)); } catch (e) { setErr(errText(e)); }
    }, [id]);
    useEffect(() => { setD(null); load(); }, [load]);

    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !dlg) onClose(); };
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [onClose, dlg]);

    const st = d?.stats;
    return (
        <>
            <div className={a.overlay} onMouseDown={onClose} />
            <aside className={a.drawer} role="dialog" aria-modal="true" aria-label="Hồ sơ chuyên cần">
                <header className={a.dHead}>
                    {d && <Avatar name={d.student.name} gender={d.student.gender as any} size={52} />}
                    <div className={a.who} style={{ flex: 1 }}>
                        <span><b>{d?.student.name || 'Đang tải…'}</b><small>{d ? `${d.student.code} · Sinh ${dmy(d.student.birth_date)}` : ''}</small></span>
                    </div>
                    <button type="button" className={a.iconBtn} onClick={onClose} aria-label="Đóng"><Ico name="close" /></button>
                </header>

                <div className={a.dBody}>
                    {err && <Empty icon="alert" title="Không tải được hồ sơ" text={err} action={<button className={a.btnPrimary} onClick={load}>Thử lại</button>} />}
                    {!d && !err && <Spinner label="Đang tải hồ sơ…" />}
                    {d && (
                        <>
                            <div className={a.miniStats}>
                                <div className={`${a.mini} ${a.t_ok}`}><b>{st?.present ?? 0}</b><span>Có mặt</span></div>
                                <div className={`${a.mini} ${a.t_warn}`}><b>{st?.late ?? 0}</b><span>Đi muộn</span></div>
                                <div className={`${a.mini} ${a.t_info}`}><b>{st?.excused ?? 0}</b><span>Có phép</span></div>
                                <div className={`${a.mini} ${a.t_bad}`}><b>{st?.unexcused ?? 0}</b><span>Không phép</span></div>
                            </div>

                            <div className={a.card}>
                                <div className={a.kv}><span>Chuyên cần cả năm</span><RateBar value={st?.rate} /></div>
                                <div className={a.kv}><span>Số buổi đã điểm danh</span><b>{st?.total ?? 0}</b></div>
                                <div className={a.kv}><span>Vắng liên tiếp gần nhất</span><b>{st?.streak ?? 0} buổi</b></div>
                            </div>

                            {d.months.length > 0 && (
                                <section className={a.sec}>
                                    <h4>Theo tháng (90 buổi gần nhất)</h4>
                                    <div className={a.card}>
                                        <div className={a.bars}>
                                            {d.months.map((m) => {
                                                const tot = m.present + m.late + m.excused + m.unexcused || 1;
                                                return (
                                                    <div key={m.month} className={a.barCol} title={`Tháng ${m.month.slice(5)}: có mặt ${m.present}, muộn ${m.late}, có phép ${m.excused}, không phép ${m.unexcused}`}>
                                                        <div className={a.barTrack}>
                                                            <i className={a.pg_ok} style={{ height: `${(m.present * 100) / tot}%` }} />
                                                            <i className={a.pg_warn} style={{ height: `${(m.late * 100) / tot}%` }} />
                                                            <i className={a.pg_info} style={{ height: `${(m.excused * 100) / tot}%` }} />
                                                            <i className={a.pg_bad} style={{ height: `${(m.unexcused * 100) / tot}%` }} />
                                                        </div>
                                                        <span className={a.barLab}>T{Number(m.month.slice(5))}</span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </section>
                            )}

                            <section className={a.sec}>
                                <h4>Lịch sử điểm danh gần đây</h4>
                                <div className={a.card}>
                                    {d.history.length === 0 ? <span className={a.dim}>Chưa có dữ liệu.</span> : (
                                        <div className={a.histGrid}>
                                            {d.history.slice(0, 60).map((h) => (
                                                <span key={h.att_date} className={`${a.hd} ${a['t_' + STATUS[h.status as AttStatus].tone]}`} title={`${dmy(h.att_date)} — ${STATUS[h.status as AttStatus].label}${h.note ? ' · ' + h.note : ''}`}>
                                                    {h.att_date.slice(8)}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                    <div className={a.legend} style={{ marginTop: 10 }}>
                                        {(Object.keys(STATUS) as AttStatus[]).map((k) => <span key={k}><i className={a['t_' + STATUS[k].tone]} style={{ border: '1px solid currentColor' }} />{STATUS[k].label}</span>)}
                                    </div>
                                </div>
                            </section>

                            {d.lesson_issues.length > 0 && (
                                <section className={a.sec}>
                                    <h4>Vắng / muộn theo tiết (giáo viên bộ môn ghi)</h4>
                                    <div className={a.card}>
                                        {d.lesson_issues.slice(0, 12).map((x, i) => (
                                            <div key={i} className={a.kv}>
                                                <span>{dmy(x.att_date)} · Tiết {x.period} · {x.subject || 'Môn học'}</span>
                                                <Badge tone={STATUS[x.status].tone}>{STATUS[x.status].label}</Badge>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            <section className={a.sec}>
                                <h4>Đơn xin nghỉ</h4>
                                <div className={a.card}>
                                    {d.leaves.length === 0 ? <span className={a.dim}>Chưa có đơn xin nghỉ.</span> : d.leaves.slice(0, 6).map((l) => (
                                        <div key={l.id} className={a.kv}>
                                            <span>{dmy(l.from_date)}{l.to_date !== l.from_date && ` → ${dmy(l.to_date)}`} · {LEAVE_TYPE[l.leave_type] || l.leave_type}</span>
                                            <Badge tone={LEAVE_STATUS[l.status]?.tone || 'mut'}>{LEAVE_STATUS[l.status]?.label || l.status}</Badge>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            <section className={a.sec}>
                                <h4>Hồ sơ theo dõi</h4>
                                <div className={a.card}>
                                    {d.cases.length === 0 ? <span className={a.dim}>Chưa có hồ sơ theo dõi.</span> : d.cases.map((c) => (
                                        <div key={c.id} className={a.kv}>
                                            <span>{c.title} <small className={a.dim}>({REASONS[c.reason_type] || c.reason_type})</small></span>
                                            <span style={{ display: 'flex', gap: 5 }}><Badge tone={LEVEL[c.priority].tone}>{LEVEL[c.priority].label}</Badge><Badge tone={CASE_STATUS[c.status].tone}>{CASE_STATUS[c.status].label}</Badge></span>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            <section className={a.sec}>
                                <h4>Liên hệ gia đình</h4>
                                <div className={a.card}>
                                    {d.contacts.length === 0 ? <span className={a.dim}>Chưa có thông tin liên hệ.</span> : d.contacts.map((c) => (
                                        <div key={c.key} className={a.contactRow}>
                                            <span><b>{c.label}</b>{c.name && <> · {c.name}</>}</span>
                                            {c.phone ? <a href={`tel:${c.phone}`} className={`${a.btnSoft} ${a.btnSm}`}><Ico name="phone" size={14} /> {c.phone}</a> : <span className={a.dim}>Chưa có SĐT</span>}
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </>
                    )}
                </div>

                {d && (
                    <footer className={a.dFoot}>
                        <button type="button" className={a.btnPrimary} onClick={() => setDlg('contact')}><Ico name="phone" size={16} /> Liên hệ phụ huynh</button>
                        <button type="button" className={a.btnGhost} onClick={() => setDlg('case')}><Ico name="folder" size={16} /> Mở hồ sơ theo dõi</button>
                    </footer>
                )}
            </aside>

            {dlg === 'contact' && d && <ContactDialog student={{ id: d.student.id, name: d.student.name }} contacts={d.contacts} onClose={() => setDlg(null)} onSaved={() => { load(); onChanged(); }} />}
            {dlg === 'case' && d && <CaseDialog students={students} studentId={d.student.id} onClose={() => setDlg(null)} onSaved={() => { load(); onChanged(); }} />}
        </>
    );
}