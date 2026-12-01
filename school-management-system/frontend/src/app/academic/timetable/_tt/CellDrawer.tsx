'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, Drawer, Empty, Icon, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { cellStyle, Option, T, WD } from './lib';

/** Ngăn chọn môn cho một ô: hiện ngay giáo viên nào đang bận, môn nào đủ hoặc thiếu tiết. */
export default function CellDrawer({ classId, className, weekday, period, time, onClose, onPick }: { classId: number; className: string; weekday: number; period: number; time?: string; onClose: () => void; onPick: (csId: number | null) => void }) {
    const [data, setData] = useState<{ current_cs_id: number | null; options: Option[] } | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => { T.options(classId, weekday, period).then(setData).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không tải được danh sách môn.')); }, [classId, weekday, period]);

    return (
        <Drawer title={`${WD[weekday]} · Tiết ${period}`} sub={`Lớp ${className}${time ? ` · ${time}` : ''}`} onClose={onClose}
                foot={data?.current_cs_id ? <Btn kind="danger" icon="trash" onClick={() => onPick(null)}>Bỏ tiết này</Btn> : undefined}>
            {err ? <Empty icon="alert" title="Không tải được" text={err} /> : !data ? <Skeleton rows={5} h={64} /> : (
                <ul className="tt-opts">
                    {data.options.map((o) => (
                        <li key={o.cs_id}>
                            <button className={`tt-opt ${o.is_current ? 'cur' : ''}`} style={cellStyle(o.color, o.subject)} disabled={!o.available} onClick={() => onPick(o.cs_id)}>
                                <span className="tt-opt-dot" />
                                <span className="tt-opt-main"><b>{o.subject}</b><em>{o.teacher}</em></span>
                                <span className="tt-opt-side">
                                    <span className={`tt-qty ${o.remaining === 0 ? 'full' : 'need'}`}>{o.placed}/{o.required}</span>
                                    {o.is_current && <small className="ok"><Icon n="check" s={12} />Đang xếp</small>}
                                    {!o.available && <small className="bad"><Icon n="alert" s={12} />Đang dạy lớp {o.busy_with}</small>}
                                    {o.available && o.remaining === 0 && !o.is_current && <small className="warn">Đã đủ tiết, sẽ vượt định mức</small>}
                                    {o.available && o.warn_same_day && !o.is_current && <small className="warn">Đã có {o.same_day} tiết trong ngày</small>}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </Drawer>
    );
}