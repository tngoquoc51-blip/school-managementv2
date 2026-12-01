
'use client';

import { useEffect, useState } from 'react';
import s from './promotion.module.css';
import { api, errorMessage } from './api';
import { ACTIONS, FINAL, fmtDateTime, initials, num } from './format';
import { useLoad } from './hooks';
import type { Auto, Final, StudentRow } from './types';
import { Card, Empty, ErrorBox, Ico, Modal, Pill, Skeleton, useFb } from './ui';

export type Tone = 'good' | 'ok' | 'warn' | 'bad' | 'info' | 'mute' | 'violet';
export const autoTone = (a: Auto | null | undefined): Tone => (a === 'pass' ? 'good' : a === 'review' ? 'warn' : a === 'retain' ? 'bad' : 'mute');
export const finalTone = (f: Final | null | undefined): Tone => (f === 'promote' ? 'good' : f === 'retake' ? 'warn' : f === 'retain' ? 'bad' : 'mute');
export const rankTone = (r: string | null | undefined): Tone => (r === 'Giỏi' ? 'good' : r === 'Khá' ? 'ok' : r === 'Trung bình' ? 'info' : r === 'Yếu' ? 'warn' : r === 'Kém' ? 'bad' : 'mute');
export const conductTone = (c: string | null | undefined): Tone => (c === 'Tốt' ? 'good' : c === 'Khá' ? 'ok' : c === 'Đạt' ? 'warn' : c ? 'bad' : 'mute');
export const scoreCls = (v: number | null | undefined) => (v == null ? 'sc_none' : v >= 8 ? 'sc_good' : v >= 6.5 ? 'sc_ok' : v >= 5 ? 'sc_warn' : 'sc_bad');
export const Score = ({ v }: { v: number | null | undefined }) => <span className={`${s.scoreCell} ${s[scoreCls(v)]}`}>{num(v)}</span>;

export function StackBar({ pass, review, retain, unknown = 0 }: { pass: number; review: number; retain: number; unknown?: number }) {
    const t = pass + review + retain + unknown || 1;
    return (
        <div className={s.stackBar} title={`Đủ điều kiện ${pass} · Cần xem xét ${review} · Ở lại ${retain}`}>
            <i className={s.sbPass} style={{ width: `${(pass / t) * 100}%` }} /><i className={s.sbReview} style={{ width: `${(review / t) * 100}%` }} />
            <i className={s.sbRetain} style={{ width: `${(retain / t) * 100}%` }} /><i className={s.sbUnk} style={{ width: `${(unknown / t) * 100}%` }} />
        </div>
    );
}

const OPTIONS: { v: Final; icon: string; title: (g: number) => string; hint: string }[] = [
    { v: 'promote', icon: 'up', title: (g) => (g === 12 ? 'Đủ điều kiện tốt nghiệp' : 'Được lên lớp'), hint: 'Hoàn thành chương trình năm học.' },
    { v: 'retake', icon: 'repeat', title: () => 'Thi lại / rèn luyện hè', hint: 'Tạo danh sách môn dưới 5 để thi lại.' },
    { v: 'retain', icon: 'stop', title: () => 'Ở lại lớp', hint: 'Bắt buộc ghi lý do.' },
];

