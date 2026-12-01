'use client';

import { useEffect, useState } from 'react';
import { adminExams } from '@/services/adminExams';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Empty, Spinner } from './ui';
import type { ExCtx } from './types';

const ICON: Record<string, string> = { period: 'layers', schedule: 'calendar', assign: 'door' };

export default function ActivityTab({ ctx }: { ctx: ExCtx }) {
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { adminExams.activity(80).then(setRows).catch(() => setRows([])); }, [ctx.tick]);
    if (!rows) return <Spinner />;
    return (
        <div className="ex-card ex-fadein">
            <div className="ex-card-h"><h3>Nhật ký thao tác lịch thi</h3><small>80 thao tác gần nhất</small></div>
            {rows.length === 0 ? <Empty icon="history" title="Chưa có thao tác nào" text="Mọi thay đổi kỳ thi, lịch thi, phân công sẽ được ghi lại tại đây." /> : rows.map((r) => (
                <div key={r.id} className="ex-log">
                    <div className="ex-log-i"><Icon name={ICON[r.action.split('.')[1]?.split('_')[0]] || 'history'} size={16} /></div>
                    <div><b>{r.description}</b><small>{r.actor} · {new Date(String(r.created_at).replace(' ', 'T')).toLocaleString('vi-VN')}</small></div>
                </div>
            ))}
        </div>
    );
}