'use client';

import { useEffect, useState } from 'react';
import { adminExams } from '@/services/adminExams';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Empty, Spinner } from './ui';
import { KIND, TEST_STATUS, dmy, errMsg, hm } from './lib';
import type { ExCtx } from './types';

export default function TestsTab({ ctx }: { ctx: ExCtx }) {
    const toast = useToast();
    const [d, setD] = useState<any | null>(null);
    const [f, setF] = useState({ q: '', status: '', semester: '', class_id: '', teacher_id: '' });

    useEffect(() => {
        const t = setTimeout(() => {
            setD(null);
            adminExams.tests({ year: ctx.year, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })
                .then(setD).catch((e) => { toast.error('Không tải được bài kiểm tra', errMsg(e)); setD({ available: true, items: [], summary: [] }); });
        }, 250);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ctx.year, ctx.tick, f]);

    if (d && !d.available) return <div className="ex-card"><Empty icon="info" title="Chưa có dữ liệu bài kiểm tra" text="Bảng sm_tch_tests (do giáo viên bộ môn tạo ở mục Kiểm tra) chưa tồn tại trong CSDL." /></div>;
    const n = (s: string) => Number(d?.summary?.find((x: any) => x.status === s)?.n || 0);
    const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card">
                <div className="ex-bar-row">
                    <input className="ex-in" style={{ minWidth: 240 }} placeholder="Tìm theo tên bài, giáo viên, lớp…" value={f.q} onChange={(e) => set('q', e.target.value)} />
                    <select className="ex-sel" value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">Mọi trạng thái</option>{Object.entries(TEST_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                    <select className="ex-sel" value={f.semester} onChange={(e) => set('semester', e.target.value)}><option value="">Cả năm</option><option value="1">Học kỳ 1</option><option value="2">Học kỳ 2</option></select>
                    <select className="ex-sel" value={f.class_id} onChange={(e) => set('class_id', e.target.value)}><option value="">Mọi lớp</option>{ctx.meta.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                    <select className="ex-sel" value={f.teacher_id} onChange={(e) => set('teacher_id', e.target.value)}><option value="">Mọi giáo viên</option>{ctx.meta.teachers.map((t: any) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>
                </div>
                <div className="ex-legend" style={{ marginTop: 12 }}>{Object.entries(TEST_STATUS).map(([k, v]) => <span key={k}><Badge tone={v.tone}>{v.label}</Badge> <b>{n(k)}</b></span>)}</div>
            </div>
            {!d ? <Spinner /> : d.items.length === 0 ? <div className="ex-card"><Empty icon="list" title="Không có bài kiểm tra phù hợp" text="Bài kiểm tra do giáo viên bộ môn và GVCN tạo ở mục Kiểm tra sẽ hiển thị tại đây." /></div> : (
                <div className="ex-tw"><table className="ex-t"><thead><tr><th>Bài kiểm tra</th><th>Lớp</th><th>Giáo viên</th><th>Ngày</th><th>Nhập điểm</th><th>Trạng thái</th></tr></thead><tbody>
                {d.items.map((t: any) => {
                    const pct = t.students ? Math.round((t.scored * 100) / t.students) : 0;
                    return (
                        <tr key={t.id}>
                            <td><b>{t.title}</b><small>{t.subject} · {KIND[t.kind] || t.kind} · HK{t.semester}</small></td>
                            <td>{t.class_name}</td><td>{t.teacher || '—'}</td>
                            <td>{dmy(t.test_date)}<small>{hm(t.start_time)} · {t.duration_minutes} phút</small></td>
                            <td>{t.scored}/{t.students} <small>{pct}%</small></td>
                            <td><Badge tone={TEST_STATUS[t.status]?.tone || 'slate'}>{TEST_STATUS[t.status]?.label || t.status}</Badge></td>
                        </tr>
                    );
                })}
                </tbody></table></div>
            )}
            <div className="ex-note"><Icon name="info" size={17} /><span>Đây là chế độ giám sát: bài kiểm tra do giáo viên tạo và nhập điểm tại cổng giáo viên, Admin theo dõi tiến độ và lịch.</span></div>
        </div>
    );
}