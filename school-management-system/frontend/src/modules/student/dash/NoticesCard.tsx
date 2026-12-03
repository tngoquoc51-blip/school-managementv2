'use client';

import Link from 'next/link';
import { useState } from 'react';
import { sd } from './api';
import { KIND, dmy, dmyHm } from './format';
import type { SectionProps } from './types';
import { Badge, Empty, Icon, useUi } from './ui';

export function NoticesCard({ d, reload }: SectionProps) {
    const { error } = useUi();
    const [open, setOpen] = useState<number | null>(null);
    const n = d.notices, inbox = d.inbox;
    const toggle = async (x: any) => {
        setOpen(open === x.id ? null : x.id);
        if (!x.read) { try { await sd.readNotice(x.id, d.student.code); reload(); } catch (e) { error(e); } }
    };
    return (
        <div className="sd-card">
            <h2><span>Thông báo nhà trường {n.unread > 0 && <Badge tone="bad">{n.unread} mới</Badge>}</span><Link href="/student/notifications" className="sd-btn sd-btn-sm sd-btn-ghost">Xem tất cả</Link></h2>
            {n.items.length === 0 && inbox.items.length === 0 ? <Empty icon="bell" title="Chưa có thông báo">Thông báo của Ban Giám hiệu, giáo viên chủ nhiệm gửi cho em sẽ hiện ở đây.</Empty> : (
                <div className="sd-stack">
                    {n.items.map((x: any) => (
                        <div key={x.id} className={`sd-notice ${x.read ? '' : 'unread'}`}>
                            <button className="sd-chipbtn" style={{ textAlign: 'left', textDecoration: 'none' }} onClick={() => toggle(x)}>{!x.read && <span className="sd-dot" />}{x.pinned ? '📌 ' : ''}{x.title}</button>
                            <small className="sd-muted">{dmyHm(x.sent_at)}{x.priority !== 'normal' ? ` · ${x.priority === 'urgent' ? 'Khẩn' : 'Quan trọng'}` : ''}</small>
                            {open === x.id && <p>{x.body}</p>}
                        </div>
                    ))}
                    {inbox.items.map((x: any) => (
                        <div key={`i${x.id}`} className={`sd-notice ${x.is_read ? '' : 'unread'}`}><b>{!x.is_read && <span className="sd-dot" />}{x.title}</b>{x.body && <p>{x.body}</p>}<small className="sd-muted">{dmyHm(x.created_at)}</small></div>
                    ))}
                </div>
            )}
        </div>
    );
}

export function AchievementsCard({ d }: SectionProps) {
    const a = d.achievements;
    return (
        <div className="sd-card">
            <h2><span>Thành tích & nhận xét</span>{a.commendations_total > 0 && <Badge tone="ok">{a.commendations_total} khen thưởng</Badge>}</h2>
            {a.commendations.length === 0 && a.comments.length === 0 ? <Empty icon="star" title="Chưa có khen thưởng hay nhận xét">Các giấy khen, thành tích và nhận xét của thầy cô dành cho em sẽ hiện ở đây.</Empty> : (
                <div className="sd-stack">
                    {a.commendations.map((c: any) => (
                        <div key={c.id} className="sd-row"><span className="sd-avatar" style={{ background: 'linear-gradient(135deg,#fcd34d,#f59e0b)' }}><Icon name="star" size={16} /></span>
                            <div><b>{c.title}</b><small>{KIND[c.kind] || c.kind} · {dmy(c.awarded_date)}{c.description ? ` · ${c.description}` : ''}</small></div>{c.points ? <Badge tone="ok">+{c.points} điểm</Badge> : null}</div>
                    ))}
                    {a.comments.map((c: any) => (
                        <div key={c.id} className="sd-row"><span className="sd-avatar"><Icon name="note" size={16} /></span>
                            <div><b>{c.teacher || 'Giáo viên'}{c.subject ? ` · ${c.subject}` : ''}</b><small>{c.content}</small></div></div>
                    ))}
                </div>
            )}
        </div>
    );
}