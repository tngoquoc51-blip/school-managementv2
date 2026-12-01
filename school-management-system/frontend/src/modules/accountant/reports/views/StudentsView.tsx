// Đặt tại: frontend/src/modules/accountant/reports/views/StudentsView.tsx
'use client';
import { useEffect, useState } from 'react';
import { rp, errMsg } from '../api';
import { STU_STATUS, dmy, num, vnd } from '../format';
import { Badge, Card, Pager, Skeleton } from '../ui';
import StudentDrawer from './StudentDrawer';
import type { ViewProps } from './shared';

export default function StudentsView({ f, notify, nav }: ViewProps) {
    const [q, setQ] = useState('');
    const [status, setStatus] = useState<string>(nav?.status ?? '');
    const [sort, setSort] = useState('');
    const [page, setPage] = useState(1);
    const [d, setD] = useState<any>(null);
    const [open, setOpen] = useState<number | null>(null);
    const PER = 50;

    useEffect(() => { setPage(1); }, [f.year, f.term, f.grade, f.class_id, status, sort, q]);
    useEffect(() => {
        const h = setTimeout(() => {
            setD(null);
            rp.students({ ...f, q, status, sort, page, per_page: PER }).then(setD).catch((e) => notify('err', errMsg(e)));
        }, q ? 300 : 0);
        return () => clearTimeout(h);
    }, [f.year, f.term, f.grade, f.class_id, q, status, sort, page]); // eslint-disable-line

    return (
        <Card title="Học sinh – mỗi em một hồ sơ thu chi riêng" right={<span className="rp-sub">{f.class_id ? 'Đang lọc theo lớp' : 'Toàn trường'}</span>}>
            <div className="rp-toolbar">
                <input type="search" placeholder="Tìm tên hoặc mã học sinh…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
                <div className="rp-seg">
                    {[['', 'Tất cả'], ['paid', 'Đã đủ'], ['partial', 'Một phần'], ['unpaid', 'Chưa nộp']].map(([v, l]) => (
                        <button key={v} className={status === v ? 'on' : ''} onClick={() => setStatus(v)}>{l}</button>))}
                </div>
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="">Sắp xếp: theo lớp</option><option value="outstanding">Nợ nhiều nhất</option><option value="paid">Đã nộp nhiều nhất</option><option value="name">Tên A–Z</option><option value="code">Mã học sinh</option>
                </select>
            </div>
            {!d ? <Skeleton rows={6} /> : (
                <>
                    <div className="rp-table-wrap">
                        <table className="rp-table">
                            <thead><tr><th>Mã HS</th><th>Họ tên</th><th>Lớp</th><th className="r">Phải thu</th><th className="r">Đã nộp</th><th className="r">Còn nợ</th><th>Trạng thái</th><th>Nộp gần nhất</th></tr></thead>
                            <tbody>
                            {d.rows.length === 0 && <tr><td colSpan={8} className="rp-empty">Không có học sinh phù hợp</td></tr>}
                            {d.rows.map((s: any) => (
                                <tr key={s.id} className="click" onClick={() => setOpen(s.id)}>
                                    <td>{s.code}</td><td><b>{s.full_name}</b><div className="rp-sub">{s.gender}</div></td><td>{s.class_name}</td>
                                    <td className="r">{vnd(s.billed)}</td><td className="r rp-money g">{vnd(s.paid)}</td><td className="r rp-money r">{vnd(s.outstanding)}</td>
                                    <td><Badge c={STU_STATUS[s.status].c}>{STU_STATUS[s.status].l}</Badge></td><td>{dmy(s.last_paid)}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                    <Pager page={page} total={d.total} per={PER} onPage={setPage} />
                </>
            )}
            {open && <StudentDrawer id={open} f={f} onClose={() => setOpen(null)} notify={notify} />}
        </Card>
    );
}