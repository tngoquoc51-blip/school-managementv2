'use client';

import { useMemo, useState } from 'react';
import type { Meeting, Options } from '../_lib/types';
import { dayLabel, hm, P, tc } from '../_lib/util';
import { Empty, Icon } from './ui';

const H0 = 7, H1 = 21;
interface Props { day: Date; rows: Meeting[]; opts: Options | null; onOpen: (id: number) => void; onCreate: (roomId: number) => void; onShift: (n: number) => void; onToday: () => void }

/** Dòng thời gian sử dụng phòng họp trong ngày: phát hiện phòng trống để đặt lịch nhanh. */
export default function RoomsView({ day, rows, opts, onOpen, onCreate, onShift, onToday }: Props) {
    const [all, setAll] = useState(false);
    const list = useMemo(() => {
        const rooms = opts?.rooms ?? [];
        const used = new Set(rows.filter((m) => m.room_id && m.status !== 'cancelled').map((m) => m.room_id));
        return rooms.filter((r) => all || r.room_type !== 'classroom' || used.has(r.id));
    }, [opts, rows, all]);
    const pct = (d: Date) => Math.max(0, Math.min(100, ((d.getHours() + d.getMinutes() / 60 - H0) / (H1 - H0)) * 100));

    return (
        <div className="mt-card mt-rooms">
            <div className="mt-rooms-bar">
                <div className="mt-seg">
                    <button onClick={() => onShift(-1)} aria-label="Hôm trước"><Icon n="chevL" s={16} /></button>
                    <button onClick={onToday}>Hôm nay</button>
                    <button onClick={() => onShift(1)} aria-label="Hôm sau"><Icon n="chevR" s={16} /></button>
                </div>
                <b>{dayLabel(day)}</b>
                <label className="mt-check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />Hiện cả phòng học</label>
            </div>
            {!list.length ? <Empty icon="door" title="Chưa có phòng nào" text="Danh mục phòng (cat_rooms) đang trống hoặc không có phòng họp." /> : (
                <div className="mt-rm-scroll">
                    <div className="mt-rm-hours"><span />{Array.from({ length: H1 - H0 }, (_, i) => <em key={i}>{H0 + i}h</em>)}</div>
                    {list.map((r) => {
                        const ms = rows.filter((m) => m.room_id === r.id && m.status !== 'cancelled');
                        return (
                            <div key={r.id} className="mt-rm-row">
                                <div className="mt-rm-name"><b>{r.name}</b><small>{r.building ?? ''}{r.capacity ? ` · ${r.capacity} chỗ` : ''}</small></div>
                                <div className="mt-rm-track" onClick={() => onCreate(r.id)} title="Bấm để đặt phòng này">
                                    {ms.length === 0 && <span className="mt-rm-free">Trống cả ngày · bấm để đặt</span>}
                                    {ms.map((m) => (
                                        <button key={m.id} className="mt-rm-bar" style={{ left: `${pct(P(m.starts_at))}%`, width: `${Math.max(3, pct(P(m.ends_at)) - pct(P(m.starts_at)))}%`, background: tc(m.type) }} onClick={(e) => { e.stopPropagation(); onOpen(m.id); }} title={`${m.title} (${hm(m.starts_at)}–${hm(m.ends_at)})`}>
                                            {hm(m.starts_at)} {m.title}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}