// Đặt tại: frontend/src/modules/student/subjects/parts/PersonalTab.tsx
'use client';
import { useState } from 'react';
import { sb } from '../api';
import { dmyHm, fmt, rankOf, tone } from '../format';
import { Card } from '../ui';

export default function PersonalTab({ d, sem, yearId, notify, reload }: { d: any; sem: number; yearId: number; notify: (t: 'ok' | 'err' | 'info', s: string) => void; reload: () => void }) {
    const semV = sem === 0 ? 2 : sem;
    const goalRow = d.goals.find((g: any) => g.semester === sem);
    const [target, setTarget] = useState<string>(goalRow ? String(Number(goalRow.target)) : '8.0');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const cur = sem === 0 ? (d.semesters[0].tbm !== null && d.semesters[1].tbm !== null ? Math.round(((d.semesters[0].tbm + 2 * d.semesters[1].tbm) / 3) * 10) / 10 : null) : d.semesters[semV - 1].tbm;
    const run = async (fn: () => Promise<any>, after?: () => void) => {
        setBusy(true);
        try { const r = await fn(); notify('ok', r.message); after?.(); reload(); } catch (e: any) { notify('err', e.message); } finally { setBusy(false); }
    };
    const t = Number(goalRow?.target);
    return (
        <>
            <Card title={`Mục tiêu điểm · ${sem === 0 ? 'Cả năm' : `Học kỳ ${sem}`}`}>
                {!d.features.goals && <div className="sb-note">Chức năng đặt mục tiêu cần tạo bảng dữ liệu. Nhờ quản trị viên chạy file <b>student_subjects.sql</b>.</div>}
                <div className="sb-tool" style={{ marginTop: d.features.goals ? 0 : 12 }}>
                    <label style={{ fontWeight: 700 }}>Mục tiêu của em:</label>
                    <input className="sb-in" type="number" min={0} max={10} step={0.1} value={target} onChange={(e) => setTarget(e.target.value)} style={{ width: 110 }} aria-label="Điểm mục tiêu" />
                    <button className="sb-btn pri" disabled={busy || !d.features.goals} onClick={() => run(() => sb.setGoal({ year_id: yearId, semester: sem, subject_id: d.subject.id, target: Number(target) }))}>{goalRow ? 'Cập nhật mục tiêu' : 'Đặt mục tiêu'}</button>
                    {goalRow && <button className="sb-btn bad" disabled={busy} onClick={() => run(() => sb.deleteGoal(yearId, sem, d.subject.id))}>Xóa mục tiêu</button>}
                </div>
                {goalRow && (
                    <div style={{ marginTop: 16 }}>
                        <div className="sb-vs"><span>Hiện tại <b className={`sb-score ${tone(cur)}`} style={{ fontSize: 18 }}>{fmt(cur)}</b> / Mục tiêu <b>{t.toFixed(1)}</b> ({rankOf(t)})</span></div>
                        <div className="sb-track" style={{ margin: '10px 0', ['--c' as any]: '#0284c7' }}>
                            <i style={{ width: `${Math.min(100, ((cur ?? 0) / 10) * 100)}%` }} /><u style={{ left: `${(t / 10) * 100}%` }} />
                        </div>
                        {cur === null ? <div className="sb-note">Chưa có điểm để so sánh với mục tiêu.</div> : cur >= t ? <div className="sb-ok">🎉 Chúc mừng! Em đã đạt mục tiêu này.</div> : <div className="sb-note">Còn thiếu <b>{(t - cur).toFixed(1)}</b> điểm. Thử tab “Mô phỏng điểm” để biết cần đạt bao nhiêu ở bài kiểm tra tiếp theo.</div>}
                    </div>
                )}
            </Card>

            <Card title="Ghi chú học tập của tôi" right={<span className="sb-meta">Chỉ mình bạn nhìn thấy</span>}>
                {!d.features.notes && <div className="sb-note">Chức năng ghi chú cần tạo bảng dữ liệu. Nhờ quản trị viên chạy file <b>student_subjects.sql</b>.</div>}
                <div className="sb-field" style={{ marginTop: d.features.notes ? 0 : 12 }}>
                    <label htmlFor="sbnote">Ghi lại điều cần nhớ: phần chưa hiểu, câu hỏi hỏi thầy cô, kế hoạch ôn tập…</label>
                    <textarea id="sbnote" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: Ôn lại chương 3 trước bài kiểm tra 15 phút tuần sau" />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span className="sb-meta">{note.length}/500</span>
                        <button className="sb-btn pri" disabled={busy || !d.features.notes || note.trim().length < 2} onClick={() => run(() => sb.addNote({ year_id: yearId, subject_id: d.subject.id, content: note }), () => setNote(''))}>Lưu ghi chú</button></div>
                </div>
                <div className="sb-rows" style={{ marginTop: 14 }}>
                    {d.notes.length === 0 ? <div className="sb-empty">Chưa có ghi chú nào.</div> : d.notes.map((n: any) => (
                        <div key={n.id} className="sb-row"><div><b style={{ fontWeight: 600, whiteSpace: 'pre-wrap' }}>{n.content}</b><span className="s">{dmyHm(n.created_at)}</span></div>
                            <button className="sb-btn sm bad" disabled={busy} onClick={() => run(() => sb.deleteNote(n.id))}>Xóa</button></div>
                    ))}
                </div>
            </Card>
        </>
    );
}