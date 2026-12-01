'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { ListMeta, Meta, NoteRow } from '../_lib/types';
import NoteCard from './NoteCard';
import { Btn, Empty, Icon, Skeleton, useDebounced } from './ui';

export default function Library({ meta, refreshKey, onView }: { meta: Meta; refreshKey: number; onView: (id: number) => void }) {
    const [q, setQ] = useState(''); const [subject, setSubject] = useState(''); const [grade, setGrade] = useState(''); const [page, setPage] = useState(1);
    const [rows, setRows] = useState<NoteRow[] | null>(null);
    const [pm, setPm] = useState<ListMeta>({ total: 0, page: 1, per_page: 12, last_page: 1 });
    const [err, setErr] = useState('');
    const dq = useDebounced(q);
    const load = useCallback(() => {
        setErr('');
        api.library({ q: dq, subject_id: subject, grade, page, per_page: 12 }).then((r) => { setRows(r.rows); setPm(r.meta); }).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e.message : 'Không tải được thư viện.'); });
    }, [dq, subject, grade, page]);
    useEffect(() => { load(); }, [load, refreshKey]);

    return (
        <div className="gn-list">
            <div className="gn-lib-intro"><Icon n="globe" s={20} /><p>Giáo án đã được tổ trưởng duyệt và được đồng nghiệp chia sẻ cho tổ hoặc toàn trường. Bạn có thể xem và nhân bản về kho của mình để chỉnh theo lớp.</p></div>
            <div className="gn-toolbar">
                <label className="gn-search"><Icon n="search" s={17} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Tìm theo tên bài, chủ đề, tên giáo viên…" aria-label="Tìm trong thư viện" /></label>
                <select value={subject} onChange={(e) => { setSubject(e.target.value); setPage(1); }} aria-label="Môn học"><option value="">Mọi môn</option>{meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                <select value={grade} onChange={(e) => { setGrade(e.target.value); setPage(1); }} aria-label="Khối"><option value="">Mọi khối</option>{meta.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
            </div>
            {rows === null ? <Skeleton rows={3} h={150} /> : err ? <Empty icon="alert" title="Không tải được thư viện" text={err} action={<Btn icon="refresh" onClick={load}>Thử lại</Btn>} />
                : rows.length === 0 ? <Empty icon="globe" title="Chưa có giáo án chia sẻ" text="Khi đồng nghiệp chia sẻ giáo án đã duyệt cho tổ hoặc toàn trường, chúng sẽ xuất hiện tại đây." />
                    : <div className="gn-cards">{rows.map((n) => <NoteCard key={n.id} n={n} showOwner onOpen={() => onView(n.id)} />)}</div>}
            {pm.last_page > 1 && <div className="gn-pager"><Btn size="sm" icon="chevL" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Trước</Btn><span>Trang {pm.page}/{pm.last_page}</span><Btn size="sm" disabled={page >= pm.last_page} onClick={() => setPage((p) => p + 1)}>Sau<Icon n="chevR" s={15} /></Btn></div>}
        </div>
    );
}