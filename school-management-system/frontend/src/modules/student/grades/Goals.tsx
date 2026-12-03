'use client';
import React, { useState } from 'react';
import { del, get, put, qs } from './api';
import { Badge, Bar, Confirm, Empty, ErrorBox, Modal, SEM_LABEL, Skeleton, fmt, scoreColor, useLoad, useToast } from './ui';

export function GoalModal({ ctx, subjects, init, onClose, onSaved }: any) {
    const toast = useToast();
    const [sem, setSem] = useState<number>(init?.semester ?? ctx.sem ?? 1);
    const [sub, setSub] = useState<string>(init?.subject_id ? String(init.subject_id) : '');
    const [target, setTarget] = useState<string>(init?.target ? String(init.target) : '8.0');
    const [note, setNote] = useState<string>(init?.note || '');
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try {
            const r = await put('/goals', { year_id: ctx.yearId, semester: sem, subject_id: sub || null, target: target.replace(',', '.'), note });
            toast(r.message || 'Đã lưu mục tiêu', 'ok'); onSaved && onSaved(); onClose();
        } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
    };
    return (
        <Modal title="🎯 Đặt mục tiêu điểm" sub="Hệ thống sẽ tính bạn cần bao nhiêu điểm ở bài tiếp theo" onClose={onClose}
               footer={<><button className="sg-btn ghost" onClick={onClose}>Huỷ</button><button className="sg-btn primary" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu mục tiêu'}</button></>}>
            <div className="sg-field"><label>Học kỳ</label>
                <div className="sg-seg">{[1, 2, 0].map((s) => <button key={s} className={sem === s ? 'on' : ''} onClick={() => setSem(s)}>{SEM_LABEL[s]}</button>)}</div></div>
            <div className="sg-field"><label>Môn học</label>
                <select className="sg-select" style={{ width: '100%' }} value={sub} onChange={(e) => setSub(e.target.value)}>
                    <option value="">ĐTB chung (tất cả môn)</option>
                    {(subjects || []).filter((s: any) => s.kind === 'score').map((s: any) => <option key={s.subject_id} value={s.subject_id}>{s.name}</option>)}
                </select></div>
            <div className="sg-field"><label>Điểm mục tiêu: <b style={{ color: scoreColor(Number(target)) }}>{target}</b></label>
                <input type="range" min="3" max="10" step="0.1" value={target} onChange={(e) => setTarget(e.target.value)} style={{ width: '100%' }} />
                <div className="sg-row">{['5.0', '6.5', '8.0', '9.0'].map((v) => <button key={v} className="sg-btn sm" onClick={() => setTarget(v)}>{v}</button>)}</div></div>
            <div className="sg-field"><label>Ghi chú (tuỳ chọn)</label><input className="sg-input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Đạt Giỏi để xét học bổng" /></div>
        </Modal>
    );
}

