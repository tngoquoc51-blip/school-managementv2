'use client';

import { useState } from 'react';
import { sd } from './api';
import { SEM, gradeColor, num } from './format';
import type { SectionProps } from './types';
import { Badge, Empty, Field, Icon, Modal, Progress, Select, useFetch, useUi } from './ui';

export function GoalsCard({ d, reload, onGoal, onSim }: SectionProps) {
    const { toast, error, confirm } = useUi();
    const goals: any[] = d.planner.goals;
    const remove = async (g: any) => {
        const c = await confirm({ title: 'Xóa mục tiêu này?', message: `${g.name} · ${SEM[g.semester]} · ${num(g.target)}`, danger: true, confirmText: 'Xóa' });
        if (c.ok) { try { await sd.deleteGoal(g.id); toast('ok', 'Đã xóa mục tiêu'); reload(); } catch (e) { error(e); } }
    };
    return (
        <div className="sd-card">
            <h2><span>Mục tiêu học tập</span><span style={{ display: 'flex', gap: '.4em' }}><button className="sd-btn sd-btn-sm sd-btn-ghost" onClick={onSim}><Icon name="chart" size={14} />Giả lập điểm</button><button className="sd-btn sd-btn-sm sd-btn-primary" onClick={onGoal}><Icon name="plus" size={14} />Đặt mục tiêu</button></span></h2>
            {goals.length === 0 ? <Empty icon="star" title="Em chưa đặt mục tiêu nào">Đặt mục tiêu điểm trung bình hoặc điểm từng môn để theo dõi tiến độ của mình.</Empty> : (
                <div className="sd-stack">
                    {goals.map((g) => {
                        const gap = g.current === null ? null : Math.round((g.target - g.current) * 100) / 100;
                        const reached = gap !== null && gap <= 0;
                        return (
                            <div key={g.id} className="sd-goal">
                                <div className="sd-goal-top"><b>{g.name} <span className="sd-muted" style={{ fontWeight: 500 }}>· {SEM[g.semester]}</span></b>
                                    <span style={{ display: 'flex', gap: '.4em', alignItems: 'center' }}>{reached ? <Badge tone="ok">Đã đạt</Badge> : gap !== null ? <Badge tone="warn">Còn thiếu {num(gap, 2)}</Badge> : <Badge tone="mute">Chưa có điểm</Badge>}
                                        <button className="sd-icon-btn danger" aria-label="Xóa mục tiêu" onClick={() => remove(g)}><Icon name="trash" size={16} /></button></span></div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.95em' }}><span>Hiện tại <b style={{ color: gradeColor(g.current) }}>{num(g.current, 2)}</b></span><span>Mục tiêu <b>{num(g.target)}</b></span></div>
                                <Progress value={g.current === null ? 0 : Math.min(100, (g.current / g.target) * 100)} tone={reached ? 'ok' : 'info'} />
                                {g.note && <small className="sd-muted">{g.note}</small>}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export function GoalModal({ d, onClose, onSaved }: { d: any; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const subjects = useFetch(() => sd.subjects(), []);
    const [f, setF] = useState<any>({ subject_id: 0, semester: 0, target: 8, note: '' });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        setBusy(true);
        try { const r: any = await sd.saveGoal({ subject_id: Number(f.subject_id), semester: Number(f.semester), target: Number(f.target), note: f.note || undefined }); toast('ok', r.message); onSaved(); } catch (e) { error(e); } finally { setBusy(false); }
    };
    const cur = Number(f.subject_id) === 0 ? (Number(f.semester) === 1 ? d.academic.avg1 : Number(f.semester) === 2 ? d.academic.avg2 : d.academic.avg_year) : (() => { const s = d.academic.subjects.find((x: any) => x.id === Number(f.subject_id)); return s ? (Number(f.semester) === 1 ? s.hk1 : Number(f.semester) === 2 ? s.hk2 : s.year) : null; })();
    return (
        <Modal small title="Đặt mục tiêu học tập" sub="Mỗi mục tiêu theo môn và học kỳ chỉ có một, đặt lại sẽ cập nhật." onClose={onClose}
               footer={<><button className="sd-btn sd-btn-ghost" onClick={onClose}>Hủy</button><button className="sd-btn sd-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />Lưu mục tiêu</button></>}>
            <div className="sd-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Mục tiêu cho"><Select value={f.subject_id} onChange={(v) => set('subject_id', Number(v))} options={[{ value: 0, label: 'Điểm trung bình chung' }, ...(subjects.data || []).map((s) => ({ value: s.id, label: s.name }))]} /></Field>
                <Field label="Kỳ học"><Select value={f.semester} onChange={(v) => set('semester', Number(v))} options={[{ value: 0, label: 'Cả năm' }, { value: 1, label: 'Học kỳ 1' }, { value: 2, label: 'Học kỳ 2' }]} /></Field>
                <Field label={`Điểm mục tiêu: ${num(f.target)}`} hint={cur !== null && cur !== undefined ? `Hiện tại em đang đạt ${num(cur, 2)}` : undefined}><input type="range" className="sd-range" min={1} max={10} step={0.1} value={f.target} onChange={(e) => set('target', e.target.value)} /></Field>
                <Field label="Ghi chú cho bản thân"><input className="sd-input" maxLength={200} value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="VD: Cố gắng đạt học sinh Giỏi" /></Field>
            </div>
        </Modal>
    );
}

/** Giả lập: cần đạt bao nhiêu ở HK2 để điểm cả năm đạt mục tiêu. Điểm năm = (HK1 + 2×HK2) ÷ 3. */
export function SimModal({ d, onClose }: { d: any; onClose: () => void }) {
    const a = d.academic;
    const subjects: any[] = a.subjects;
    const [sid, setSid] = useState<number>(0);
    const [target, setTarget] = useState(8);
    const s = subjects.find((x) => x.id === sid);
    const h1: number | null = sid === 0 ? a.avg1 : s?.hk1 ?? null;
    const h2: number | null = sid === 0 ? a.avg2 : s?.hk2 ?? null;
    const need = h1 === null ? null : Math.round(((3 * target - h1) / 2) * 100) / 100;
    const [try2, setTry2] = useState<number | null>(null);
    const t2 = try2 ?? h2 ?? 8;
    const res = h1 === null ? null : Math.round(((h1 + 2 * t2) / 3) * 100) / 100;
    return (
        <Modal title="Giả lập điểm cả năm" sub="Điểm cả năm = (Học kỳ 1 + 2 × Học kỳ 2) ÷ 3" onClose={onClose} footer={<button className="sd-btn sd-btn-ghost" onClick={onClose}>Đóng</button>}>
            <div className="sd-sim">
                <div className="sd-form">
                    <Field label="Tính cho"><Select value={sid} onChange={(v) => { setSid(Number(v)); setTry2(null); }} options={[{ value: 0, label: 'Điểm trung bình chung' }, ...subjects.map((x) => ({ value: x.id, label: x.name }))]} /></Field>
                    <Field label={`Mục tiêu cả năm: ${num(target)}`}><input type="range" className="sd-range" min={5} max={10} step={0.1} value={target} onChange={(e) => setTarget(Number(e.target.value))} /></Field>
                </div>
                {h1 === null ? <div className="sd-note warn"><Icon name="alert" size={18} /><span>Em chưa có điểm học kỳ 1 của mục này nên chưa tính được.</span></div> : (
                    <>
                        <div className="sd-sim-out"><small className="sd-muted">Điểm học kỳ 1 của em: <b>{num(h1, 2)}</b>. Để cả năm đạt {num(target)}, học kỳ 2 em cần đạt</small>
                            <div className="sd-big">{need !== null && need > 10 ? 'Không khả thi' : need !== null && need <= 0 ? 'Đã đạt chắc' : num(need, 2)}</div>
                            <small className="sd-muted">{need !== null && need > 10 ? 'Mục tiêu này vượt quá 10 điểm ở học kỳ 2. Em thử hạ mục tiêu nhé.' : need !== null && need <= 0 ? 'Dù học kỳ 2 thế nào em vẫn đạt mục tiêu.' : need !== null && need > 9 ? 'Mục tiêu rất cao, cần nỗ lực lớn.' : 'Mục tiêu hoàn toàn trong tầm tay nếu em giữ nhịp học đều.'}</small></div>
                        <div className="sd-form" style={{ gridTemplateColumns: '1fr' }}>
                            <Field label={`Nếu học kỳ 2 em đạt: ${num(t2)}`}><input type="range" className="sd-range" min={0} max={10} step={0.1} value={t2} onChange={(e) => setTry2(Number(e.target.value))} /></Field>
                            <div className="sd-total"><span>Điểm cả năm dự kiến</span><span style={{ color: gradeColor(res) }}>{num(res, 2)}</span></div>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}