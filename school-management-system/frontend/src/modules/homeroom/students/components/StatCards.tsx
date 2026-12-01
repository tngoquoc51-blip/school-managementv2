'use client';

import s from '../students.module.css';
import type { Summary } from '../types';
import { Icon, type IconName } from '../ui';

interface Props {
    summary: Summary | null;
    filter: string;
    onFilter: (key: string) => void;
}

interface Card {
    key: string;
    filter: string;
    label: string;
    value: string;
    sub: string;
    icon: IconName;
    tone: string;
}

export default function StatCards({ summary, filter, onFilter }: Props) {
    const m = summary;
    const cards: Card[] = [
        { key: 'total', filter: '', label: 'Sĩ số lớp', value: m ? String(m.total) : '—', sub: m ? `${m.male} nam · ${m.female} nữ` : ' ', icon: 'users', tone: 'sky' },
        { key: 'att', filter: 'low_att', label: 'Chuyên cần trung bình', value: m?.attendance != null ? `${m.attendance}%` : '—', sub: m ? `${m.low_attendance} em dưới 90%` : ' ', icon: 'calendar', tone: 'green' },
        { key: 'avg', filter: 'weak', label: 'ĐTB cả lớp', value: m?.avg != null ? String(m.avg) : '—', sub: m ? `${m.weak} em học lực yếu` : ' ', icon: 'trend', tone: 'violet' },
        { key: 'attention', filter: 'attention', label: 'Cần chú ý', value: m ? String(m.attention) : '—', sub: 'Chuyên cần, vắng KP, điểm yếu', icon: 'alert', tone: 'amber' },
        { key: 'flagged', filter: 'flagged', label: 'Đang theo dõi', value: m ? String(m.flagged) : '—', sub: 'Học sinh đã gắn cờ', icon: 'flag', tone: 'rose' },
        { key: 'leave', filter: 'leave', label: 'Đơn nghỉ chờ duyệt', value: m ? String(m.pending_leaves) : '—', sub: 'Bấm để lọc học sinh có đơn', icon: 'leave', tone: 'teal' },
    ];

    return (
        <div className={s.stats}>
            {cards.map((c) => {
                const on = c.filter !== '' && filter === c.filter;
                return (
                    <button
                        key={c.key}
                        type="button"
                        className={`${s.stat} ${s['c_' + c.tone]} ${on ? s.statOn : ''}`}
                        onClick={() => onFilter(on ? '' : c.filter)}
                        aria-pressed={on}
                    >
                        <span className={s.statIcon}><Icon name={c.icon} size={20} /></span>
                        <span className={s.statBody}>
                            <small>{c.label}</small>
                            <b>{c.value}</b>
                            <em>{c.sub}</em>
                        </span>
                    </button>
                );
            })}
        </div>
    );
}