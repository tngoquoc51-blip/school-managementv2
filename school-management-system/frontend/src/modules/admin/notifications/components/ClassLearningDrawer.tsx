'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { getErrorMessage } from '@/modules/admin/categories/catalogApi';
import { Badge, Drawer, ErrorState } from '@/modules/admin/categories/components/ui';
import s from '../notices.module.css';
import { noticeApi } from '../noticeApi';
import { FOLLOW_META, LEVEL_TONE, RISK_META, fmtScore, initials, scoreClass } from '../constants';
import type { ClassTracking } from '../types';
import NIcon from './NIcon';
import { RateBar } from './Charts';

interface Props { classId: number | null; semester: number; onClose: () => void; onStudent: (id: number) => void; onDigest: (classId: number) => void; onAlert: (classId: number) => void }

export default function ClassLearningDrawer({ classId, semester, onClose, onStudent, onDigest, onAlert }: Props) {
    const [d, setD] = useState<ClassTracking | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const load = useCallback(() => {
        if (!classId) return;
        setErr(null);
        noticeApi.learningClass(classId, semester).then(setD).catch((e) => setErr(getErrorMessage(e)));
    }, [classId, semester]);
    useEffect(() => { setD(null); load(); }, [load]);

    return (
        <Drawer open={classId !== null} title={d ? `Lớp ${d.class.name}` : 'Lớp học'} subtitle={d ? `GVCN: ${d.class.teacher_name ?? 'Chưa phân công'}${d.class.teacher_code ? ` (${d.class.teacher_code})` : ''} · ${d.students.length} học sinh` : undefined} onClose={onClose}
                footer={d && <div className={s.actionRow}>
                    <button className={c.btnPrimary} onClick={() => onDigest(d.class.id)}><NIcon name="mail" size={16} /> Gửi báo cáo cho GVCN</button>
                    <button className={c.btnSoft} onClick={() => onAlert(d.class.id)}><NIcon name="send" size={16} /> Cảnh báo HS cần hỗ trợ</button>
                </div>}>
            {err && <ErrorState message={err} onRetry={load} />}
            {!d && !err && <div className={s.empty}>Đang tải…</div>}
            {d && (
                <>
                    <div className={s.sectionTitle} style={{ marginTop: 0 }}><NIcon name="book" size={18} /> Điểm trung bình theo môn</div>
                    {d.subject_avg.map((x) => (
                        <div key={x.subject} className={s.hbar}><span>{x.subject}</span><RateBar value={x.avg * 10} color={x.avg < 5 ? '#dc2626' : x.avg >= 8 ? '#059669' : '#0b6aa2'} /><b>{x.avg.toFixed(2)}</b></div>
                    ))}
                    <div className={s.sectionTitle}><NIcon name="users" size={18} /> Học sinh trong lớp</div>
                    <div className={s.rowList}>
                        {d.students.map((st) => (
                            <button key={st.student_id} type="button" className={s.rowItem} onClick={() => onStudent(st.student_id)}>
                                <span className={`${s.avatar} ${st.gender === 'Nam' ? s.avM : s.avF}`}>{initials(st.full_name)}</span>
                                <div><b>{st.full_name}</b><small>{st.code} · hạng {st.class_rank ?? '—'} · TB <span className={`${s.score} ${s[scoreClass(st.avg_score)]}`}>{fmtScore(st.avg_score)}</span></small></div>
                                {st.academic_level && <Badge tone={LEVEL_TONE[st.academic_level]}>{st.academic_level}</Badge>}
                                {st.risk_level !== 'none' && <Badge tone={RISK_META[st.risk_level].tone}>{RISK_META[st.risk_level].label}</Badge>}
                                {st.follow_status !== 'none' && <Badge tone={FOLLOW_META[st.follow_status].tone}>{FOLLOW_META[st.follow_status].label}</Badge>}
                            </button>
                        ))}
                    </div>
                </>
            )}
        </Drawer>
    );
}