export default function Goals({ ctx }: { ctx: any }) {
    const toast = useToast();
    const { data, loading, error, reload } = useLoad(() => get('/goals' + qs({ year_id: ctx.yearId })), [ctx.yearId]);
    const subs = useLoad(() => get('/grades' + qs({ year_id: ctx.yearId, semester: 1 })), [ctx.yearId]);
    const [edit, setEdit] = useState<any>(null);
    const [rm, setRm] = useState<any>(null);
    const list: any[] = data?.data || [];
    const done = list.filter((g) => g.status === 'achieved').length;

    const remove = async () => {
        try { const r = await del('/goals/' + rm.id); toast(r.message || 'Đã xoá', 'ok'); setRm(null); reload(); } catch (e: any) { toast(e.message, 'err'); }
    };
    return (
        <div className="sg-grid">
            <div className="sg-card sg-row" style={{ justifyContent: 'space-between' }}>
                <div><h3 style={{ margin: 0 }}>🎯 Mục tiêu học tập của tôi</h3><div className="sg-muted">Đạt {done}/{list.length} mục tiêu · điểm cập nhật theo bảng điểm thật</div></div>
                <button className="sg-btn primary" onClick={() => setEdit({})}>＋ Đặt mục tiêu mới</button>
            </div>
            {loading ? <Skeleton h={200} /> : error ? <ErrorBox msg={error} onRetry={reload} /> : !list.length ? (
                <div className="sg-card"><Empty icon="🎯" title="Bạn chưa đặt mục tiêu nào" text="Đặt mục tiêu để biết cần bao nhiêu điểm ở bài kiểm tra tới." action={<button className="sg-btn primary" style={{ marginTop: 12 }} onClick={() => setEdit({})}>Đặt mục tiêu đầu tiên</button>} /></div>
            ) : (
                <div className="sg-grid sg-g2">
                    {list.map((g) => {
                        const col = g.status === 'achieved' ? '#0e9f8e' : g.status === 'behind' ? '#e0702a' : '#8aa0b8';
                        return (
                            <div key={g.id} className="sg-card sg-goal" style={{ ['--c' as any]: col }}>
                                <div className="sg-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                                    <div><b style={{ fontSize: 17 }}>{g.name}</b><div className="sg-muted">{SEM_LABEL[g.semester]}{g.note ? ' · ' + g.note : ''}</div></div>
                                    <Badge text={g.status === 'achieved' ? 'Đã đạt' : g.status === 'behind' ? 'Chưa đạt' : 'Chờ có điểm'} color={col} />
                                </div>
                                <div className="sg-row" style={{ margin: '12px 0 6px', gap: 22 }}>
                                    <span>Hiện tại <b style={{ fontSize: 22, color: scoreColor(g.current) }}>{fmt(g.current)}</b></span>
                                    <span>Mục tiêu <b style={{ fontSize: 22 }}>{fmt(g.target)}</b></span>
                                    {g.gap !== null && g.gap > 0 ? <span className="sg-down">Còn thiếu <b>{g.gap}</b></span> : null}
                                </div>
                                <Bar value={g.current} color={col} h={10} />
                                {g.need ? (
                                    <div className="sg-ins info" style={{ marginTop: 12, cursor: 'default' }}><i>🧮</i><div>
                                        {g.need.feasible ? <>Cần điểm <b>cuối kỳ ≥ {g.need.ck}</b> để đạt {g.target}{g.need.assumed_gk ? ' (nếu giữa kỳ bằng cuối kỳ)' : ''}.</> : <>Mục tiêu {g.target} rất khó đạt trong học kỳ này (cần cuối kỳ &gt; 10).</>}</div></div>
                                ) : null}
                                {g.hint && g.hint.hk2_needed !== undefined ? <div className="sg-ins info" style={{ marginTop: 12, cursor: 'default' }}><i>🧮</i><div>Cần <b>TBM HK2 ≥ {g.hint.hk2_needed}</b> để đạt {g.target} cả năm.</div></div> : null}
                                {g.hint && g.hint.avg_needed_remaining !== undefined ? <div className="sg-ins info" style={{ marginTop: 12, cursor: 'default' }}><i>🧮</i><div>Các môn còn lại cần trung bình <b>≥ {g.hint.avg_needed_remaining}</b>.</div></div> : null}
                                <div className="sg-row" style={{ marginTop: 14 }}>
                                    {g.subject_id ? <button className="sg-btn sm" onClick={() => ctx.openSubject(g.subject_id, g.semester === 0 ? 1 : g.semester)}>Xem môn</button> : null}
                                    <button className="sg-btn sm" onClick={() => ctx.go('simulate')}>Giả lập</button>
                                    <button className="sg-btn sm" onClick={() => setEdit(g)}>Sửa</button>
                                    <button className="sg-btn sm danger" onClick={() => setRm(g)}>Xoá</button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            {edit ? <GoalModal ctx={ctx} subjects={subs.data?.data?.rows} init={edit} onClose={() => setEdit(null)} onSaved={reload} /> : null}
            {rm ? <Confirm title="Xoá mục tiêu?" danger okText="Xoá" text={`Bạn muốn xoá mục tiêu "${rm.name}" (${SEM_LABEL[rm.semester]})?`} onOk={remove} onCancel={() => setRm(null)} /> : null}
        </div>
    );
}