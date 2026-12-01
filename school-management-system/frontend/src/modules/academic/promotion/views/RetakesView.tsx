'use client';

import { useState } from 'react';
import s from '../promotion.module.css';
import { api, errorMessage } from '../api';
import { num } from '../format';
import { useLoad } from '../hooks';
import type { Meta, RetakeRow } from '../types';
import { Card, Empty, ErrorBox, Ico, Pill, Skeleton, useFb } from '../ui';

export default function RetakesView({ meta, yearId, refreshKey, onChanged, openStudent }: { meta: Meta; yearId: number; refreshKey: number; onChanged: () => void; openStudent: (id: number) => void }) {
    const [status, setStatus] = useState('pending');
    const [cls, setCls] = useState(0);
    const { data, err, reload } = useLoad(() => api.retakes(yearId, status || undefined, cls || null), [yearId, status, cls, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={6} />;
    const c = data.counts;
    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <div className={s.seg}>
                    {([['pending', `Chờ điểm ${c.pending}`], ['passed', `Đạt ${c.passed}`], ['failed', `Chưa đạt ${c.failed}`], ['', 'Tất cả']] as [string, string][]).map(([k, l]) => (
                        <button key={k} className={status === k ? s.segOn : ''} onClick={() => setStatus(k)}>{l}</button>
                    ))}
                </div>
                <span className={s.spacer} />
                <select className={s.select} value={cls} onChange={(e) => setCls(Number(e.target.value))}>
                    <option value={0}>Tất cả các lớp</option>
                    {meta.classes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
            </div>
            <p className={s.muted} style={{ margin: 0 }}>Điểm thi lại từ 5 trở lên là đạt. Khi mọi môn của học sinh đã có điểm, hệ thống tự chuyển quyết định: đạt hết → lên lớp, còn môn chưa đạt → ở lại lớp.</p>
            <Card>
                {data.rows.length === 0 ? <Empty text="Không có môn thi lại nào trong bộ lọc này. Môn thi lại được tạo khi bạn chọn “Thi lại / rèn luyện hè” cho học sinh." icon="repeat" /> : (
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Học sinh</th><th>Lớp</th><th>Môn</th><th className={s.r}>Điểm năm</th><th>Ngày thi</th><th>Điểm thi lại</th><th>Kết quả</th><th /></tr></thead><tbody>
                    {data.rows.map((r) => <Row key={r.id} r={r} can={meta.me.can_manage} openStudent={openStudent} onSaved={() => { reload(); onChanged(); }} />)}
                    </tbody></table></div>
                )}
            </Card>
        </div>
    );
}

function Row({ r, can, openStudent, onSaved }: { r: RetakeRow; can: boolean; openStudent: (id: number) => void; onSaved: () => void }) {
    const fb = useFb();
    const [score, setScore] = useState(r.score == null ? '' : String(r.score));
    const [date, setDate] = useState(r.exam_date ?? '');
    const [busy, setBusy] = useState(false);
    const save = async () => {
        const v = score.trim() === '' ? null : Number(score.replace(',', '.'));
        if (v !== null && (isNaN(v) || v < 0 || v > 10)) { fb.error('Điểm không hợp lệ', 'Nhập số từ 0 đến 10.'); return; }
        setBusy(true);
        try { const x = await api.saveRetake(r.id, v, date || null); fb.success('Đã lưu điểm thi lại', x.status === 'passed' ? 'Đạt' : x.status === 'failed' ? 'Chưa đạt' : 'Chờ điểm'); onSaved(); }
        catch (e) { fb.error('Không lưu được', errorMessage(e)); } finally { setBusy(false); }
    };
    return (
        <tr>
            <td><button className={s.rowBtn} onClick={() => openStudent(r.student_id)}>{r.full_name}</button><small className={s.sub}>{r.code}</small></td>
            <td>{r.class_name}</td><td>{r.subject}</td><td className={s.r}><b>{num(r.original_score)}</b></td>
            <td><input className={s.dateIn} type="date" value={date} disabled={!can} onChange={(e) => setDate(e.target.value)} /></td>
            <td><input className={s.scoreIn} inputMode="decimal" value={score} disabled={!can} placeholder="—" onChange={(e) => setScore(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} /></td>
            <td><Pill tone={r.status === 'passed' ? 'good' : r.status === 'failed' ? 'bad' : 'warn'}>{r.status === 'passed' ? 'Đạt' : r.status === 'failed' ? 'Chưa đạt' : 'Chờ điểm'}</Pill></td>
            <td className={s.r}>{can && <button className={s.btnSoft} disabled={busy} onClick={save}><Ico name="success" size={16} />Lưu</button>}</td>
        </tr>
    );
}