/** Hộp thoại ra quyết định cho 1 hoặc nhiều học sinh cùng lớp. */
export function DecideModal({ yearId, classId, grade, students, onClose, onDone }: { yearId: number; classId: number; grade: number; students: StudentRow[]; onClose: () => void; onDone: () => void }) {
    const fb = useFb();
    const sugg = new Set(students.map((x) => x.suggest).filter(Boolean));
    const [final, setFinal] = useState<Final>((students.length === 1 && students[0].final) || (sugg.size === 1 ? ([...sugg][0] as Final) : 'promote'));
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const differs = students.some((x) => x.suggest && x.suggest !== final);
    const needReason = final === 'retain' || differs;
    const unknown = students.filter((x) => x.auto === 'unknown').length;

    const submit = async () => {
        if (needReason && !reason.trim()) { fb.error('Cần nhập lý do', 'Ở lại lớp hoặc khác gợi ý hệ thống phải có lý do.'); return; }
        setBusy(true);
        try {
            const r = await api.decide(yearId, classId, students.map((x) => x.student_id), final, reason.trim());
            if (r.skipped.length) fb.info(`Đã lưu ${r.updated} học sinh`, `Bỏ qua ${r.skipped.length}: ${r.skipped.slice(0, 2).join('; ')}${r.skipped.length > 2 ? '…' : ''}`);
            else fb.success('Đã lưu quyết định', `${r.updated} học sinh`);
            onDone();
        } catch (e) { fb.error('Không lưu được', errorMessage(e)); } finally { setBusy(false); }
    };

    return (
        <Modal title={students.length === 1 ? `Quyết định: ${students[0].full_name}` : `Quyết định cho ${students.length} học sinh`} onClose={onClose}>
            <div className={s.choice}>
                {OPTIONS.map((o) => (
                    <button key={o.v} type="button" className={`${final === o.v ? s.on : ''} ${sugg.size === 1 && sugg.has(o.v) ? s.sug : ''}`} onClick={() => setFinal(o.v)}>
                        <b><Ico name={o.icon} size={18} />{o.title(grade)}</b><small>{o.hint}</small>
                    </button>
                ))}
            </div>
            {unknown > 0 && <p className={`${s.note} ${s.noteErr}`}>{unknown} học sinh chưa đủ điểm sẽ bị bỏ qua.</p>}
            {differs && <p className={s.note}>Quyết định này khác gợi ý của hệ thống – vui lòng ghi rõ lý do.</p>}
            <div className={s.form} style={{ marginTop: 14 }}>
                <label className={s.wide}>Lý do / ghi chú {needReason && <em>(bắt buộc)</em>}
                    <textarea rows={3} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Hội đồng sư phạm thống nhất ngày …" />
                </label>
            </div>
            <div className={s.actions}>
                <button className={s.btnGhost} onClick={onClose}>Hủy</button>
                <button className={s.btnPrimary} disabled={busy} onClick={submit}><Ico name="success" size={17} />{busy ? 'Đang lưu…' : 'Lưu quyết định'}</button>
            </div>
        </Modal>
    );
}

