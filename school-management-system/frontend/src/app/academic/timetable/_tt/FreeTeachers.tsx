'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { cx, Empty, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { cellStyle, FreeRow, Meta, T } from './lib';

/** Tìm giáo viên rảnh vào một thứ/tiết: dùng khi cần dạy thay, dạy bù hoặc đổi tiết. */
export default function FreeTeachers({ meta, onGo }: { meta: Meta; onGo: (mode: 'class' | 'teacher', id: number) => void }) {
    const [wd, setWd] = useState(2);
    const [pd, setPd] = useState(1);
    const [subject, setSubject] = useState('');
    const [rows, setRows] = useState<FreeRow[] | null>(null);
    const [free, setFree] = useState(0);
    const [err, setErr] = useState('');
    useEffect(() => {
        setRows(null); setErr('');
        T.free(wd, pd, subject ? Number(subject) : undefined).then((r) => { setRows(r.rows); setFree(r.free_count); }).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không tải được.'));
    }, [wd, pd, subject]);

    return (
        <div className="tt-free">
            <div className="gn-toolbar">
                <label className="gn-field"><span>Thứ</span><select value={wd} onChange={(e) => setWd(Number(e.target.value))}>{meta.weekdays.map((d) => <option key={d.weekday} value={d.weekday}>{d.label}</option>)}</select></label>
                <label className="gn-field"><span>Tiết</span><select value={pd} onChange={(e) => setPd(Number(e.target.value))}>{meta.periods.map((p) => <option key={p.period} value={p.period}>Tiết {p.period} ({p.start})</option>)}</select></label>
                <label className="gn-field"><span>Môn chuyên môn</span><select value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">Tất cả môn</option>{meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
                <span className="gn-grow" />
                <span className="tt-chip ok">{free} giáo viên rảnh</span>
            </div>
            {err ? <Empty icon="alert" title="Không tải được" text={err} /> : !rows ? <Skeleton rows={4} h={56} /> : rows.length === 0 ? <Empty icon="users" title="Không có giáo viên phù hợp" /> : (
                <ul className="tt-frees">
                    {rows.map((r) => (
                        <li key={r.id} className={cx(!r.free && 'busy')} style={cellStyle(r.color, r.subject ?? '')}>
                            <span className="tt-opt-dot" />
                            <div><b>{r.name}</b><em>{r.subject ?? 'Chưa có môn chính'} · {r.load} tiết/tuần</em></div>
                            {r.free ? <span className="tt-chip ok">Rảnh</span> : <span className="tt-chip bad">Đang dạy lớp {r.busy_with}</span>}
                            <button className="gn-link" onClick={() => onGo('teacher', r.id)}>Xem lịch</button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}