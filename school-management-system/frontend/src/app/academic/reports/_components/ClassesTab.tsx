'use client';
import { useMemo, useState } from 'react';
import { ClassRow, downloadCsv, fmt, SEM, scoreTone, Toast, useGet } from '../_lib/rp';
import ClassDrawer from './ClassDrawer';

type Key = 'name' | 'avg' | 'pct_good' | 'pct_weak' | 'pct_conduct_good' | 'att_rate' | 'abs_unexcused';
export default function ClassesTab({ semester, grade, toast }: { semester: string; grade: string; toast: Toast }) {
    const { data, err, loading } = useGet<{ items: ClassRow[] }>('classes', { semester, grade });
    const [sort, setSort] = useState<{ k: Key; dir: 1 | -1 }>({ k: 'name', dir: 1 });
    const [open, setOpen] = useState<number | null>(null);
    const rows = useMemo(() => {
        const r = [...(data?.items ?? [])];
        r.sort((a, b) => sort.k === 'name' ? sort.dir * ((a.grade - b.grade) || a.name.localeCompare(b.name)) : sort.dir * (((a as any)[sort.k] ?? -1) - ((b as any)[sort.k] ?? -1)));
        return r;
    }, [data, sort]);
    const th = (k: Key, l: string, n = true) => <th className={`s ${n ? 'n' : ''}`} onClick={() => setSort({ k, dir: sort.k === k ? (sort.dir === 1 ? -1 : 1) : (k === 'pct_weak' || k === 'abs_unexcused' || k === 'name' ? 1 : -1) })}>{l}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</th>;
    if (loading && !data) return <div className="rp-empty">Đang tải số liệu các lớp…</div>;
    if (err) return <div className="rp-note b">{err}</div>;
    return (
        <>
            <div className="rp-bar-h"><span style={{ color: '#5b6f85' }}>{rows.length} lớp · {SEM[semester] ?? 'Cả năm'} · bấm vào lớp để xem chi tiết từng học sinh</span><span className="rp-grow" />
                <button className="rp-btn" onClick={() => downloadCsv('bao-cao-theo-lop.csv', ['Lớp', 'GVCN', 'Sĩ số', 'Điểm TB', '% Giỏi+Khá', '% Yếu+Kém', '% Hạnh kiểm Tốt', '% Chuyên cần', 'Vắng không phép'], rows.map((r) => [r.name, r.teacher, r.students, r.avg, r.pct_good, r.pct_weak, r.pct_conduct_good, r.att_rate, r.abs_unexcused]))}>Xuất CSV</button></div>
            <div className="rp-tbl"><table>
                <thead><tr>{th('name', 'Lớp', false)}<th>GVCN</th><th className="n">Sĩ số</th>{th('avg', 'Điểm TB')}{th('pct_good', 'Khá–Giỏi')}{th('pct_weak', 'Yếu–Kém')}{th('pct_conduct_good', 'HK Tốt')}{th('att_rate', 'Chuyên cần')}{th('abs_unexcused', 'Vắng KP')}</tr></thead>
                <tbody>{rows.map((r) => (
                    <tr key={r.id} className="k" onClick={() => setOpen(r.id)}>
                        <td><b>{r.name}</b></td><td>{r.teacher ?? '—'}</td><td className="n">{r.students}</td>
                        <td className="n"><span className={`rp-pill ${scoreTone(r.avg)}`}>{fmt(r.avg)}</span></td><td className="n">{r.pct_good}%</td><td className="n" style={{ color: r.pct_weak > 5 ? '#dc2626' : undefined }}>{r.pct_weak}%</td>
                        <td className="n">{r.pct_conduct_good}%</td><td className="n">{r.att_rate === null ? '—' : `${r.att_rate}%`}</td><td className="n">{r.abs_unexcused}</td></tr>))}</tbody></table></div>
            {open && <ClassDrawer id={open} semester={semester} onClose={() => setOpen(null)} toast={toast} />}
        </>
    );
}