/** Ngăn kéo hồ sơ xét lên lớp của một học sinh. */
export function StudentDrawer({ studentId, yearId, canManage, onClose, onChanged }: { studentId: number; yearId: number; canManage: boolean; onClose: () => void; onChanged: () => void }) {
    const { data, err, loading, reload } = useLoad(() => api.student(studentId, yearId), [studentId, yearId]);
    const [dec, setDec] = useState(false);
    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !dec) onClose(); };
        document.addEventListener('keydown', k);
        return () => document.removeEventListener('keydown', k);
    }, [onClose, dec]);
    const st = data?.student;
    return (
        <div className={s.drawerBack} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <aside className={s.drawer} role="dialog" aria-label="Hồ sơ xét lên lớp">
                <div className={s.drawerHead}>
                    <span className={s.avatar}>{initials(st?.full_name ?? '··')}</span>
                    <div><h3>{st?.full_name ?? 'Đang tải…'}</h3><small>{st ? `Lớp ${st.class_name} · Mã ${st.code}` : ''}</small></div>
                    <button className={s.iconBtn} onClick={onClose} aria-label="Đóng"><Ico name="x" /></button>
                </div>
                <div className={s.drawerBody}>
                    {loading && !data && <Skeleton rows={8} />}
                    {err && <ErrorBox message={err} onRetry={reload} />}
                    {data && st && (
                        <>
                            <div className={s.miniKpis}>
                                <div><small>Điểm TB năm</small><b>{num(st.gpa)}</b></div>
                                <div><small>Hạng trong lớp</small><b>{st.class_rank ? `${st.class_rank}/${st.class_size}` : '—'}</b></div>
                                <div><small>Học lực</small><b style={{ fontSize: 17 }}>{st.rank ?? '—'}</b></div>
                                <div><small>Hạnh kiểm</small><b style={{ fontSize: 17 }}>{st.conduct ?? '—'}</b></div>
                            </div>
                            <div className={s.toolbar}>
                                <Pill tone={autoTone(st.auto)}>Hệ thống: {st.auto_label}</Pill>
                                <Pill tone={finalTone(st.final)}>Quyết định: {st.final_label}</Pill>
                                <span className={s.spacer} />
                                {canManage && !st.locked && st.auto !== 'unknown' && <button className={s.btnPrimary} onClick={() => setDec(true)}><Ico name="flag" size={17} />Ra quyết định</button>}
                                {st.locked && <Pill tone="violet">Lớp đã khóa sổ</Pill>}
                            </div>
                            {st.reason && <p className={s.muted} style={{ margin: 0 }}><b>Lý do:</b> {st.reason} {st.decided_by && <>· {st.decided_by}, {fmtDateTime(st.decided_at)}</>}</p>}

                            <Card title="Điểm các môn" icon="book">
                                <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Môn</th><th className={s.r}>HK1</th><th className={s.r}>HK2</th><th className={s.r}>Cả năm</th></tr></thead><tbody>
                                {(st.subjects ?? []).map((x) => <tr key={x.subject_id}><td>{x.subject}</td><td className={s.r}><Score v={x.hk1} /></td><td className={s.r}><Score v={x.hk2} /></td><td className={s.r}><Score v={x.year} /></td></tr>)}
                                {!(st.subjects ?? []).length && <tr><td colSpan={4}><Empty text="Chưa có điểm môn nào." /></td></tr>}
                                </tbody></table></div>
                                {st.below5 > 0 && <p className={`${s.note} ${s.noteErr}`}>Có {st.below5} môn dưới 5: {st.low_subjects.map((l) => `${l.subject} (${num(l.year)})`).join(', ')}.</p>}
                            </Card>

                            {data.retakes.length > 0 && (
                                <Card title="Thi lại / rèn luyện hè" icon="repeat">
                                    <ul className={s.list}>{data.retakes.map((r) => (
                                        <li key={r.id}><span><b>{r.subject}</b><small>Điểm năm {num(r.original_score)} · Thi lại {num(r.score)}</small></span>
                                            <Pill tone={r.status === 'passed' ? 'good' : r.status === 'failed' ? 'bad' : 'warn'}>{r.status === 'passed' ? 'Đạt' : r.status === 'failed' ? 'Chưa đạt' : 'Chờ thi'}</Pill></li>
                                    ))}</ul>
                                </Card>
                            )}

                            <Card title="Lịch sử" icon="history">
                                {data.audit.length === 0 && data.history.length === 0 && <Empty text="Chưa có thao tác nào." icon="history" />}
                                {data.history.length > 0 && <div className={s.chips} style={{ marginTop: 0, marginBottom: 12 }}>{data.history.map((h, i) => <Pill key={i} tone={finalTone(h.final_result)}>{h.label}: {FINAL[h.final_result]}</Pill>)}</div>}
                                <ul className={s.tl}>{data.audit.map((a, i) => (
                                    <li key={i}><b>{ACTIONS[a.action] ?? a.action}</b>{a.to_value ? ` → ${FINAL[a.to_value] ?? a.to_value}` : ''}
                                        <small>{a.actor} · {fmtDateTime(a.created_at)}{a.note ? ` · ${a.note}` : ''}</small></li>
                                ))}</ul>
                            </Card>
                        </>
                    )}
                </div>
            </aside>
            {dec && st && <DecideModal yearId={yearId} classId={st.class_id} grade={st.grade} students={[st]} onClose={() => setDec(false)} onDone={() => { setDec(false); reload(); onChanged(); }} />}
        </div>
    );
}