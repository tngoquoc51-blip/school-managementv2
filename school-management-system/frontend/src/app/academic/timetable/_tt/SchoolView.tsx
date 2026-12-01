'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, cx, Empty, Icon, Segmented, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import { exportCsv } from './exportTt';
import { cellStyle, Meta, SchoolData, T } from './lib';

/** Toàn trường theo từng ngày: mỗi lớp một hàng, mỗi tiết một cột. Bấm một ô để mở đúng lớp đó và chỉnh sửa. */
export default function SchoolView({ meta, rk, onGo }: { meta: Meta; rk: number; onGo: (mode: 'class' | 'teacher', id: number, weekday?: number, period?: number) => void }) {
    const { toast } = useFeedback();
    const [wd, setWd] = useState('2');
    const [grade, setGrade] = useState('');
    const [data, setData] = useState<SchoolData | null>(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { setData(null); setErr(''); T.school(Number(wd)).then(setData).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không tải được.')); }, [wd, rk]);

    const exportAll = async () => {
        setBusy(true);
        try { const a = await T.all(); exportCsv(a.year, a.cells, a.periods); toast({ tone: 'success', title: 'Đã xuất CSV', text: `${a.cells.length} tiết của toàn trường, mở bằng Excel.` }); }
        catch (e) { toast({ tone: 'error', title: 'Chưa xuất được', text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' }); } finally { setBusy(false); }
    };
    const rows = (data?.rows ?? []).filter((r) => !grade || String(r.grade) === grade);

    return (
        <div className="tt-school">
            <div className="gn-toolbar">
                <Segmented value={wd} onChange={setWd} options={meta.weekdays.map((d) => ({ v: String(d.weekday), label: d.label }))} />
                <select value={grade} onChange={(e) => setGrade(e.target.value)} aria-label="Khối"><option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                <span className="gn-grow" />
                <Btn icon="download" busy={busy} onClick={exportAll}>Xuất CSV toàn trường</Btn>
            </div>
            {err ? <Empty icon="alert" title="Không tải được" text={err} /> : !data ? <Skeleton rows={5} h={56} /> : (
                <div className="tt-gridwrap">
                    <table className="tt-grid tt-sch">
                        <thead><tr><th className="tt-corner">Lớp</th>{data.periods.map((p) => <th key={p.period}>Tiết {p.period}<small>{p.start}</small></th>)}</tr></thead>
                        <tbody>{rows.map((r) => (
                            <tr key={r.class_id}>
                                <th className="tt-per"><button className="gn-link" onClick={() => onGo('class', r.class_id)}>{r.class}</button></th>
                                {data.periods.map((p) => {
                                    const c = r.cells.find((x) => x.period === p.period);
                                    return (
                                        <td key={p.period} className={cx(c ? 'has' : 'empty', c?.conflict && 'clash')} style={c ? cellStyle(c.color, c.subject) : undefined}>
                                            <button className="tt-cell" onClick={() => onGo('class', r.class_id, Number(wd), p.period)}>
                                                {c ? <><b>{c.subject}</b><small>{c.teacher}</small>{c.conflict && <span className="tt-warn"><Icon n="alert" s={12} />Trùng</span>}</> : <span className="tt-plus">—</span>}
                                            </button>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            )}
        </div>
    );
}