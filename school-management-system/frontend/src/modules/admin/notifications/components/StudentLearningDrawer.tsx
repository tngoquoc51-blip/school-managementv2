'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { getErrorMessage } from '@/modules/admin/categories/catalogApi';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Badge, Drawer, ErrorState, formatDateTime } from '@/modules/admin/categories/components/ui';
import s from '../notices.module.css';
import { noticeApi } from '../noticeApi';
import { FOLLOW_META, LEVEL_TONE, RISK_META, categoryOf, fmtScore, scoreClass } from '../constants';
import type { Follow, StudentLearning } from '../types';
import NIcon from './NIcon';

interface Props { studentId: number | null; yearId: number; semester: number; onClose: () => void; onChanged: () => void; onNotify: (studentId: number) => void; onOpenNotice: (id: number) => void }

export default function StudentLearningDrawer({ studentId, yearId, semester, onClose, onChanged, onNotify, onOpenNotice }: Props) {
    const fb = useFeedback();
    const [d, setD] = useState<StudentLearning | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [status, setStatus] = useState<Follow>('none');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        if (!studentId) return;
        setErr(null);
        noticeApi.learningStudent(studentId, yearId, semester).then((r) => { setD(r); setStatus(r.tracking?.follow_status ?? 'none'); setNote(r.tracking?.follow_note ?? ''); }).catch((e) => setErr(getErrorMessage(e)));
    }, [studentId, yearId, semester]);
    useEffect(() => { setD(null); load(); }, [load]);

    const t = d?.tracking;
    const save = async () => {
        if (!t?.tracking_id) return;
        setBusy(true);
        try { await noticeApi.follow(t.tracking_id, status, note || null); fb.success('Đã cập nhật theo dõi'); load(); onChanged(); }
        catch (e) { fb.error('Không lưu được', getErrorMessage(e)); } finally { setBusy(false); }
    };

    const sem = (r: StudentLearning['subjects'][number]) => (semester === 2 ? r.sem2 : r.sem1);

    return (
        <Drawer open={studentId !== null} title={d?.student.full_name ?? 'Hồ sơ học lực'} subtitle={d ? `${d.student.code} · Lớp ${d.class?.class_name ?? '—'} · GVCN ${d.class?.teacher_name ?? '—'}` : undefined} onClose={onClose}
                footer={d && <div className={s.actionRow}><button className={c.btnPrimary} onClick={() => onNotify(d.student.id)}><NIcon name="send" size={16} /> Gửi thông báo cho học sinh</button></div>}>
            {err && <ErrorState message={err} onRetry={load} />}
            {!d && !err && <div className={s.empty}>Đang tải…</div>}
            {d && (
                <>
                    {t ? (
                        <>
                            <div className={s.actionRow}>
                                {t.academic_level && <Badge tone={LEVEL_TONE[t.academic_level]} dot>Học lực {t.academic_level}</Badge>}
                                {t.conduct && <Badge tone="info">Hạnh kiểm {t.conduct}</Badge>}
                                <Badge tone={RISK_META[t.risk_level].tone}>{RISK_META[t.risk_level].label}</Badge>
                                <Badge tone={FOLLOW_META[t.follow_status].tone}>{FOLLOW_META[t.follow_status].label}</Badge>
                            </div>
                            <div className={s.dStats}>
                                <div className={s.dStat}><small>Điểm TB</small><b className={`${s.score} ${s[scoreClass(t.avg_score)]}`}>{fmtScore(t.avg_score)}</b></div>
                                <div className={s.dStat}><small>Hạng lớp</small><b>{t.class_rank ?? '—'}</b></div>
                                <div className={s.dStat}><small>Hạng trường</small><b>{t.school_rank ?? '—'}</b></div>
                            </div>
                            <p className={s.muted}>Môn yếu (&lt;5.0): <b>{t.weak_subjects}</b> · Môn dưới 3.5: <b>{t.failing_subjects}</b>
                                {t.trend !== null && <> · Xu hướng: <span className={t.trend >= 0 ? s.trendUp : s.trendDown}><NIcon name={t.trend >= 0 ? 'trendUp' : 'trendDown'} size={15} />{t.trend > 0 ? '+' : ''}{t.trend.toFixed(2)}</span></>}</p>
                        </>
                    ) : <div className={s.empty}>Chưa có dữ liệu theo dõi. Hãy bấm “Đồng bộ học lực”.</div>}

                    <div className={s.sectionTitle}><NIcon name="book" size={18} /> Điểm từng môn ({semester === 2 ? 'HK2' : 'HK1'})</div>
                    <table className={s.subjTable}>
                        <thead><tr><th>Môn</th><th className={s.num}>GK</th><th className={s.num}>CK</th><th className={s.num}>TBM</th><th className={s.num}>TB lớp</th></tr></thead>
                        <tbody>
                        {d.subjects.map((r) => {
                            const x = sem(r);
                            const avg = semester === 2 ? r.class_avg2 : r.class_avg1;
                            return (
                                <tr key={r.subject}>
                                    <td>{r.subject}</td>
                                    <td className={s.num}>{x?.assessment ? '—' : fmtScore(x?.gk)}</td>
                                    <td className={s.num}>{x?.assessment ? '—' : fmtScore(x?.ck)}</td>
                                    <td className={`${s.num} ${s.score} ${s[scoreClass(x?.tbm)]}`}>{x?.assessment ?? fmtScore(x?.tbm)}</td>
                                    <td className={s.num}>{fmtScore(avg)}</td>
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>

                    {t?.tracking_id && (
                        <>
                            <div className={s.sectionTitle}><NIcon name="target" size={18} /> Theo dõi của GVCN</div>
                            <div className={c.formGrid}>
                                <div className={`${c.field} ${c.fieldWide}`}>
                                    <label>Trạng thái</label>
                                    <select value={status} onChange={(e) => setStatus(e.target.value as Follow)}>{Object.entries(FOLLOW_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                                </div>
                                <div className={`${c.field} ${c.fieldWide}`}><label>Ghi chú</label><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Đã gọi điện phụ huynh, hẹn gặp thứ Sáu…" /></div>
                            </div>
                            <div className={c.dialogActions}><button className={c.btnPrimary} disabled={busy} onClick={save}>Lưu theo dõi</button></div>
                            {t.followed_at && <p className={s.muted}>Cập nhật {formatDateTime(t.followed_at)} bởi {t.followed_by ?? '—'}</p>}
                        </>
                    )}

                    {d.history.length > 0 && (
                        <>
                            <div className={s.sectionTitle}><NIcon name="history" size={18} /> Lịch sử học lực</div>
                            <div className={s.timeline}>
                                {d.history.map((h, i) => (
                                    <div key={i}><b>{h.year_label} · {h.semester === 3 ? 'Cả năm' : `HK${h.semester}`}</b><br />TB {fmtScore(h.avg_score)} · {h.academic_level ?? '—'} · HK {h.conduct ?? '—'} · hạng lớp {h.class_rank ?? '—'}</div>
                                ))}
                            </div>
                        </>
                    )}

                    {d.notices.length > 0 && (
                        <>
                            <div className={s.sectionTitle}><NIcon name="bell" size={18} /> Thông báo đã nhận</div>
                            <div className={s.rowList}>
                                {d.notices.map((n) => (
                                    <button key={n.id} type="button" className={s.rowItem} onClick={() => onOpenNotice(n.id)}>
                                        <span className={s.catDot} style={{ background: categoryOf(n.category).color }}><NIcon name={categoryOf(n.category).icon} size={16} /></span>
                                        <div><b>{n.title}</b><small>{formatDateTime(n.sent_at)}</small></div>
                                        {n.read_at ? <Badge tone="success">Đã đọc</Badge> : <Badge>Chưa đọc</Badge>}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                </>
            )}
        </Drawer>
    );
}