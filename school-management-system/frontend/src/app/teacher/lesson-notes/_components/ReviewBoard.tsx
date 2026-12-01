'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { Meta, NoteRow } from '../_lib/types';
import NoteCard from './NoteCard';
import { Btn, Empty, Icon, Segmented, Skeleton } from './ui';

export default function ReviewBoard({ meta, refreshKey, onView }: { meta: Meta; refreshKey: number; onView: (id: number) => void }) {
    const [filter, setFilter] = useState<'submitted' | 'decided'>('submitted');
    const [rows, setRows] = useState<NoteRow[] | null>(null);
    const [counts, setCounts] = useState({ submitted: 0, decided: 0 });
    const [err, setErr] = useState('');
    const load = useCallback(() => { setErr(''); setRows(null); api.review(filter).then((r) => { setRows(r.rows); setCounts(r.counts); }).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e.message : 'Không tải được hàng chờ duyệt.'); }); }, [filter]);
    useEffect(() => { load(); }, [load, refreshKey]);

    return (
        <div className="gn-list">
            <div className="gn-lib-intro"><Icon n="shield" s={20} /><p>Bạn là tổ trưởng của <b>{meta.head_groups.map((g) => g.name).join(', ')}</b>. Giáo án của giáo viên trong tổ sau khi nộp sẽ xuất hiện tại đây để bạn duyệt hoặc trả lại kèm góp ý.</p></div>
            <div className="gn-toolbar sub">
                <Segmented value={filter} onChange={setFilter} options={[{ v: 'submitted', label: `Chờ duyệt (${counts.submitted})` }, { v: 'decided', label: `Đã xử lý (${counts.decided})` }]} />
            </div>
            {rows === null ? <Skeleton rows={3} h={150} /> : err ? <Empty icon="alert" title="Không tải được hàng chờ" text={err} action={<Btn icon="refresh" onClick={load}>Thử lại</Btn>} />
                : rows.length === 0 ? <Empty icon="check" title={filter === 'submitted' ? 'Không có giáo án chờ duyệt' : 'Chưa có giáo án nào được xử lý'} text={filter === 'submitted' ? 'Bạn đã xử lý hết giáo án được nộp.' : undefined} />
                    : <div className="gn-cards">{rows.map((n) => <NoteCard key={n.id} n={n} showOwner onOpen={() => onView(n.id)} />)}</div>}
        </div>
    );
}