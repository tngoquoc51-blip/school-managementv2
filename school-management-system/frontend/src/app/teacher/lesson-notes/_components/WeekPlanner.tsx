'use client';

import { useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { Meta, NoteRow } from '../_lib/types';
import { Btn, cx, Empty, Icon, Segmented, Skeleton, StatusBadge, subjHue } from './ui';

export default function WeekPlanner({ meta, refreshKey, onOpen, onNew }: { meta: Meta; refreshKey: number; onOpen: (id: number) => void; onNew: (week: number, semester: number) => void }) {
    const [sem, setSem] = useState(String(meta.current.semester));
    const [rows, setRows] = useState<NoteRow[] | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => {
        setRows(null); setErr('');
        api.list({ semester: sem, per_page: 200, sort: 'week' }).then((r) => setRows(r.rows)).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e.message : 'Không tải được kế hoạch.'); });
    }, [sem, refreshKey]);

    if (err) return <Empty icon="alert" title="Không tải được kế hoạch tuần" text={err} />;
    const maxW = Math.max(18, ...(rows ?? []).map((r) => r.week_no));
    const weeks = Array.from({ length: Math.min(40, maxW) }, (_, i) => i + 1);
    const by = new Map<number, NoteRow[]>();
    (rows ?? []).forEach((r) => by.set(r.week_no, [...(by.get(r.week_no) ?? []), r]));
    const curSem = Number(sem) === meta.current.semester;

    return (
        <div className="gn-weeks">
            <div className="gn-toolbar sub">
                <Segmented value={sem} onChange={setSem} options={meta.semesters.map((s) => ({ v: String(s.code), label: s.name }))} />
                <span className="gn-grow" />
                <span className="gn-mu">Mỗi tuần liệt kê các giáo án đã soạn. Bấm “+” để soạn thêm đúng tuần đó.</span>
            </div>
            {rows === null ? <Skeleton rows={5} h={64} /> : (
                <ol className="gn-wk-list">
                    {weeks.map((w) => {
                        const items = by.get(w) ?? [];
                        const isCur = curSem && w === meta.current.week;
                        const done = items.filter((i) => i.is_taught).length;
                        return (
                            <li key={w} className={cx('gn-wk', isCur && 'cur', items.length === 0 && 'empty')}>
                                <div className="gn-wk-h"><b>Tuần {w}</b>{isCur && <em>Tuần này</em>}{items.length > 0 && <span>{done}/{items.length} đã dạy</span>}</div>
                                <div className="gn-wk-b">
                                    {items.map((n) => (
                                        <button key={n.id} className={cx('gn-wk-item', n.is_taught && 'taught')} style={{ ['--h' as string]: subjHue(n.subject) }} onClick={() => onOpen(n.id)}>
                                            <span className="gn-chip">{n.subject} K{n.grade}</span><b>{n.title}</b><StatusBadge s={n.status} />
                                            {n.is_taught && <Icon n="check" s={15} />}
                                        </button>
                                    ))}
                                    <Btn size="sm" kind="soft" icon="plus" onClick={() => onNew(w, Number(sem))}>{items.length ? 'Thêm' : 'Soạn cho tuần này'}</Btn>
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}
        </div>
    );
}