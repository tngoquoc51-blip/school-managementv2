'use client';

import { useEffect, useMemo, useState } from 'react';
import { errMsg, gradeApi } from '../gradesService';
import type { Homeroom, Meta } from '../types';
import { Empty, Ic, Skeleton, bandOf, cx, downloadCsv, fmt1, fmt2 } from '../ui';

const RANK_CLS: Record<string, string> = { 'Tốt': 't', 'Khá': 'k', 'Đạt': 'd', 'Chưa đạt': 'c' };

export default function HomeroomView({ meta, classId, onClass, onStudent, onSheet }: {
    meta: Meta; classId: number | null; onClass: (id: number) => void; onStudent: (id: number) => void; onSheet: (classId: number, subjectId: number, sem: number) => void;
}) {
    const [sem, setSem] = useState(meta.current_semester);
    const [d, setD] = useState<Homeroom | null>(null);
    const [err, setErr] = useState('');
    const [q, setQ] = useState('');
    const [only, setOnly] = useState<'all' | 'risk' | 'missing'>('all');

    useEffect(() => {
        if (!classId) return; let live = true; setD(null); setErr('');
        gradeApi.homeroom(classId, sem).then((x) => live && setD(x)).catch((e) => live && setErr(errMsg(e)));
        return () => { live = false; };
    }, [classId, sem]);

    const rows = useMemo(() => (d?.rows ?? []).filter((r) => {
        if (q && !r.full_name.toLowerCase().includes(q.toLowerCase()) && !r.code.toLowerCase().includes(q.toLowerCase())) return false;
        if (only === 'risk') return r.rank === 'Chưa đạt' || (r.avg !== null && r.avg < 5);
        if (only === 'missing') return !r.complete;
        return true;
    }), [d, q, only]);

    if (!meta.homeroom.length && !meta.is_admin) return <div className="gr-card"><Empty icon="home" title="Bạn không chủ nhiệm lớp nào" text="Mục này dành cho giáo viên chủ nhiệm để xem điểm tất cả các môn của lớp mình." /></div>;

    const exportCsv = () => {
        if (!d) return;
        downloadCsv(`bangdiem_lop_${d.class.name}_${sem ? 'HK' + sem : 'canam'}.csv`, [
            ['STT', 'Mã HS', 'Họ tên', ...d.subjects.map((s) => s.name), 'ĐTB', 'Xếp loại', 'Thứ hạng'],
            ...d.rows.map((r, i) => [i + 1, r.code, r.full_name, ...d.subjects.map((s) => r.cells[s.id]?.a ?? r.cells[s.id]?.tbm ?? ''), r.avg ?? '', r.rank ?? '', r.position ?? '']),
        ]);
    };

    return (
        <div className="gr" style={{ gap: 14 }}>
            <div className="gr-card gr-pad gr-bar gr-noprint">
                <select className="gr-select" value={classId ?? ''} onChange={(e) => onClass(Number(e.target.value))} aria-label="Lớp chủ nhiệm">
                    {!classId && <option value="">— Chọn lớp —</option>}
                    {meta.homeroom.map((h) => <option key={h.class_id} value={h.class_id}>Lớp {h.class_name}</option>)}
                </select>
                <div className="gr-seg">{[{ v: 1, l: 'Học kỳ 1' }, { v: 2, l: 'Học kỳ 2' }, { v: 0, l: 'Cả năm' }].map((o) => <button key={o.v} className={cx(sem === o.v && 'on')} onClick={() => setSem(o.v)}>{o.l}</button>)}</div>
                <div className="gr-grow" />
                <div className="gr-search"><Ic n="search" s={16} /><input className="gr-input" placeholder="Tìm học sinh…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <select className="gr-select" value={only} onChange={(e) => setOnly(e.target.value as typeof only)}>
                    <option value="all">Tất cả</option><option value="risk">Cần quan tâm (ĐTB &lt; 5 / Chưa đạt)</option><option value="missing">Chưa đủ điểm</option>
                </select>
                <button className="gr-btn" disabled={!d} onClick={exportCsv}><Ic n="download" s={16} />Xuất CSV</button>
                <button className="gr-btn" disabled={!d} onClick={() => window.print()}><Ic n="print" s={16} />In</button>
            </div>

            {!classId && <div className="gr-card"><Empty icon="home" title="Chọn lớp chủ nhiệm" /></div>}
            {err && <div className="gr-card"><Empty icon="alert" title="Không tải được bảng điểm lớp" text={err} /></div>}
            {classId && !d && !err && <Skeleton h={100} n={3} />}

            {d && <div className="gr-print">
                <div className="gr-stats gr-noprint">
                    <div className="gr-card gr-stat" style={{ ['--c' as string]: '#1769e0' }}><small>Sĩ số</small><strong>{d.summary.students}</strong><em>{d.summary.complete} em đã đủ điểm</em></div>
                    <div className="gr-card gr-stat" style={{ ['--c' as string]: '#0fb5d6' }}><small>ĐTB cả lớp</small><strong>{fmt2(d.summary.avg)}</strong><em>trung bình các môn tính điểm</em></div>
                    {(['Tốt', 'Khá', 'Đạt', 'Chưa đạt'] as const).map((k, i) => (
                        <div key={k} className="gr-card gr-stat" style={{ ['--c' as string]: ['#0e9f6e', '#1769e0', '#e59a0b', '#e0394a'][i] }}><small>Học lực {k}</small><strong>{d.summary.ranks[k] ?? 0}</strong><em>{d.summary.students ? Math.round(((d.summary.ranks[k] ?? 0) * 100) / d.summary.students) : 0}% lớp</em></div>))}
                </div>
                <h2 style={{ display: 'none' }} className="gr-print-title">Bảng điểm lớp {d.class.name} — {sem ? `Học kỳ ${sem}` : 'Cả năm'}</h2>
                <div className="gr-card gr-sheet" style={{ marginTop: 14 }}>
                    <table className="gr-table">
                        <thead><tr>
                            <th className="stick" style={{ width: 46 }}>STT</th><th className="stick2 l" style={{ minWidth: 190 }}>Họ và tên</th>
                            {d.subjects.map((s) => <th key={s.id}><button className="gr-name" style={{ font: 'inherit', textTransform: 'inherit', letterSpacing: 'inherit', color: 'inherit', textAlign: 'center' }} title={`Xem bảng điểm ${s.name}${s.teacher ? ' — GV ' + s.teacher : ''}`} onClick={() => sem && onSheet(d.class.id, s.id, sem)}>{s.name}</button></th>)}
                            <th>ĐTB</th><th>Học lực</th><th>Hạng</th>
                        </tr></thead>
                        <tbody>
                        {rows.map((r, i) => (
                            <tr key={r.student_id} className={cx(!r.complete && 'gr-miss')}>
                                <td className="stick gr-muted">{i + 1}</td>
                                <td className="stick2 l"><button className="gr-name" onClick={() => onStudent(r.student_id)}>{r.full_name}</button><div className="gr-sm gr-muted">{r.code}</div></td>
                                {d.subjects.map((s) => {
                                    const c = r.cells[s.id];
                                    return <td key={s.id}>{s.kind === 'pass'
                                        ? <span className={cx('gr-chip', c?.a === 'Đạt' ? 'ok' : c?.a ? 'bad' : 'mute')}>{c?.a === 'Chưa đạt' ? 'CĐ' : c?.a === 'Đạt' ? 'Đ' : '–'}</span>
                                        : <span className={cx('gr-cell', `gr-b-${bandOf(c?.tbm)}`)}>{fmt1(c?.tbm)}</span>}</td>;
                                })}
                                <td><b>{fmt2(r.avg)}</b></td>
                                <td><span className={cx('gr-rank', r.rank ? RANK_CLS[r.rank] : 'n')}>{r.rank ?? 'Chưa đủ'}</span></td>
                                <td className="gr-b">{r.position ?? '–'}</td>
                            </tr>))}
                        {rows.length === 0 && <tr><td colSpan={d.subjects.length + 5}><Empty icon="search" title="Không có học sinh phù hợp" /></td></tr>}
                        </tbody>
                        <tfoot><tr>
                            <td className="stick" /><td className="stick2 l gr-sm gr-muted" style={{ background: 'var(--panel2)' }}>Còn thiếu điểm / GV phụ trách</td>
                            {d.subjects.map((s) => <td key={s.id} style={{ background: 'var(--panel2)' }}><span className={cx('gr-chip', d.missing[s.id] ? 'warn' : 'ok')}>{d.missing[s.id] ? `thiếu ${d.missing[s.id]}` : 'đủ'}</span><div className="gr-sm gr-muted" style={{ marginTop: 3 }}>{s.teacher?.split(' ').slice(-2).join(' ')}</div></td>)}
                            <td colSpan={3} style={{ background: 'var(--panel2)' }} />
                        </tr></tfoot>
                    </table>
                </div>
                <p className="gr-sm gr-muted gr-noprint" style={{ margin: '10px 2px' }}>Học lực theo Thông tư 22/2021 (Tốt/Khá/Đạt/Chưa đạt), tính khi đã đủ điểm mọi môn. “Cả năm” = (HK1 + 2×HK2) ÷ 3. Hãy bấm tên môn để xem bảng điểm (chỉ xem nếu không phải môn bạn dạy).</p>
            </div>}
        </div>
    );
}