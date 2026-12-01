'use client';

import s from '../students.module.css';
import { avgTone, conductTone, genderLabel, RANK_META } from '../format';
import type { StudentRow, TabKey } from '../types';
import { Avatar, Badge, Icon } from '../ui';
import { RateBar, StatusBadges } from './StudentTable';

interface Props {
    rows: StudentRow[];
    selected: Set<number>;
    onToggle: (id: number) => void;
    onOpen: (id: number, tab?: TabKey) => void;
}

export default function StudentCards({ rows, selected, onToggle, onOpen }: Props) {
    return (
        <div className={s.cards}>
            {rows.map((r) => (
                <article key={r.id} className={`${s.card} ${selected.has(r.id) ? s.cardSel : ''} ${r.flag ? s['flag_' + r.flag.level] : ''}`}>
                    <label className={s.cardCheck} onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={selected.has(r.id)} onChange={() => onToggle(r.id)} aria-label={`Chọn ${r.full_name}`} />
                    </label>

                    <button type="button" className={s.cardMain} onClick={() => onOpen(r.id)}>
                        <Avatar name={r.full_name} gender={r.gender} size={52} />
                        <b>{r.full_name}</b>
                        <small>{r.code} · {genderLabel(r.gender)}</small>
                    </button>

                    <div className={s.cardStats}>
                        <div>
                            <small>Chuyên cần</small>
                            <RateBar value={r.att.rate} />
                        </div>
                        <div>
                            <small>ĐTB</small>
                            <b className={r.avg === null ? s.dim : s['x_' + avgTone(r.avg)]}>{r.avg ?? '—'}</b>
                            {r.rank && <Badge tone={RANK_META[r.rank].tone}>{RANK_META[r.rank].label}</Badge>}
                        </div>
                        <div>
                            <small>Hạnh kiểm</small>
                            {r.conduct ? <Badge tone={conductTone(r.conduct)}>{r.conduct}</Badge> : <span className={s.dim}>—</span>}
                        </div>
                    </div>

                    <StatusBadges r={r} />
                    {r.reasons.length > 0 && <p className={s.cardWhy}>{r.reasons.join(' · ')}</p>}

                    <div className={s.cardFoot}>
                        <button type="button" onClick={() => onOpen(r.id)}><Icon name="user" size={15} />Hồ sơ</button>
                        <button type="button" onClick={() => onOpen(r.id, 'contact')}><Icon name="phone" size={15} />Liên hệ</button>
                        <button type="button" onClick={() => onOpen(r.id, 'notes')}><Icon name="note" size={15} />Ghi chú</button>
                    </div>
                </article>
            ))}
        </div>
    );
}