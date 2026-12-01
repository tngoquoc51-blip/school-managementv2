'use client';

import { useEffect, useState } from 'react';
import { Btn, Card, Empty, Icon, Skeleton, useToast } from '../../admin/settings/ui';
import { dgApi, errMsg, fmtD, money, nf, PageProps, ROLE, useData } from './api';
import { Flow, Progress, Scope, StateBadge } from './shared';
import { ExtendDialog, RevokeDialog } from './ActionDialogs';

const SEG: [string, string][] = [['', 'Tất cả'], ['active', 'Đang hiệu lực'], ['scheduled', 'Sắp hiệu lực'], ['expired', 'Đã hết hạn'], ['revoked', 'Đã thu hồi']];

export default function List({ meta, tick, refresh, openDetail, openForm, focus }: PageProps) {
    const toast = useToast();
    const [f, setF] = useState<any>({ status: focus?.status || '', q: '', mine: '', page: 1, sort: 'created', dir: 'desc' });
    const [q, setQ] = useState('');
    const [act, setAct] = useState<{ kind: 'revoke' | 'extend'; d: any } | null>(null);
    useEffect(() => { const t = setTimeout(() => setF((x: any) => ({ ...x, q, page: 1 })), 300); return () => clearTimeout(t); }, [q]);
    const { data: d, loading, err } = useData(() => dgApi.list({ ...f, per: 12 }), [JSON.stringify(f), tick]);
    const by = d?.by_state || {};
    const mine = meta.me.id;
    const set = (p: any) => setF((x: any) => ({ ...x, ...p, page: p.page ?? 1 }));
    const canManage = (x: any) => meta.me.is_manager || (mine && x.delegator_id === mine);

    return (
        <>
            <Card icon="clipboard" title="Danh sách ủy quyền" desc={`${nf(d?.total ?? 0)} ủy quyền theo bộ lọc hiện tại`} flush
                  actions={<><Btn icon="download" className="sm" onClick={() => dgApi.download({ ...f }, 'uy-quyen-phe-duyet.csv').catch((e) => toast('err', 'Không xuất được', errMsg(e)))}>Xuất CSV</Btn>{meta.me.can_create && <Btn kind="pri" icon="plus" className="sm" onClick={() => openForm({})}>Tạo ủy quyền</Btn>}</>}>
                <div className="dg-bar">
                    <div className="dg-seg">{SEG.map(([k, l]) => <button key={k} className={f.status === k ? 'on' : ''} onClick={() => set({ status: k })}>{l}{k && by[k] != null && <em>{by[k]}</em>}</button>)}</div>
                    <input className="st-in grow" placeholder="Tìm theo tên, mã UQ-…, lý do" value={q} onChange={(e) => setQ(e.target.value)} />
                    {mine && <select className="st-in" value={f.mine} onChange={(e) => set({ mine: e.target.value })}><option value="">Tất cả ủy quyền</option><option value="out">Tôi ủy quyền</option><option value="in">Tôi được nhận</option></select>}
                    <select className="st-in" value={`${f.sort}:${f.dir}`} onChange={(e) => { const [s, dd] = e.target.value.split(':'); set({ sort: s, dir: dd, page: f.page }); }}>
                        <option value="created:desc">Mới tạo nhất</option><option value="from_date:desc">Bắt đầu gần nhất</option><option value="to_date:asc">Sắp hết hạn trước</option>
                    </select>
                </div>
                {err ? <div className="st-alert bad" style={{ margin: 14 }}><Icon name="alert" /> {err}</div> : loading && !d ? <div style={{ padding: 14 }}><Skeleton rows={3} /></div> : d.items.length === 0 ? (
                    <Empty icon="shield" text={f.q || f.status ? 'Không có ủy quyền nào khớp bộ lọc' : 'Chưa có ủy quyền nào. Bấm “Tạo ủy quyền” để bắt đầu.'} />
                ) : (
                    <div className="st-tw"><table className="st-table dg-tbl">
                        <thead><tr><th>Mã</th><th>Ủy quyền</th><th>Phạm vi</th><th>Thời hạn</th><th>Trạng thái</th><th /></tr></thead>
                        <tbody>{d.items.map((x: any) => (
                            <tr key={x.id} className="click" onClick={() => openDetail(x.id)}>
                                <td><span className="dg-code">{x.code || `#${x.id}`}</span></td>
                                <td><Flow a={x} b={x} />{x.note && <div className="dg-note" style={{ marginTop: 4, maxWidth: 360 }}>{x.note}</div>}</td>
                                <td><Scope d={x} types={meta.types} />{x.amount_limit != null && <div style={{ marginTop: 4 }}><span className="dg-chip lim">Hạn mức {money(x.amount_limit)}</span></div>}</td>
                                <td className="dg-date"><b>{fmtD(x.from_date)} – {fmtD(x.to_date)}</b><small>{x.days_total} ngày{x.state === 'active' ? ` · còn ${Math.max(0, x.days_left)}` : ''}{x.acts ? ` · ${x.acts} hồ sơ` : ''}</small><Progress d={x} /></td>
                                <td><StateBadge state={x.state} /></td>
                                <td onClick={(e) => e.stopPropagation()}><div className="dg-acts-btn">
                                    {canManage(x) && (x.state === 'active' || x.state === 'scheduled') && <>
                                        <Btn className="sm" icon="edit" title="Sửa" onClick={() => openForm(x)} />
                                        <Btn className="sm" icon="calendar" title="Gia hạn" onClick={() => setAct({ kind: 'extend', d: x })} />
                                        <Btn className="sm" kind="danger" icon="undo" title="Thu hồi" onClick={() => setAct({ kind: 'revoke', d: x })} /></>}
                                </div></td>
                            </tr>))}</tbody></table></div>)}
                {d && d.pages > 1 && (
                    <div className="st-pager"><span>Trang {d.page}/{d.pages} · {nf(d.total)} ủy quyền</span>
                        <div style={{ display: 'flex', gap: 6 }}><Btn className="sm" disabled={d.page <= 1} onClick={() => set({ page: d.page - 1 })}>‹ Trước</Btn><Btn className="sm" disabled={d.page >= d.pages} onClick={() => set({ page: d.page + 1 })}>Sau ›</Btn></div></div>)}
            </Card>
            {act?.kind === 'revoke' && <RevokeDialog d={act.d} onClose={() => setAct(null)} onDone={() => { setAct(null); refresh(); }} />}
            {act?.kind === 'extend' && <ExtendDialog d={act.d} max={meta.settings.max_days} onClose={() => setAct(null)} onDone={() => { setAct(null); refresh(); }} />}
        </>
    );
}