'use client';

import { useEffect, useMemo, useState } from 'react';
import { errMsg, gradeApi } from '../gradesService';
import type { HistoryRow, Meta } from '../types';
import { Empty, Ic, Skeleton, cx, dt, downloadCsv } from '../ui';
import type { Sel } from './EntryView';

export default function HistoryView({ meta, sel, onSel }: { meta: Meta; sel: Sel | null; onSel: (s: Sel) => void }) {
    const [rows, setRows] = useState<HistoryRow[] | null>(null);
    const [err, setErr] = useState('');
    const [q, setQ] = useState('');
    useEffect(() => {
        if (!sel) return; let live = true; setRows(null); setErr('');
        gradeApi.history(sel.class_id, sel.subject_id, sel.semester).then((x) => live && setRows(x)).catch((e) => live && setErr(errMsg(e)));
        return () => { live = false; };
    }, [sel?.class_id, sel?.subject_id, sel?.semester]); // eslint-disable-line

    const shown = useMemo(() => (rows ?? []).filter((r) => !q || r.full_name.toLowerCase().includes(q.toLowerCase()) || r.code.toLowerCase().includes(q.toLowerCase())), [rows, q]);
    const key = sel ? `${sel.class_id}:${sel.subject_id}` : '';
    return (
        <div className="gr" style={{ gap: 14 }}>
            <div className="gr-card gr-pad gr-bar">
                <select className="gr-select" value={key} onChange={(e) => { const [c, s] = e.target.value.split(':').map(Number); onSel({ class_id: c, subject_id: s, semester: sel?.semester ?? meta.current_semester }); }}>
                    {!sel && <option value="">— Chọn lớp / môn —</option>}
                    {meta.assignments.map((a) => <option key={a.cs_id} value={`${a.class_id}:${a.subject_id}`}>{a.class_name} — {a.subject_name}</option>)}
                </select>
                <div className="gr-seg">{[1, 2].map((s) => <button key={s} className={cx(sel?.semester === s && 'on')} disabled={!sel} onClick={() => sel && onSel({ ...sel, semester: s })}>HK{s}</button>)}</div>
                <div className="gr-grow" />
                <div className="gr-search"><Ic n="search" s={16} /><input className="gr-input" placeholder="Tìm học sinh…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <button className="gr-btn" disabled={!shown.length} onClick={() => downloadCsv('lich_su_sua_diem.csv', [['Thời gian', 'Học sinh', 'Cột điểm', 'Cũ', 'Mới', 'Lý do', 'Người sửa'], ...shown.map((r) => [dt(r.created_at), r.full_name, r.column_label, r.old_value, r.new_value, r.reason, r.account_name])])}><Ic n="download" s={16} />Xuất CSV</button>
            </div>
            {!sel && <div className="gr-card"><Empty icon="history" title="Chọn lớp và môn để xem lịch sử" /></div>}
            {err && <div className="gr-card"><Empty icon="alert" title="Không tải được lịch sử" text={err} /></div>}
            {sel && !rows && !err && <Skeleton h={60} n={5} />}
            {rows && <div className="gr-card gr-sheet" style={{ maxHeight: 'none' }}>
                <table className="gr-table">
                    <thead><tr><th className="l">Thời gian</th><th className="l">Học sinh</th><th>Cột điểm</th><th>Thay đổi</th><th className="l">Lý do</th><th className="l">Người sửa</th></tr></thead>
                    <tbody>{shown.map((r) => (
                        <tr key={r.id}><td className="l gr-sm">{dt(r.created_at)}</td><td className="l"><b>{r.full_name}</b><div className="gr-sm gr-muted">{r.code}</div></td>
                            <td><span className="gr-chip vio">{r.column_label}</span></td>
                            <td><span className="gr-chip mute">{r.old_value ?? '–'}</span> → <span className={cx('gr-chip', r.column_name === 'tbm' ? 'vio' : 'info')}>{r.new_value ?? '–'}</span></td>
                            <td className="l gr-sm">{r.reason ?? <span className="gr-muted">{r.old_value === null ? 'Nhập lần đầu' : '—'}</span>}</td><td className="l gr-sm">{r.account_name}</td></tr>))}
                    {!shown.length && <tr><td colSpan={6}><Empty icon="history" title="Chưa có lịch sử" text="Mọi lần lưu điểm từ trang này sẽ được ghi lại tại đây." /></td></tr>}</tbody>
                </table>
            </div>}
        </div>
    );
}