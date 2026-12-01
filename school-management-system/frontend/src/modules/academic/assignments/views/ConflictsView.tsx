// Đặt tại: frontend/src/modules/academic/assignments/views/ConflictsView.tsx
'use client';
import { useEffect, useState } from 'react';
import { asg } from '../api';
import { Card, Ctx, Empty, Skel } from '../ui';

export default function ConflictsView({ ctx }: { ctx: Ctx }) {
    const [list, setList] = useState<any[] | null>(null);
    useEffect(() => { setList(null); asg.conflicts(ctx.year).then(setList).catch((e) => ctx.notify(false, e.message)); }, [ctx.year, ctx.rev]); // eslint-disable-line
    if (!list) return <Skel />;
    return (
        <Card title={`Xung đột lịch giảng dạy (${list.length})`}>
            {list.length === 0 ? <div className="as-ok">✅ Không có giáo viên nào bị xếp dạy hai lớp cùng một tiết. Thời khóa biểu hiện tại hợp lệ.</div> : (
                <div className="as-alerts">{list.map((c, i) => (
                    <div key={i} className="as-alert danger" style={{ cursor: 'default' }}>
                        <i>🔴</i>
                        <div style={{ flex: 1 }}>
                            <b>{c.teacher} ({c.code}) · {c.weekday_label}, tiết {c.period}</b>
                            <span>Đang được xếp dạy {c.items.length} lớp cùng lúc:</span>
                            <div className="as-chips" style={{ marginTop: 6 }}>{c.items.map((it: any) => (
                                <button key={it.cs_id} className="as-chip" onClick={() => ctx.openReassign(it.cs_id)} title="Đổi giáo viên cho lớp này">Lớp {it.class_name} – {it.subject} ✎</button>))}</div>
                        </div>
                    </div>))}</div>
            )}
        </Card>
    );
}