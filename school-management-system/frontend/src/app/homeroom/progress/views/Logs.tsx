'use client';

import { useEffect, useState } from 'react';
import { errMsg, trackApi } from '@/modules/homeroom/progress/service';
import type { LogRow, Paged, ViewProps } from '@/modules/homeroom/progress/types';
import { Empty, Icon, Skeleton, ftime } from '@/app/bgh/rewards/ui';

const ACT: Record<string, { l: string; icon: string }> = {
    note: { l: 'Ghi chú', icon: 'edit' }, note_delete: { l: 'Xóa ghi chú', icon: 'trash' }, plan: { l: 'Kế hoạch', icon: 'flag' }, plan_delete: { l: 'Xóa kế hoạch', icon: 'trash' },
    goal: { l: 'Mục tiêu', icon: 'star' }, award: { l: 'Khen thưởng', icon: 'award' }, init: { l: 'Hệ thống', icon: 'info' },
};

export default function Logs({ classId, rev }: ViewProps) {
    const [page, setPage] = useState(1);
    const [d, setD] = useState<Paged<LogRow> | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => { setPage(1); }, [classId]);
    useEffect(() => { setErr(''); trackApi.logs(classId, page).then(setD).catch((e) => setErr(errMsg(e))); }, [classId, page, rev]);

    if (err) return <div className="rw-err"><Icon n="alert" />{err}</div>;
    if (!d) return <Skeleton h={300} />;
    return (
        <div className="rw-stack">
            {!d.data.length ? <div className="panel"><Empty icon="log" text="Chưa có hoạt động nào." /></div> : (
                <div className="panel">{d.data.map((l) => (
                    <div className="mini" key={l.id}><span className="ll-st info"><Icon n={ACT[l.action]?.icon || 'info'} s={14} />{ACT[l.action]?.l || l.action}</span><span className="n"><b>{l.description}</b><span>{l.user_name} · {ftime(l.created_at)}</span></span></div>
                ))}</div>
            )}
            {d.last_page > 1 && <div className="pager"><button className="btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><span>Trang {d.current_page}/{d.last_page}</span><button className="btn ghost sm" disabled={page >= d.last_page} onClick={() => setPage(page + 1)}>Sau</button></div>}
        </div>
    );
}