// Đặt tại: frontend/src/modules/academic/assignments/views/MatrixView.tsx
'use client';
import { useEffect, useState } from 'react';
import { asg } from '../api';
import { Card, Ctx, Skel, shortName, subjColor } from '../ui';

export default function MatrixView({ ctx }: { ctx: Ctx }) {
    const [d, setD] = useState<any>(null);
    const [hl, setHl] = useState('');
    useEffect(() => { asg.matrix(ctx.year, ctx.grade).then(setD).catch((e) => ctx.notify(false, e.message)); }, [ctx.year, ctx.grade, ctx.rev]); // eslint-disable-line
    if (!d) return <Skel rows={8} />;
    const q = hl.trim().toLowerCase();
    return (
        <Card title="Ma trận phân công: lớp × môn học" right={<div className="as-acts">
            <input className="as-in" placeholder="🔍 Tô sáng giáo viên…" value={hl} onChange={(e) => setHl(e.target.value)} />
            <button className="as-btn" onClick={() => ctx.openBulk()}>⚡ Phân công hàng loạt</button>
            <button className="as-btn" onClick={() => asg.exportCsv('matrix', { year: ctx.year, grade: ctx.grade || '' }).catch((e) => ctx.notify(false, e.message))}>⬇ Xuất Excel</button>
        </div>}>
            <p className="as-sub" style={{ marginBottom: 10 }}>Bấm vào một ô để đổi giáo viên. Màu ô thể hiện mức tải của giáo viên đó.</p>
            <div className="as-mx"><table>
                <thead><tr><th>Lớp</th>{d.subjects.map((s: any) => <th key={s.id} style={{ borderTop: `4px solid ${subjColor(s.color)}` }}>{s.name}<small>{s.periods} tiết</small></th>)}</tr></thead>
                <tbody>{d.classes.map((c: any) => (
                    <tr key={c.id}>
                        <th><button className="as-chip" style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontWeight: 800 }} onClick={() => ctx.go('classes', { class_id: c.id })}>{c.name}</button><small>GVCN: {c.homeroom ? shortName(c.homeroom) : '—'}</small></th>
                        {d.subjects.map((s: any) => {
                            const cell = d.cells?.[c.id]?.[s.id];
                            if (!cell) return <td key={s.id}><span className="as-cell na">—</span></td>;
                            const match = q && (cell.name.toLowerCase().includes(q) || cell.code.toLowerCase().includes(q));
                            const cls = `as-cell ${cell.level} ${cell.conflict ? 'cf' : ''} ${cell.inactive ? 'ina' : ''} ${q ? (match ? 'hl' : 'dim') : ''}`;
                            return <td key={s.id}><button className={cls} onClick={() => ctx.openReassign(cell.id)} title={`${cell.name} (${cell.code}) · ${cell.periods} tiết/tuần${cell.conflict ? ' · TRÙNG LỊCH' : ''}`}>{shortName(cell.name)}</button></td>;
                        })}
                    </tr>))}</tbody>
            </table></div>
            <div className="as-leg">
                {[['#e0f2fe', 'Thiếu giờ'], ['#d1fae5', 'Đủ giờ'], ['#fef3c7', 'Gần tối đa'], ['#ffe4e6', 'Quá tải']].map(([c, l]) => <span key={l}><i style={{ background: c }} />{l}</span>)}
                <span><i style={{ border: '2px solid #e11d48' }} />Trùng lịch</span><span><i style={{ background: '#fecaca' }} />Giáo viên đã nghỉ</span>
            </div>
        </Card>
    );
}