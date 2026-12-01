'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { Filters, ListMeta, Meta, NoteRow } from '../_lib/types';
import { useFeedback } from './feedback';
import NoteCard from './NoteCard';
import { Btn, Empty, Icon, Segmented, Skeleton, useDebounced } from './ui';

const F0: Filters = { q: '', subject_id: '', grade: '', semester: '', week_no: '', status: '', starred: false, taught: '', sort: 'updated' };

export default function NoteList({ meta, refreshKey, onOpen, onNew, onChanged }: { meta: Meta; refreshKey: number; onOpen: (id: number) => void; onNew: () => void; onChanged: () => void }) {
    const { toast, confirm } = useFeedback();
    const [f, setF] = useState<Filters>(F0);
    const [trash, setTrash] = useState(false);
    const [view, setView] = useState<'grid' | 'table'>('grid');
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState<NoteRow[] | null>(null);
    const [pm, setPm] = useState<ListMeta>({ total: 0, page: 1, per_page: 12, last_page: 1 });
    const [err, setErr] = useState('');
    const q = useDebounced(f.q);

    const load = useCallback(() => {
        setErr('');
        api.list({ ...f, q, starred: f.starred ? 1 : '', trash: trash ? 1 : '', page, per_page: 12 })
            .then((r) => { setRows(r.rows); setPm(r.meta); })
            .catch((e) => { setRows([]); setErr(e instanceof ApiError ? e.message : 'Không tải được danh sách.'); });
    }, [f, q, trash, page]);

    useEffect(() => { load(); }, [load, refreshKey]);
    const upd = (p: Partial<Filters>) => { setF((x) => ({ ...x, ...p })); setPage(1); };
    const active = f.q || f.subject_id || f.grade || f.semester || f.week_no || f.status || f.starred || f.taught;

    const act = async (fn: () => Promise<{ message?: string }>, okMsg?: string) => {
        try { const r = await fn(); toast({ tone: 'success', title: okMsg ?? r.message ?? 'Đã thực hiện' }); onChanged(); load(); }
        catch (e) { toast({ tone: 'error', title: 'Chưa thực hiện được', text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' }); }
    };
    const star = (n: NoteRow) => act(() => api.star(n.id));
    const clone = (n: NoteRow) => act(() => api.clone(n.id));
    const del = async (n: NoteRow) => {
        const c = await confirm({ title: 'Chuyển giáo án vào thùng rác?', text: `“${n.title}” sẽ được giữ trong thùng rác, bạn có thể khôi phục bất cứ lúc nào.`, confirmLabel: 'Chuyển vào thùng rác', tone: 'danger' });
        if (c.ok) act(() => api.remove(n.id));
    };
    const force = async (n: NoteRow) => {
        const c = await confirm({ title: 'Xóa vĩnh viễn?', text: `“${n.title}” cùng các tệp đính kèm sẽ bị xóa hẳn và không khôi phục được.`, confirmLabel: 'Xóa vĩnh viễn', tone: 'danger' });
        if (c.ok) act(() => api.forceDelete(n.id));
    };
    const handlers = (n: NoteRow) => trash ? { onRestore: () => act(() => api.restore(n.id)), onForce: () => force(n) } : { onStar: () => star(n), onClone: () => clone(n), onDelete: () => del(n) };

    return (
        <div className="gn-list">
            <div className="gn-toolbar">
                <label className="gn-search"><Icon n="search" s={17} /><input value={f.q} onChange={(e) => upd({ q: e.target.value })} placeholder="Tìm theo tên bài, chủ đề, mã hoặc từ khóa…" aria-label="Tìm giáo án" /></label>
                <select value={f.subject_id} onChange={(e) => upd({ subject_id: e.target.value })} aria-label="Môn học"><option value="">Mọi môn</option>{meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                <select value={f.grade} onChange={(e) => upd({ grade: e.target.value })} aria-label="Khối"><option value="">Mọi khối</option>{meta.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                <select value={f.semester} onChange={(e) => upd({ semester: e.target.value })} aria-label="Học kỳ"><option value="">Cả năm</option>{meta.semesters.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
                <select value={f.status} onChange={(e) => upd({ status: e.target.value })} aria-label="Trạng thái"><option value="">Mọi trạng thái</option>{meta.statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
                <select value={f.sort} onChange={(e) => upd({ sort: e.target.value })} aria-label="Sắp xếp"><option value="updated">Mới sửa</option><option value="week">Theo tuần</option><option value="planned">Ngày dạy</option><option value="progress">Mức hoàn thiện</option><option value="title">Tên A–Z</option></select>
            </div>
            <div className="gn-toolbar sub">
                <button className={`gn-pill ${f.starred ? 'on' : ''}`} onClick={() => upd({ starred: !f.starred })}><Icon n="star" s={14} fill={f.starred} />Gắn sao</button>
                <button className={`gn-pill ${f.taught === '0' ? 'on' : ''}`} onClick={() => upd({ taught: f.taught === '0' ? '' : '0' })}>Chưa dạy</button>
                <button className={`gn-pill ${f.taught === '1' ? 'on' : ''}`} onClick={() => upd({ taught: f.taught === '1' ? '' : '1' })}>Đã dạy</button>
                <button className={`gn-pill ${trash ? 'on danger' : ''}`} onClick={() => { setTrash((t) => !t); setPage(1); }}><Icon n="trash" s={14} />Thùng rác</button>
                {active && <button className="gn-link" onClick={() => { setF(F0); setPage(1); }}>Xóa bộ lọc</button>}
                <span className="gn-grow" />
                <span className="gn-mu">{pm.total} giáo án</span>
                <Segmented value={view} onChange={setView} options={[{ v: 'grid', label: 'Thẻ', icon: 'grid' }, { v: 'table', label: 'Bảng', icon: 'list' }]} />
            </div>

            {rows === null ? <Skeleton rows={4} h={150} /> : err ? <Empty icon="alert" title="Không tải được danh sách" text={err} action={<Btn icon="refresh" onClick={load}>Thử lại</Btn>} />
                : rows.length === 0 ? (
                    <Empty icon={trash ? 'trash' : 'book'} title={trash ? 'Thùng rác trống' : active ? 'Không có giáo án phù hợp' : 'Bạn chưa có giáo án nào'}
                           text={trash ? 'Giáo án bị xóa sẽ nằm ở đây cho tới khi bạn xóa vĩnh viễn.' : active ? 'Thử bỏ bớt bộ lọc hoặc đổi từ khóa tìm kiếm.' : 'Tạo giáo án đầu tiên từ khung chuẩn có sẵn, bạn chỉ cần điền nội dung.'}
                           action={!trash && !active ? <Btn kind="primary" icon="plus" onClick={onNew}>Soạn giáo án mới</Btn> : undefined} />
                ) : view === 'grid' ? (
                    <div className="gn-cards">{rows.map((n) => <NoteCard key={n.id} n={n} onOpen={() => (trash ? toast({ tone: 'info', title: 'Giáo án đang ở thùng rác', text: 'Hãy khôi phục giáo án trước khi mở.' }) : onOpen(n.id))} {...handlers(n)} />)}</div>
                ) : (
                    <div className="gn-tablewrap"><table className="gn-table"><thead><tr><th>Môn</th><th>Bài dạy</th><th>Khối</th><th>Tuần</th><th>Trạng thái</th><th>Hoàn thiện</th><th>Cập nhật</th><th /></tr></thead>
                        <tbody>{rows.map((n) => <NoteCard key={n.id} n={n} view="table" onOpen={() => (trash ? undefined : onOpen(n.id))} {...handlers(n)} />)}</tbody></table></div>
                )}

            {pm.last_page > 1 && (
                <div className="gn-pager">
                    <Btn size="sm" icon="chevL" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Trước</Btn>
                    <span>Trang {pm.page}/{pm.last_page}</span>
                    <Btn size="sm" disabled={page >= pm.last_page} onClick={() => setPage((p) => p + 1)}>Sau<Icon n="chevR" s={15} /></Btn>
                </div>
            )}
        </div>
    );
}