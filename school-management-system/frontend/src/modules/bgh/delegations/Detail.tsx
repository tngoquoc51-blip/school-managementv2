'use client';

import { useEffect, useState } from 'react';
import { Badge, Btn, Empty, Icon, Skeleton, useConfirm, useToast } from '../../admin/settings/ui';
import { ACTION, dgApi, errMsg, fmtD, fmtDT, LOG_ACTION, money, ROLE } from './api';
import { Dialog, Flow, Progress, StateBadge } from './shared';
import { ExtendDialog, RevokeDialog } from './ActionDialogs';

export default function Detail({ id, meta, onClose, onChanged, onEdit }: { id: number; meta: any; onClose: () => void; onChanged: () => void; onEdit: (d: any) => void }) {
    const toast = useToast(); const confirm = useConfirm();
    const [data, setData] = useState<any>(null); const [err, setErr] = useState<string | null>(null);
    const [sub, setSub] = useState<'revoke' | 'extend' | null>(null);
    const load = () => dgApi.show(id).then(setData).catch((e) => setErr(errMsg(e)));
    useEffect(() => { load(); }, [id]); // eslint-disable-line
    const d = data?.item;
    const live = d && (d.state === 'active' || d.state === 'scheduled');
    const nm = (c: string) => meta.types.find((t: any) => t.code === c)?.name || c;

    const del = async () => {
        if (!(await confirm({ title: 'Xóa ủy quyền chưa hiệu lực?', text: 'Ủy quyền chưa bắt đầu sẽ bị xóa khỏi hệ thống. Thao tác vẫn được ghi vào nhật ký.', okText: 'Xóa', danger: true }))) return;
        dgApi.remove(id).then(() => { toast('ok', 'Đã xóa ủy quyền'); onChanged(); onClose(); }).catch((e) => toast('err', 'Không xóa được', errMsg(e)));
    };

    return (
        <>
            <Dialog wide title={d ? `Ủy quyền ${d.code || '#' + d.id}` : 'Chi tiết ủy quyền'} sub={d ? `Tạo bởi ${d.created_by_name || '—'} · ${fmtDT(d.created_at)}` : undefined} onClose={onClose}
                    footer={d && d.can_manage ? (
                        <>
                            {d.state === 'scheduled' && d.acts === 0 && <Btn kind="danger" icon="trash" onClick={del}>Xóa</Btn>}
                            {live && <Btn icon="edit" onClick={() => onEdit(d)}>Sửa</Btn>}
                            {live && <Btn icon="calendar" onClick={() => setSub('extend')}>Gia hạn</Btn>}
                            {live && <Btn kind="danger" icon="undo" onClick={() => setSub('revoke')}>Thu hồi</Btn>}
                            {!live && <Btn icon="plus" onClick={() => onEdit({ ...d, id: undefined, duplicate: true })}>Tạo lại từ ủy quyền này</Btn>}
                        </>) : undefined}>
                {err && <div className="st-alert bad"><Icon name="alert" /> {err}</div>}
                {!data && !err && <Skeleton rows={3} />}
                {d && (
                    <>
                        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                            <Flow a={d} b={d} />
                            <div style={{ textAlign: 'right' }}><StateBadge state={d.state} />{d.state === 'active' && <div className="dg-note" style={{ marginTop: 4 }}>còn {Math.max(0, d.days_left)} ngày</div>}<Progress d={d} /></div>
                        </div>
                        <div className="dg-grid2" style={{ marginBottom: 0 }}>
                            <div className="dg-sec">
                                <h4><Icon name="calendar" size={15} /> Thông tin</h4>
                                <dl className="dg-kv">
                                    <dt>Thời hạn</dt><dd>{fmtD(d.from_date)} – {fmtD(d.to_date)} ({d.days_total} ngày)</dd>
                                    <dt>Lý do</dt><dd>{d.reason_label || '—'}{d.note ? ` — ${d.note}` : ''}</dd>
                                    <dt>Phạm vi</dt><dd>{d.scope_mode === 'all' ? 'Toàn bộ phê duyệt' : <span className="dg-chips">{d.scopes.map((c: string) => <span key={c} className="dg-chip">{nm(c)}</span>)}</span>}</dd>
                                    <dt>Hạn mức</dt><dd>{money(d.amount_limit)}</dd>
                                    <dt>Báo cáo khi hết hạn</dt><dd>{d.require_report ? 'Có, bên nhận báo cáo lại' : 'Không yêu cầu'}</dd>
                                    <dt>Đã gia hạn</dt><dd>{d.extended_count} lần</dd>
                                    <dt>Hồ sơ đã duyệt thay</dt><dd>{d.acts}</dd>
                                    {d.state === 'revoked' && (<><dt>Thu hồi</dt><dd>{fmtDT(d.revoked_at)} bởi {d.revoked_by || '—'}<br /><span className="dg-note">{d.revoke_reason}</span></dd></>)}
                                </dl>
                            </div>
                            <div className="dg-sec">
                                <h4><Icon name="file" size={15} /> Lịch sử thao tác</h4>
                                {data.logs.length === 0 ? <div className="dg-note">Chưa có thao tác</div> : (
                                    <ul className="dg-tl">{data.logs.map((l: any) => { const a = LOG_ACTION[l.action] || [l.action, '']; return <li key={l.id} className={a[1] === 'bad' ? 'bad' : a[1] === 'ok' ? 'ok' : ''}><b>{a[0]}</b> · {l.actor_name}<small>{l.detail}<br />{fmtDT(l.created_at)}</small></li>; })}</ul>)}
                            </div>
                        </div>
                        <div className="dg-sec">
                            <h4><Icon name="check" size={15} /> Hồ sơ đã được duyệt thay ({data.acts.length})</h4>
                            {data.acts.length === 0 ? <Empty icon="clipboard" text="Chưa có hồ sơ nào được xử lý trong thời gian ủy quyền" /> : (
                                <div className="st-tw"><table className="st-table dg-tbl"><thead><tr><th>Hồ sơ</th><th>Loại</th><th>Quyết định</th><th>Thời gian</th></tr></thead><tbody>
                                {data.acts.map((a: any) => { const t = ACTION[a.action] || [a.action, '']; return (
                                    <tr key={a.id} className="click" onClick={() => { window.location.href = `/bgh/dashboard/phe-duyet?id=${a.request_id}`; }}>
                                        <td><b>{a.title}</b><br /><small className="dg-note">{a.code}</small></td><td>{a.type_name}</td><td><Badge kind={t[1] as any}>{t[0]}</Badge></td><td>{fmtDT(a.created_at)}</td></tr>); })}
                                </tbody></table></div>)}
                        </div>
                    </>)}
            </Dialog>
            {sub === 'revoke' && d && <RevokeDialog d={d} onClose={() => setSub(null)} onDone={() => { setSub(null); onChanged(); load(); }} />}
            {sub === 'extend' && d && <ExtendDialog d={d} max={meta.settings.max_days} onClose={() => setSub(null)} onDone={() => { setSub(null); onChanged(); load(); }} />}
        </>
    );
}