
'use client';

import s from '../students.module.css';
import { ageOf, avgTone, conductTone, dvn, genderLabel, LEVEL_META, rateTone, RANK_META } from '../format';
import type { StudentRow, TabKey } from '../types';
import { Avatar, Badge, Icon } from '../ui';

interface Props {
    rows: StudentRow[];
    offset: number;
    selected: Set<number>;
    onToggle: (id: number) => void;
    onToggleAll: (ids: number[], on: boolean) => void;
    onOpen: (id: number, tab?: TabKey) => void;
}

export function RateBar({ value }: { value: number | null }) {
    const tone = rateTone(value);
    return (
        <div className={s.rate}>
            <b className={s['x_' + tone]}>{value === null ? '—' : `${value}%`}</b>
            <span className={s.rateTrack}><i className={s['bg_' + tone]} style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }} /></span>
        </div>
    );
}

export function StatusBadges({ r }: { r: StudentRow }) {
    const out: JSX.Element[] = [];
    if (r.flag) out.push(<Badge key="f" tone={LEVEL_META[r.flag.level].tone} icon="flag">{LEVEL_META[r.flag.level].label}</Badge>);
    if (r.pending_leaves > 0) out.push(<Badge key="l" tone="warn" icon="leave">{r.pending_leaves} đơn chờ</Badge>);
    if (!r.flag && r.attention) out.push(<Badge key="a" tone="bad" icon="alert">Cần chú ý</Badge>);
    if (!out.length) out.push(<Badge key="ok" tone="ok" icon="check">Ổn định</Badge>);
    return <div className={s.badges}>{out}</div>;
}

export default function StudentTable({ rows, offset, selected, onToggle, onToggleAll, onOpen }: Props) {
    const ids = rows.map((r) => r.id);
    const all = ids.length > 0 && ids.every((i) => selected.has(i));

    return (
        <div className={s.tableWrap}>
            <table className={s.table}>
                <thead>
                <tr>
                    <th className={s.cCheck}>
                        <input type="checkbox" checked={all} onChange={(e) => onToggleAll(ids, e.target.checked)} aria-label="Chọn tất cả" />
                    </th>
                    <th className={s.cNo}>#</th>
                    <th>Học sinh</th>
                    <th>Chuyên cần</th>
                    <th>Học lực</th>
                    <th>Hạnh kiểm</th>
                    <th>Trạng thái</th>
                    <th className={s.cAct}>Thao tác</th>
                </tr>
                </thead>
                <tbody>
                {rows.map((r, i) => (
                    <tr key={r.id} className={`${s.row} ${selected.has(r.id) ? s.rowSel : ''}`} onClick={() => onOpen(r.id)}>
                        <td className={s.cCheck} onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={selected.has(r.id)} onChange={() => onToggle(r.id)} aria-label={`Chọn ${r.full_name}`} />
                        </td>
                        <td className={s.cNo}>{offset + i + 1}</td>
                        <td>
                            <div className={s.who}>
                                <Avatar name={r.full_name} gender={r.gender} />
                                <div>
                                    <b>{r.full_name}</b>
                                    <small>{r.code} · {genderLabel(r.gender)}{r.birth_date ? ` · ${dvn(r.birth_date)} (${ageOf(r.birth_date)} tuổi)` : ''}</small>
                                </div>
                            </div>
                        </td>
                        <td>
                            <RateBar value={r.att.rate} />
                            <small className={s.sub}>{r.att.unexcused > 0 ? `${r.att.unexcused} buổi vắng không phép` : 'Không vắng không phép'}</small>
                        </td>
                        <td>
                            {r.avg === null ? <span className={s.dim}>Chưa có điểm</span> : (
                                <div className={s.gpa}>
                                    <b className={s['x_' + avgTone(r.avg)]}>{r.avg}</b>
                                    {r.rank && <Badge tone={RANK_META[r.rank].tone}>{RANK_META[r.rank].label}</Badge>}
                                </div>
                            )}
                        </td>
                        <td>{r.conduct ? <Badge tone={conductTone(r.conduct)}>{r.conduct}</Badge> : <span className={s.dim}>Chưa xếp loại</span>}</td>
                        <td><StatusBadges r={r} /></td>
                        <td className={s.cAct} onClick={(e) => e.stopPropagation()}>
                            <div className={s.acts}>
                                <button type="button" className={s.actBtn} title="Xem hồ sơ" onClick={() => onOpen(r.id)}><Icon name="user" size={16} /></button>
                                <button type="button" className={s.actBtn} title="Liên hệ phụ huynh" onClick={() => onOpen(r.id, 'contact')}><Icon name="phone" size={16} /></button>
                                <button type="button" className={s.actBtn} title="Ghi chú" onClick={() => onOpen(r.id, 'notes')}><Icon name="note" size={16} /></button>
                            </div>
                        </td>
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
}