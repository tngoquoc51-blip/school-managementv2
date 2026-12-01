'use client';
import { useCallback, useEffect, useState } from 'react';
import { auditService, errMsg } from './auditService';
import { ago, fmtDT } from './constants';
import type { AlertRow, Paged, Severity, TabProps } from './types';
import { Badge, Empty, Field, Icon, Modal, Pager, SkelRows, useUI } from './ui';
import { SevDot } from './parts';

const ST = { open: { l: 'Chưa xử lý', t: 'bad' }, ack: { l: 'Đang xử lý', t: 'warn' }, resolved: { l: 'Đã đóng', t: 'ok' } } as const;

export default function AlertsTab({ meta, tick, refresh }: TabProps) {
    const { toast } = useUI();
    const [status, setStatus] = useState('open');
    const [scope, setScope] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState<{ counts: { open: number; ack: number; resolved: number }; list: Paged<AlertRow> } | null>(null);
    const [target, setTarget] = useState<AlertRow | null>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => { setData(null); auditService.alerts({ status, scope, page }).then(setData).catch((e) => toast('error', 'Không tải được cảnh báo', errMsg(e))); }, [status, scope, page]);
    useEffect(() => { load(); }, [load, tick]);

    const ack = async (a: AlertRow) => { try { const r = await auditService.ack(a.id); toast('success', r.message); refresh(); } catch (e) { toast('error', 'Thất bại', errMsg(e)); } };
    const resolve = async () => {
        if (!target) return; setBusy(true);
        try { const r = await auditService.resolve(target.id, note); toast('success', r.message); setTarget(null); setNote(''); refresh(); }
        catch (e) { toast('error', 'Không đóng được cảnh báo', errMsg(e)); } finally { setBusy(false); }
    };
    const c = data?.counts;

    return (
        <section className="au-card">
            <div className="au-card-h"><h3>Cảnh báo bảo mật & gian lận</h3>
                {meta.permissions.manage && <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={scope === 'all'} onChange={(e) => { setScope(e.target.checked ? 'all' : ''); setPage(1); }} />Toàn hệ thống</label>}
                <div className="au-tabs">{([['open', `Chưa xử lý${c ? ` (${c.open})` : ''}`], ['ack', `Đang xử lý${c ? ` (${c.ack})` : ''}`], ['resolved', 'Đã đóng'], ['', 'Tất cả']] as const).map(([v, l]) =>
                    <button key={v} className={status === v ? 'on' : ''} onClick={() => { setStatus(v); setPage(1); }}>{l}</button>)}</div></div>
            {!data ? <SkelRows n={4} /> : !data.list.data.length ? <Empty icon="ok" text="Không có cảnh báo nào ở mục này" /> : (
                <div className="au-list">
                    {data.list.data.map((a) => (
                        <div key={a.id} className="au-item" style={{ alignItems: 'flex-start' }}>
                            <SevDot s={(a.severity as Severity) ?? 'warning'} />
                            <div className="grow">
                                <b>{a.title}</b> <Badge tone={ST[a.status].t}>{ST[a.status].l}</Badge>
                                {a.rule_name && <small>Luật: {a.rule_name}</small>}
                                {a.detail && <p style={{ marginTop: 6 }}>{a.detail}</p>}
                                <small>{a.actor_label ? `${a.actor_label} · ` : ''}{a.ip ? `IP ${a.ip} · ` : ''}{fmtDT(a.created_at)} ({ago(a.created_at)})</small>
                                {a.ack_by && <small>Tiếp nhận bởi {a.ack_by} · {fmtDT(a.ack_at)}</small>}
                                {a.resolved_by && <small>Đóng bởi {a.resolved_by} · {a.resolve_note}</small>}
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                                {a.status === 'open' && <button className="au-btn sm" onClick={() => ack(a)}><Icon n="eye" />Tiếp nhận</button>}
                                {a.status !== 'resolved' && meta.permissions.manage && <button className="au-btn sm primary" onClick={() => { setTarget(a); setNote(''); }}>Đóng</button>}
                            </div>
                        </div>))}
                </div>)}
            {data && <Pager page={data.list.current_page} last={data.list.last_page} total={data.list.total} onPage={setPage} />}
            {target && <Modal title="Đóng cảnh báo" onClose={() => setTarget(null)} footer={<><button className="au-btn" onClick={() => setTarget(null)}>Hủy</button><button className="au-btn ok" disabled={note.trim().length < 3 || busy} onClick={resolve}>Đóng cảnh báo</button></>}>
                <div className="au-note info">{target.title}</div>
                <Field label="Kết luận xử lý *"><textarea className="au-textarea" value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} /></Field></Modal>}
        </section>
    );
}