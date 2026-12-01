'use client';

import type { Dept } from '../_lib/types';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';

interface Props { rows: Dept[] | null; onOpen: (id: number) => void; onFilter: (dept: string) => void }

/** Sơ đồ tổ chức: Ban Giám hiệu → các tổ chuyên môn / bộ phận (lấy từ sm_subject_groups + hồ sơ nhân sự). */
export default function Departments({ rows, onOpen, onFilter }: Props) {
    if (rows === null) return <Skel rows={3} h={170} />;
    if (!rows.length) return <div className="hr-card"><Empty icon="building" title="Chưa có tổ / bộ phận" text="Hãy đồng bộ hoặc thêm hồ sơ nhân sự." /></div>;
    const total = rows.reduce((a, b) => a + b.total, 0);
    return (
        <div className="hr-org">
            <div className="hr-org-top"><span><Icon n="sitemap" s={18} /></span><div><b>Trường THPT</b><small>{rows.length} tổ / bộ phận · {total} nhân sự</small></div></div>
            <div className="hr-org-grid">
                {rows.map((d) => (
                    <section key={d.name} className="hr-card hr-dept" style={{ ['--c' as string]: d.color || '#0284c7' }}>
                        <header>
                            <div><h4>{d.name}</h4>{d.description && <small>{d.description}</small>}</div>
                            <button className="hr-ibtn" title="Xem danh sách" onClick={() => onFilter(d.name)}><Icon n="list" s={16} /></button>
                        </header>
                        <div className="hr-dept-stats">
                            <div><b>{d.total}</b><span>Nhân sự</span></div>
                            <div><b>{d.teachers}</b><span>Giáo viên</span></div>
                            <div><b>{d.on_leave}</b><span>Đang nghỉ</span></div>
                            <div><b>{d.avg_periods ?? '—'}</b><span>Tiết TB/tuần</span></div>
                        </div>
                        <div className="hr-dept-head">
                            <small>Trưởng tổ / phụ trách</small>
                            {d.head ? <button onClick={() => onOpen(d.head!.id)}><Avatar name={d.head.full_name} size={30} /><b>{d.head.full_name}</b></button> : <Badge tone="warn">Chưa bổ nhiệm</Badge>}
                        </div>
                        <div className="hr-members">
                            {d.members.map((m) => <button key={m.id} className={m.on_leave ? 'off' : ''} onClick={() => onOpen(m.id)} title={m.position ?? ''}><Avatar name={m.full_name} size={24} /><span>{m.full_name}</span></button>)}
                            {d.total > d.members.length && <button className="more" onClick={() => onFilter(d.name)}>+{d.total - d.members.length} người nữa</button>}
                        </div>
                    </section>
                ))}
            </div>
        </div>
    );
}