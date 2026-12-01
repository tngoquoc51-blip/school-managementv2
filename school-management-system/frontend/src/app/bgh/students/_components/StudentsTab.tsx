'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate, Hub, initials, Meta, Stu } from '../_lib/api';
import StudentDrawer from './StudentDrawer';
import StudentModal from './StudentModal';

type Toast = (m: string, k?: 'ok' | 'err', t?: string) => void;

export default function StudentsTab({ hub, classId, onClearClass, reload, toast }: { hub: Hub; classId: number | null; onClearClass: () => void; reload: () => void; toast: Toast }) {
    const [rows, setRows] = useState<Stu[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [q, setQ] = useState(''); const [grade, setGrade] = useState(''); const [gender, setGender] = useState('');
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState<number | null>(null);
    const [adding, setAdding] = useState(false);
    const cls = classId ? hub.classes.find((c) => c.id === classId) : null;

    const load = useCallback(() => {
        setLoading(true);
        api<Stu[]>('', { q: { q, grade, gender, class_id: classId, page, per: 15 } })
            .then((r) => { setRows(r.data); setMeta(r.meta ?? null); })
            .catch((e) => toast(e.message, 'err', 'Không tải được danh sách'))
            .finally(() => setLoading(false));
    }, [q, grade, gender, classId, page, toast]);

    useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
    useEffect(() => setPage(1), [q, grade, gender, classId]);
    const changed = () => { load(); reload(); };

    return (
        <>
            <div className="sh-bar">
                <input className="sh-in" style={{ minWidth: 240 }} placeholder="Tìm theo tên hoặc mã học sinh…" value={q} onChange={(e) => setQ(e.target.value)} />
                <select className="sh-sel" value={grade} onChange={(e) => setGrade(e.target.value)}><option value="">Mọi khối</option><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select>
                <select className="sh-sel" value={gender} onChange={(e) => setGender(e.target.value)}><option value="">Mọi giới tính</option><option>Nam</option><option>Nữ</option></select>
                {cls && <button className="sh-btn" onClick={onClearClass}>Lớp {cls.name} ✕</button>}
                <span className="sh-grow" />
                <button className="sh-btn pri" onClick={() => setAdding(true)}>＋ Thêm học sinh</button>
            </div>
            <div className="sh-tbl">
                <table>
                    <thead><tr><th>Học sinh</th><th>Mã</th><th>Lớp</th><th>Giới tính</th><th>Ngày sinh</th><th>Năm nhập học</th></tr></thead>
                    <tbody>
                    {rows.map((s) => (
                        <tr key={s.id} onClick={() => setOpen(s.id)}>
                            <td><span className="sh-av">{initials(s.full_name)}</span>{s.full_name}</td><td>{s.code}</td>
                            <td><span className={`sh-pill ${s.reserve ? 'res' : ''}`}>{s.class_name}{s.reserve ? ' · dự phòng' : ''}</span></td>
                            <td>{s.gender}</td><td>{fmtDate(s.birth_date)}</td><td>{s.admission_year}</td>
                        </tr>
                    ))}
                    </tbody>
                </table>
                {!loading && !rows.length && <div className="sh-empty">Không có học sinh phù hợp.</div>}
                {loading && <div className="sh-empty">Đang tải…</div>}
            </div>
            {meta && meta.pages > 1 && (
                <div className="sh-pg"><button className="sh-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button>
                    <span>Trang {meta.page}/{meta.pages} · {meta.total} học sinh</span>
                    <button className="sh-btn" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Sau ›</button></div>
            )}
            {open && <StudentDrawer id={open} hub={hub} onClose={() => setOpen(null)} onChanged={changed} toast={toast} />}
            {adding && <StudentModal hub={hub} onClose={() => setAdding(false)} onDone={changed} toast={toast} />}
        </>
    );
}