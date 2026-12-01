'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { ACTION, dgApi, fmtD, fmtDT, money, nf, PageProps, PRIORITY, ROLE, useData } from './api';
import { Flow } from './shared';

export default function Inbox({ meta, tick, openDetail }: PageProps) {
    const [staff, setStaff] = useState<string>('');
    const [view, setView] = useState<'todo' | 'done'>('todo');
    const { data: d, loading, err } = useData(() => dgApi.inbox(staff || undefined), [staff, tick]);
    const { data: h } = useData(() => dgApi.acts({}), [tick]);
    if (loading && !d) return <Skeleton rows={3} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const who = meta.staff.find((s: any) => s.id === Number(d.staff_id));
    return (
        <>
            <div className="dg-bar" style={{ padding: 0, marginBottom: 14 }}>
                <div className="dg-seg"><button className={view === 'todo' ? 'on' : ''} onClick={() => setView('todo')}>Chờ xử lý<em>{d.items.length}</em></button><button className={view === 'done' ? 'on' : ''} onClick={() => setView('done')}>Đã duyệt thay<em>{h?.items?.length ?? 0}</em></button></div>
                {meta.me.can_see_all && <select className="st-in" value={staff} onChange={(e) => setStaff(e.target.value)}><option value="">Của tôi{meta.me.name ? ` (${meta.me.name})` : ''}</option>{meta.staff.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({ROLE[s.role] || s.role})</option>)}</select>}
            </div>

            {view === 'todo' ? (
                <>
                    {d.delegations.length === 0 ? (
                        <div className="st-alert info"><Icon name="info" /> {who ? `${who.name} hiện không` : 'Bạn hiện không'} được ủy quyền phê duyệt. Khi có ủy quyền hiệu lực, hồ sơ được phép duyệt thay sẽ xuất hiện ở đây.</div>
                    ) : (
                        <div className="dg-grid3">{d.delegations.map((x: any) => (
                            <div key={x.id} className="dg-mx-card" style={{ cursor: 'pointer' }} onClick={() => openDetail(x.id)}>
                                <span className="dg-code" style={{ width: 'fit-content' }}>{x.code}</span><Flow a={x} b={x} />
                                <div className="dg-note">đến {fmtD(x.to_date)} · {x.scope_mode === 'all' ? 'toàn bộ phê duyệt' : `${x.scopes.length} loại hồ sơ`}{x.amount_limit != null ? ` · hạn mức ${money(x.amount_limit)}` : ''}</div>
                            </div>))}</div>)}
                    {d.blocked > 0 && <div className="st-alert warn" style={{ marginBottom: 12 }}><Icon name="alert" /> {d.blocked} hồ sơ vượt hạn mức ủy quyền nên không hiển thị. Cần cấp duyệt gốc xử lý.</div>}
                    <Card icon="send" title="Hồ sơ chờ bạn duyệt thay" desc="Bấm để mở màn hình phê duyệt chính của Ban giám hiệu" flush>
                        {d.items.length === 0 ? <Empty icon="check" text={d.delegations.length ? 'Không có hồ sơ nào đang chờ trong phạm vi ủy quyền' : 'Chưa có hồ sơ nào'} /> : d.items.map((q: any) => {
                            const pr = PRIORITY[q.priority] || [q.priority, ''];
                            return (
                                <div key={q.id} className={`dg-req ${q.overdue ? 'over' : q.hours_left < 12 ? 'soon' : ''}`}>
                                    <span className="bar" />
                                    <div><b>{q.title}</b><small>{q.code} · {q.type_name} · {q.requester}{q.info ? ` · ${q.info}` : ''}{q.amount != null ? ` · ${money(q.amount)}` : ''}</small><br /><small>Duyệt thay {q.delegator} theo {q.via}</small></div>
                                    <div style={{ textAlign: 'right', display: 'grid', gap: 6, justifyItems: 'end' }}>
                                        <span className={`dg-sla ${q.overdue ? 'over' : q.hours_left < 12 ? 'soon' : ''}`}>{q.overdue ? `Quá hạn ${Math.abs(Math.round(q.hours_left))}h` : `Còn ${Math.round(q.hours_left)}h`}</span>
                                        <Badge kind={pr[1] as any}>{pr[0]}</Badge>
                                        <a className="st-btn sm pri" href={`/bgh/dashboard/phe-duyet?id=${q.id}`}>Mở để duyệt</a>
                                    </div>
                                </div>);
                        })}
                    </Card>
                </>
            ) : (
                <Card icon="check" title="Lịch sử hồ sơ đã duyệt thay" desc="Các quyết định do người được ủy quyền thực hiện trong thời gian ủy quyền" flush>
                    {!h || h.items.length === 0 ? <Empty icon="clipboard" text="Chưa có hồ sơ nào được duyệt thay" /> : (
                        <div className="st-tw"><table className="st-table dg-tbl"><thead><tr><th>Hồ sơ</th><th>Quyết định</th><th>Người duyệt thay</th><th>Thay cho</th><th>Ủy quyền</th><th>Lúc</th></tr></thead><tbody>
                        {h.items.map((a: any) => { const t = ACTION[a.action] || [a.action, '']; return (
                            <tr key={a.id} className="click" onClick={() => { window.location.href = `/bgh/dashboard/phe-duyet?id=${a.request_id}`; }}>
                                <td><b>{a.title}</b><br /><small className="dg-note">{a.request_code} · {a.type_name}</small></td><td><Badge kind={t[1] as any}>{t[0]}</Badge></td><td>{a.actor_name}</td><td>{a.delegator_name}</td>
                                <td onClick={(e) => { e.stopPropagation(); openDetail(a.delegation_id); }}><span className="dg-code">{a.delegation_code}</span></td><td>{fmtDT(a.created_at)}</td></tr>); })}
                        </tbody></table></div>)}
                </Card>)}
        </>
    );
}