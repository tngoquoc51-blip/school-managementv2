'use client';

import { useMemo, useState } from 'react';
import type { Options, Workload as W } from '../_lib/types';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';

interface Props { data: W | null; opts: Options; onOpen: (id: number) => void }

/** Giờ dạy theo phân công (sm_class_subjects × sm_subjects.periods_per_week) so với định mức: 17 tiết − giảm GVCN − giảm tổ trưởng. */
export default function Workload({ data, opts, onOpen }: Props) {
    const [level, setLevel] = useState('');
    const [dept, setDept] = useState('');
    const rows = useMemo(() => (data?.rows ?? []).filter((r) => (!level || r.level === level) && (!dept || r.department === dept)), [data, level, dept]);
    if (!data) return <Skel rows={4} h={70} />;
    const s = data.summary;
    const max = Math.max(24, ...data.rows.map((r) => Math.max(r.periods, r.quota)));
    const depts = Array.from(new Set(data.rows.map((r) => r.department).filter(Boolean))) as string[];

    return (
        <div className="hr-wl">
            <div className="hr-kpis small">
                <div className="hr-kpi sky"><span className="hr-kpi-ic"><Icon n="users" s={20} /></span><div><small>Giáo viên</small><b>{s.teachers}</b><em>{s.total_periods} tiết/tuần</em></div></div>
                <div className="hr-kpi indigo"><span className="hr-kpi-ic"><Icon n="scale" s={20} /></span><div><small>Trung bình</small><b>{s.avg_periods}</b><em>tiết/GV/tuần (chuẩn {s.standard})</em></div></div>
                <div className="hr-kpi rose"><span className="hr-kpi-ic"><Icon n="bolt" s={20} /></span><div><small>Vượt định mức</small><b>{s.over}</b><em>&gt; định mức 2 tiết</em></div></div>
                <div className="hr-kpi amber"><span className="hr-kpi-ic"><Icon n="clock" s={20} /></span><div><small>Thiếu giờ</small><b>{s.under}</b><em>&lt; định mức 2 tiết</em></div></div>
            </div>
            <div className="hr-card">
                <div className="hr-rooms-bar">
                    <div className="hr-seg">{([['', 'Tất cả'], ['over', 'Vượt giờ'], ['under', 'Thiếu giờ'], ['ok', 'Đạt định mức']] as const).map(([k, l]) => <button key={k} className={level === k ? 'on' : ''} onClick={() => setLevel(k)}>{l}</button>)}</div>
                    <select className="hr-sel" value={dept} onChange={(e) => setDept(e.target.value)}><option value="">Mọi tổ</option>{depts.map((d) => <option key={d}>{d}</option>)}</select>
                    <span className="hr-sum">Định mức = {opts.periods.standard} tiết − {opts.periods.homeroom_reduce} (GVCN) − {opts.periods.head_reduce} (Tổ trưởng)</span>
                </div>
                {!rows.length ? <Empty icon="scale" title="Không có dữ liệu" text="Chưa có phân công giảng dạy phù hợp." /> : (
                    <div className="hr-wl-list">{rows.map((r) => (
                        <button key={r.id} className="hr-wl-row" onClick={() => onOpen(r.id)}>
                            <span className="hr-wl-who"><Avatar name={r.full_name} size={34} /><span><b>{r.full_name}</b><small>{r.subjects || '—'} · {r.department}</small></span></span>
                            <span className="hr-wl-tags">{r.homeroom && <Badge tone="sky">GVCN {r.homeroom}</Badge>}{r.is_head && <Badge tone="ok">Tổ trưởng</Badge>}{r.on_leave && <Badge tone="warn" dot>Đang nghỉ</Badge>}</span>
                            <span className="hr-wl-bar" title={`${r.periods} tiết / định mức ${r.quota}`}><i className={r.level} style={{ width: `${(r.periods / max) * 100}%` }} /><u style={{ left: `${(r.quota / max) * 100}%` }} /></span>
                            <span className="hr-wl-num"><b>{r.periods}</b>/{r.quota}<small className={r.level}>{r.diff > 0 ? '+' : ''}{r.diff}</small></span>
                        </button>
                    ))}</div>
                )}
            </div>
        </div>
    );
}