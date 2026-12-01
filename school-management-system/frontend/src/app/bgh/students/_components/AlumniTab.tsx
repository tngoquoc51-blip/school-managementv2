'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate, Hub, initials, Meta, Stu } from '../_lib/api';
import StudentDrawer from './StudentDrawer';

type Toast = (m: string, k?: 'ok' | 'err', t?: string) => void;

export default function AlumniTab({ hub, reload, toast }: { hub: Hub; reload: () => void; toast: Toast }) {
    const [year, setYear] = useState<number | ''>(hub.alumni_years[0]?.year ?? '');
    const [q, setQ] = useState(''); const [page, setPage] = useState(1);
    const [rows, setRows] = useState<Stu[]>([]); const [meta, setMeta] = useState<Meta | null>(null);
    const [open, setOpen] = useState<number | null>(null);
    const [prev, setPrev] = useState<{ count: number; graduation_year: number } | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        api<Stu[]>('alumni', { q: { year, q, page, per: 15 } }).then((r) => { setRows(r.data); setMeta(r.meta ?? null); })
            .catch((e) => toast(e.message, 'err', 'Không tải được danh sách'));
    }, [year, q, page, toast]);
    useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
    useEffect(() => setPage(1), [year, q]);

    const preview = () => api('graduate', { method: 'POST', body: { apply: false } }).then((r) => setPrev(r.data)).catch((e) => toast(e.message, 'err'));
    const apply = async () => {
        setBusy(true);
        try { const r = await api('graduate', { method: 'POST', body: { apply: true } }); toast(`${r.data.count} học sinh khối 12 đã ra trường năm ${r.data.graduation_year}.`, 'ok', 'Đã xét tốt nghiệp'); setPrev(null); reload(); load(); }
        catch (e) { toast((e as Error).message, 'err'); }
        setBusy(false);
    };

    return (
        <>
            <div className="sh-years">
                <button className={`sh-yc ${year === '' ? 'on' : ''}`} onClick={() => setYear('')}><b>{hub.kpi.alumni}</b><span>Tất cả các năm</span></button>
                {hub.alumni_years.map((y) => <button key={y.year} className={`sh-yc ${year === y.year ? 'on' : ''}`} onClick={() => setYear(y.year)}><b>{y.count}</b><span>Ra trường {y.year}</span></button>)}
            </div>
            <div className="sh-bar">
                <input className="sh-in" style={{ minWidth: 240 }} placeholder="Tìm học sinh đã ra trường…" value={q} onChange={(e) => setQ(e.target.value)} />
                <span className="sh-grow" />
                <button className="sh-btn pri" onClick={preview}>🎓 Xét tốt nghiệp khối 12</button>
            </div>
            <div className="sh-tbl">
                <table>
                    <thead><tr><th>Học sinh</th><th>Mã</th><th>Lớp cuối</th><th>Năm nhập học</th><th>Ra trường</th><th>Lưu trữ</th></tr></thead>
                    <tbody>{rows.map((s) => (
                        <tr key={s.id} onClick={() => setOpen(s.id)}>
                            <td><span className="sh-av">{initials(s.full_name)}</span>{s.full_name}</td><td>{s.code}</td><td>{s.last_class ?? '—'}</td><td>{s.admission_year}</td>
                            <td><span className="sh-pill g">{s.graduation_year}</span></td><td>{s.archived ? `Quá ${hub.rules.retention_years} năm` : 'Đang lưu'}</td>
                        </tr>))}</tbody>
                </table>
                {!rows.length && <div className="sh-empty">Chưa có học sinh ra trường{year ? ` năm ${year}` : ''}. Dùng nút “Xét tốt nghiệp” vào cuối năm học.</div>}
            </div>
            {meta && meta.pages > 1 && (
                <div className="sh-pg"><button className="sh-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button><span>Trang {meta.page}/{meta.pages} · {meta.total} học sinh</span>
                    <button className="sh-btn" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Sau ›</button></div>)}
            {open && <StudentDrawer id={open} hub={hub} readOnly onClose={() => setOpen(null)} onChanged={() => {}} toast={toast} />}
            {prev && (
                <div className="sh-ov mid" onMouseDown={(e) => e.target === e.currentTarget && setPrev(null)}>
                    <div className="sh-pn"><h2>Xét tốt nghiệp năm {prev.graduation_year}</h2>
                        <p className="sh-sub">Năm học {hub.year.label}</p>
                        <div className="sh-note w">{prev.count} học sinh khối 12 sẽ chuyển sang trạng thái “đã ra trường”, không còn trong danh sách lớp. Hồ sơ vẫn được giữ để tra cứu {hub.rules.retention_years} năm.</div>
                        <div className="sh-acts"><button className="sh-btn pri" disabled={busy || !prev.count} onClick={apply}>{busy ? 'Đang xử lý…' : 'Xác nhận cho ra trường'}</button><button className="sh-btn" onClick={() => setPrev(null)}>Hủy</button></div></div>
                </div>)}
        </>
    );
}