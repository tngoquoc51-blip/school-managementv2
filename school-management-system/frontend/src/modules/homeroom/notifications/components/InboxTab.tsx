'use client';

import { useEffect, useState } from 'react';
import s from '../notices.module.css';
import { errText, nApi } from '../api';
import { ago, dtvn } from '../format';
import { useNotify } from '../../students/notify';
import { Badge, Empty, Icon, Spinner } from '../../students/ui';
import type { InboxRow } from '../types';

interface Props {
    rev: number;
    onChanged: () => void;
}

const PRIO: Record<string, { label: string; tone: 'bad' | 'warn' | 'info' }> = {
    urgent: { label: 'Khẩn', tone: 'bad' },
    high: { label: 'Quan trọng', tone: 'warn' },
    important: { label: 'Quan trọng', tone: 'warn' },
};

export default function InboxTab({ rev, onChanged }: Props) {
    const nt = useNotify();
    const [rows, setRows] = useState<InboxRow[] | null>(null);
    const [error, setError] = useState('');
    const [open, setOpen] = useState<number | null>(null);
    const [filter, setFilter] = useState<'all' | 'unread'>('all');
    const [tick, setTick] = useState(0);

    useEffect(() => {
        let live = true;
        nApi.inbox()
            .then((r) => { if (live) { setRows(r.data); setError(''); } })
            .catch((e) => { if (live) setError(errText(e)); });
        return () => { live = false; };
    }, [rev, tick]);

    const toggle = async (r: InboxRow) => {
        setOpen((o) => (o === r.id ? null : r.id));
        if (r.read) return;
        setRows((list) => (list ? list.map((x) => (x.id === r.id ? { ...x, read: true } : x)) : list));
        try {
            await nApi.inboxRead(r.id);
            onChanged();
        } catch (e) {
            setRows((list) => (list ? list.map((x) => (x.id === r.id ? { ...x, read: false } : x)) : list));
            nt.error(errText(e));
        }
    };

    const readAll = async () => {
        try {
            const r = await nApi.inboxReadAll();
            nt.success(r.message);
            setTick((v) => v + 1);
            onChanged();
        } catch (e) { nt.error(errText(e)); }
    };

    if (error && !rows) {
        return (
            <div className={s.errBox}>
                <Icon name="alert" size={26} />
                <b>Không tải được hộp thư</b>
                <p>{error}</p>
                <button type="button" className={s.btnPrimary} onClick={() => setTick((v) => v + 1)}>Thử lại</button>
            </div>
        );
    }
    if (!rows) return <Spinner label="Đang tải hộp thư…" />;

    const unread = rows.filter((r) => !r.read).length;
    const shown = filter === 'unread' ? rows.filter((r) => !r.read) : rows;

    return (
        <div className={s.panel}>
            <section className={s.toolbar}>
                <div className={s.toolRow}>
                    <div className={s.chipRow} style={{ flex: 1 }}>
                        <button type="button" className={`${s.chip} ${filter === 'all' ? s.chipOn : ''}`} onClick={() => setFilter('all')}>Tất cả<em>{rows.length}</em></button>
                        <button type="button" className={`${s.chip} ${filter === 'unread' ? s.chipOn : ''}`} onClick={() => setFilter('unread')}>Chưa đọc<em>{unread}</em></button>
                    </div>
                    <button type="button" className={s.btnGhost} disabled={!unread} onClick={readAll}><Icon name="checkAll" size={16} />Đánh dấu đã đọc tất cả</button>
                </div>
            </section>

            <section className={s.listBox}>
                {shown.length === 0 ? (
                    <Empty icon="mail" title={filter === 'unread' ? 'Bạn đã đọc hết thư' : 'Hộp thư trống'} text="Thông báo từ giáo vụ, ban giám hiệu và hệ thống gửi tới giáo viên sẽ hiện ở đây." />
                ) : (
                    <ul className={s.mails}>
                        {shown.map((r) => (
                            <li key={r.id} className={`${s.mail} ${r.read ? '' : s.mailNew} ${open === r.id ? s.mailOpen : ''}`}>
                                <button type="button" className={s.mailHead} onClick={() => toggle(r)} aria-expanded={open === r.id}>
                                    <span className={s.mailDot} />
                                    <span className={s.mailText}>
                                        <b>{r.title}</b>
                                        <small>{r.sender_name} · {ago(r.created_at)}</small>
                                    </span>
                                    {PRIO[r.priority] && <Badge tone={PRIO[r.priority].tone} icon="alert">{PRIO[r.priority].label}</Badge>}
                                    <Icon name={open === r.id ? 'chevL' : 'chevR'} size={16} />
                                </button>
                                {open === r.id && (
                                    <div className={s.mailBody}>
                                        <p>{r.body}</p>
                                        <small>Gửi lúc {dtvn(r.created_at)} bởi {r.sender_name}</small>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}