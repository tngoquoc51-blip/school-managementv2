// Đặt tại: frontend/src/modules/academic/assignments/views/TeachersView.tsx
'use client';
import { useEffect, useState } from 'react';
import { asg } from '../api';
import { Card, Ctx, Empty, Level, LoadBar, LEVEL, Skel } from '../ui';

export default function TeachersView({ ctx }: { ctx: Ctx }) {
    const [q, setQ] = useState('');
    const [level, setLevel] = useState<string>(ctx.nav.level ?? '');
    const [subject, setSubject] = useState<string>(ctx.nav.subject_id ? String(ctx.nav.subject_id) : '');
    const [list, setList] = useState<any[] | null>(null);
    useEffect(() => {
        const h = setTimeout(() => { setList(null); asg.teachers(ctx.year, { q, level, subject_id: subject }).then(setList).catch((e) => ctx.notify(false, e.message)); }, q ? 300 : 0);
        return () => clearTimeout(h);
    }, [ctx.year, q, level, subject, ctx.rev]); // eslint-disable-line
    return (
        <Card title="Giáo viên & khối lượng giảng dạy" right={<div className="as-acts">
            <button className="as-btn" onClick={() => ctx.openBulk()}>⚡ Phân công hàng loạt</button>
            <button className="as-btn" onClick={() => asg.exportCsv('teachers', { year: ctx.year }).catch((e) => ctx.notify(false, e.message))}>⬇ Xuất Excel</button></div>}>
            <div className="as-tool">
                <input className="as-in" placeholder="🔍 Tìm tên hoặc mã giáo viên…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
                <select className="as-sel" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Mọi môn</option>{ctx.meta.subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                <select className="as-sel" value={level} onChange={(e) => setLevel(e.target.value)}><option value="">Mọi mức tải</option>{Object.entries(LEVEL).map(([k, v]) => <option key={k} value={k}>{v.l}</option>)}</select>
                {(q || level || subject) && <button className="as-btn sm" onClick={() => { setQ(''); setLevel(''); setSubject(''); }}>Xóa lọc</button>}
                {list && <span className="as-sub">{list.length} giáo viên</span>}
            </div>
            {!list ? <Skel rows={5} /> : list.length === 0 ? <Empty text="Không có giáo viên phù hợp." /> : (
                <div className="as-tg">{list.map((t) => (
                    <button key={t.id} className="as-tc" onClick={() => ctx.openTeacher(t.id)}>
                        <div className="top"><div style={{ display: 'flex', gap: 10 }}><span className="as-av">{t.full_name.trim().split(/\s+/).pop()?.[0]}</span>
                            <div><h4>{t.full_name}</h4><span className="as-sub">{t.code} · {t.main_subject}</span></div></div><Level level={t.level} /></div>
                        <LoadBar periods={t.periods} limits={ctx.meta.limits} />
                        <div className="as-chips">{t.homeroom && <span className="as-pill a">GVCN {t.homeroom.name}</span>}
                            {t.assignments_list.slice(0, 5).map((a: any) => <span key={a.cs_id} className="as-pill">{a.class_name}</span>)}
                            {t.assignments_list.length > 5 && <span className="as-pill">+{t.assignments_list.length - 5}</span>}</div>
                    </button>))}</div>
            )}
        </Card>
    );
}