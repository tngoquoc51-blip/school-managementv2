// Đặt tại: frontend/src/modules/academic/assignments/views/SuggestView.tsx
'use client';
import { useEffect, useState } from 'react';
import { asg } from '../api';
import { Card, Ctx, Empty, Skel } from '../ui';

export default function SuggestView({ ctx }: { ctx: Ctx }) {
    const [d, setD] = useState<any>(null);
    const [pick, setPick] = useState<Set<number>>(new Set());
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        setD(null);
        asg.suggest(ctx.year).then((x) => { setD(x); setPick(new Set(x.proposals.map((p: any) => p.cs_id))); }).catch((e) => ctx.notify(false, e.message));
    }, [ctx.year, ctx.rev]); // eslint-disable-line
    if (!d) return <Skel rows={5} />;
    const toggle = (id: number) => setPick((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const apply = async () => {
        const items = d.proposals.filter((p: any) => pick.has(p.cs_id)).map((p: any) => ({ cs_id: p.cs_id, teacher_id: p.to_id }));
        if (!items.length || !window.confirm(`Áp dụng ${items.length} đề xuất? Hệ thống sẽ đổi giáo viên thật và ghi nhật ký (có thể hoàn tác).`)) return;
        setBusy(true);
        try { const r = await asg.apply(items); ctx.notify(true, r.message); ctx.changed(); } catch (e: any) { ctx.notify(false, e.message); } finally { setBusy(false); }
    };
    return (
        <Card title="Đề xuất cân bằng khối lượng giảng dạy" right={<button className="as-btn pri" disabled={!pick.size || busy} onClick={apply}>{busy ? 'Đang áp dụng…' : `✔ Áp dụng ${pick.size} đề xuất`}</button>}>
            <p className="as-sub" style={{ marginBottom: 10 }}>Hệ thống chuyển bớt lớp từ giáo viên dạy trên {d.limits.std} tiết sang giáo viên cùng chuyên môn đang ít giờ, không gây trùng thời khóa biểu.</p>
            {d.proposals.length === 0 ? <Empty text="Không có đề xuất: không giáo viên nào dạy vượt định mức hoặc không có người thay thế phù hợp." /> : (
                <div className="as-tw"><table className="as-t">
                    <thead><tr><th /><th>Lớp · Môn</th><th>Từ giáo viên</th><th /><th>Sang giáo viên</th></tr></thead>
                    <tbody>{d.proposals.map((p: any) => (
                        <tr key={p.cs_id}>
                            <td><input type="checkbox" checked={pick.has(p.cs_id)} onChange={() => toggle(p.cs_id)} /></td>
                            <td><b>Lớp {p.class_name}</b><span className="as-sub">{p.subject} · {p.periods} tiết</span></td>
                            <td>{p.from}<span className="as-sub">{p.from_before} → <b style={{ color: '#047857' }}>{p.from_after}</b> tiết</span></td>
                            <td style={{ fontSize: '1.4em' }}>➜</td>
                            <td>{p.to}<span className="as-sub">{p.to_before} → <b style={{ color: '#0369a1' }}>{p.to_after}</b> tiết</span></td>
                        </tr>))}</tbody>
                </table></div>
            )}
            {d.unresolved.length > 0 && <div className="as-warn">Chưa cân bằng được: {d.unresolved.map((u: any) => `${u.name} (${u.periods} tiết)`).join(', ')}. Hãy phân công thủ công hoặc bổ sung giáo viên cùng bộ môn.</div>}
        </Card>
    );
}