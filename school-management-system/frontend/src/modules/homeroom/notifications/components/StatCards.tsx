'use client';

import s from '../notices.module.css';
import type { Overview } from '../types';
import { Icon, type IconName } from '../../students/ui';

interface Props {
    summary: Overview['summary'] | null;
    onPick: (key: 'sent' | 'read' | 'ack' | 'draft' | 'inbox') => void;
}

interface Card {
    key: 'sent' | 'read' | 'ack' | 'draft' | 'inbox';
    label: string;
    value: string;
    sub: string;
    icon: IconName;
    tone: string;
}

export default function StatCards({ summary, onPick }: Props) {
    const m = summary;
    const cards: Card[] = [
        { key: 'sent', label: 'Đã gửi 30 ngày qua', value: m ? String(m.sent_30d) : '—', sub: m ? `${m.students} học sinh trong lớp` : ' ', icon: 'send', tone: 'sky' },
        { key: 'read', label: 'Tỷ lệ đã đọc', value: m?.read_rate != null ? `${m.read_rate}%` : '—', sub: 'Trên mọi thông báo đã gửi', icon: 'eye', tone: 'green' },
        { key: 'ack', label: 'Chờ xác nhận', value: m ? String(m.pending_ack) : '—', sub: 'Lượt chưa xác nhận đã nhận', icon: 'check', tone: 'violet' },
        { key: 'draft', label: 'Nháp & hẹn giờ', value: m ? String(m.drafts + m.scheduled) : '—', sub: m ? `${m.drafts} nháp · ${m.scheduled} hẹn giờ` : ' ', icon: 'clock', tone: 'amber' },
        { key: 'inbox', label: 'Thư từ nhà trường', value: m ? String(m.inbox_unread) : '—', sub: 'Chưa đọc trong hộp thư', icon: 'mail', tone: 'rose' },
    ];

    return (
        <div className={s.stats}>
            {cards.map((c) => (
                <button key={c.key} type="button" className={`${s.stat} ${s['c_' + c.tone]}`} onClick={() => onPick(c.key)}>
                    <span className={s.statIcon}><Icon name={c.icon} size={20} /></span>
                    <span className={s.statBody}>
                        <small>{c.label}</small>
                        <b>{c.value}</b>
                        <em>{c.sub}</em>
                    </span>
                </button>
            ))}
        </div>
    );
}