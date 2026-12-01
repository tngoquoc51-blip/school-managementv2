'use client';

import { useEffect, useMemo, useState } from 'react';
import { homeroomExams } from '@/services/homeroomExams';
import { Badge, Empty, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { KIND, STATUS, TEST_STATUS, dm, dmy, hm, weekday } from '@/modules/admin/exams/lib';
import '../../admin/exams/exams.css';

/** GVCN (cn0001–cn0018): lịch thi, phòng thi, giám thị, bài kiểm tra của lớp chủ nhiệm — do Admin/BGH thiết lập. */
export default function HomeroomExamsPage() {
    const [d, setD] = useState<any>(null);
    const [err, setErr] = useState('');
    const [tab, setTab] = useState<'exams' | 'tests' | 'duties'>('exams');

    useEffect(() => {
        homeroomExams.get().then(setD).catch((e: any) => setErr(e?.response?.data?.message || e?.message || 'Không tải được dữ liệu.'));
    }, []);

    const next = useMemo(() => (d?.exams || []).filter((e: any) => e.exam_date >= d.today), [d]);
    if (err) return <div className="ex"><div className="ex-card"><Empty icon="alert" title="Chưa xem được lịch thi" text={err} /></div></div>;
    if (!d) return <div className="ex"><Spinner /></div>;

    return (
        <div className="ex">
            <header className="ex-hero">
                <div><h1>Lịch thi & Kiểm tra – Lớp {d.class.name}</h1><p>Sĩ số {d.class.students} học sinh · Khối {d.class.grade}. Chỉ hiển thị các kỳ thi đã được nhà trường công bố.</p></div>
            </header>
            <div className="ex-kpis">
                <Kpi tone="indigo" icon="calendar" label="Môn thi sắp tới" value={next.length} hint={next[0] ? `Gần nhất: ${next[0].subject} (${dm(next[0].exam_date)})` : 'Chưa có lịch'} />
                <Kpi tone="green" icon="book" label="Bài kiểm tra của lớp" value={d.tests.length} />
                <Kpi tone="amber" icon="door" label="Ca coi thi của tôi" value={d.duties.length} />
            </div>
            <nav className="ex-tabs">
                {([['exams', 'Lịch thi của lớp'], ['tests', 'Bài kiểm tra'], ['duties', 'Lịch coi thi của tôi']] as const).map(([k, l]) => <button key={k} className={`ex-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
            </nav>

            {tab === 'exams' && (d.exams.length === 0 ? <div className="ex-card"><Empty title="Chưa có lịch thi được công bố" text="Khi nhà trường công bố kỳ thi, lịch thi và phòng thi của lớp sẽ hiện ở đây." /></div> : (
                <div className="ex-tw"><table className="ex-t"><thead><tr><th>Ngày</th><th>Giờ</th><th>Môn</th><th>Phòng</th><th>Giám thị</th><th>Kỳ thi</th></tr></thead><tbody>
                {d.exams.map((e: any) => (
                    <tr key={e.schedule_id}>
                        <td><b>{dmy(e.exam_date)}</b><small>{weekday(e.exam_date)}</small></td>
                        <td>{hm(e.start_time)} – {e.end_time}<small>{e.duration_minutes} phút</small></td>
                        <td><b>{e.subject}</b><small>{e.exam_format}</small></td>
                        <td>{e.room ? <Badge tone="indigo">{e.room}</Badge> : '—'}</td>
                        <td>{e.proctor1 || e.proctor2 ? <>{e.proctor1}{e.proctor2 ? <small>{e.proctor2}</small> : null}</> : '—'}</td>
                        <td>{e.period_name}<small><Badge tone={STATUS[e.status]?.tone || 'slate'}>{STATUS[e.status]?.label}</Badge></small></td>
                    </tr>
                ))}
                </tbody></table></div>
            ))}

            {tab === 'tests' && (d.tests.length === 0 ? <div className="ex-card"><Empty icon="book" title="Lớp chưa có bài kiểm tra" /></div> : (
                <div className="ex-tw"><table className="ex-t"><thead><tr><th>Bài kiểm tra</th><th>Giáo viên</th><th>Ngày</th><th>Trạng thái</th></tr></thead><tbody>
                {d.tests.map((t: any) => <tr key={t.id}><td><b>{t.title}</b><small>{t.subject} · {KIND[t.kind] || t.kind}</small></td><td>{t.teacher || '—'}</td><td>{dmy(t.test_date)}<small>{hm(t.start_time)}</small></td><td><Badge tone={TEST_STATUS[t.status]?.tone || 'slate'}>{TEST_STATUS[t.status]?.label || t.status}</Badge></td></tr>)}
                </tbody></table></div>
            ))}

            {tab === 'duties' && (d.duties.length === 0 ? <div className="ex-card"><Empty icon="door" title="Bạn chưa được phân công coi thi" text="Lịch coi thi xuất hiện sau khi nhà trường công bố kỳ thi." /></div> : (
                <div className="ex-tw"><table className="ex-t"><thead><tr><th>Ngày</th><th>Giờ</th><th>Môn</th><th>Lớp / Phòng</th><th>Vai trò</th></tr></thead><tbody>
                {d.duties.map((x: any) => <tr key={x.id}><td><b>{dmy(x.exam_date)}</b><small>{weekday(x.exam_date)}</small></td><td>{hm(x.start_time)} – {x.end_time}</td><td><b>{x.subject}</b><small>{x.period_name}</small></td><td>{x.class_name}<small>{x.room || '—'}</small></td><td><Badge tone="amber">{x.role}</Badge></td></tr>)}
                </tbody></table></div>
            ))}
        </div>
    );
}