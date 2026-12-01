'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { gv, useDx, n0, dmy, ago, hours, PRIORITY } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, Drawer, Empty, ErrorBox, Head, Kpi, PageSkeleton, Pill, Tabs } from '../_ui/kit';

const ST: Record<string, [string, 'ok' | 'bad' | 'warn' | 'gray']> = { approved: ['Đã duyệt', 'ok'], rejected: ['Từ chối', 'bad'], returned: ['Đã trả lại', 'warn'], pending: ['Chờ duyệt', 'warn'], cancelled: ['Đã hủy', 'gray'] };
const ACT: Record<string, string> = { create: 'Tạo yêu cầu', approve: 'Duyệt', reject: 'Từ chối', return: 'Trả lại', comment: 'Ghi chú', forward: 'Chuyển cấp trên', sync: 'Đồng bộ' };

function Detail({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
    const { toast } = useDash();
    const { data, error, loading, reload } = useDx<any>(`approvals/${id}`, {});
    const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
    const decide = async (action: 'approve' | 'reject' | 'return') => {
        if (action !== 'approve' && note.trim().length < 5) { toast('Hãy nhập lý do (ít nhất 5 ký tự).', 'err'); return; }
        setBusy(true);
        try { const r = await gv<any>(`approvals/${id}/decide`, { action, note: note.trim() }); toast(r.message || 'Đã xử lý'); onDone(); onClose(); }
        catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
    };
    if (loading && !data) return <PageSkeleton rows={1} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const r = data.request, pending = r.status === 'pending';
    return (
        <div>
            <div className="dx-prof-h"><div style={{ flex: 1 }}><p>{r.code} · {r.type_name}</p><h2>{r.title}</h2>
                <div className="dx-flags" style={{ marginTop: 8 }}><Pill tone={PRIORITY[r.priority]?.[1] as any}>{PRIORITY[r.priority]?.[0] || r.priority}</Pill><Pill tone={ST[r.status]?.[1]}>{ST[r.status]?.[0] || r.status}</Pill>{r.sla && <span className={`dx-sla ${r.sla.state}`}>{hours(r.sla.hours)}</span>}</div></div></div>
            <div className="dx-grid dx-g-2">
                <Card title="Người gửi"><dl className="dx-kv"><dt>Họ tên</dt><dd>{r.requester_name}</dd><dt>Thông tin</dt><dd>{r.requester_info || '—'}</dd><dt>Ngày gửi</dt><dd>{dmy(r.created_at)}</dd><dt>Hạn xử lý</dt><dd>{dmy(r.due_at)}</dd><dt>Cấp duyệt</dt><dd>{r.current_level === 'principal' ? 'Hiệu trưởng' : 'Phó hiệu trưởng'}</dd>{r.amount ? <><dt>Số tiền</dt><dd>{n0(r.amount)} đ</dd></> : null}</dl></Card>
                <Card title="Nội dung"><p style={{ fontSize: 13.5, marginBottom: 8 }}>{r.description || '—'}</p><dl className="dx-kv">{r.payload_rows.map((p: any, i: number) => <React.Fragment key={i}><dt>{p.label}</dt><dd>{p.value}</dd></React.Fragment>)}</dl></Card>
            </div>
            <div style={{ height: 16 }} />
            <Card title="Lịch sử xử lý" flush><ul className="dx-ev">{data.events.map((e: any, i: number) => <li key={i}><span className={`bar ${e.action === 'reject' ? 'bad' : e.action === 'approve' ? 'ok' : ''}`} /><div><b>{ACT[e.action] || e.action} · {e.actor_name || 'Hệ thống'}</b>{e.note && <span className="d">{e.note}</span>}</div><time>{ago(e.created_at)}</time></li>)}</ul></Card>
            {pending ? (
                <div className="dx-decide">
                    <textarea className="dx-in" rows={2} placeholder="Ghi chú / lý do (bắt buộc khi từ chối hoặc trả lại)…" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
                    <div className="row"><button className="dx-btn" disabled={busy} onClick={() => decide('approve')}>✓ Duyệt</button><button className="dx-btn ghost" disabled={busy} onClick={() => decide('return')}>Trả lại bổ sung</button><button className="dx-btn danger" disabled={busy} onClick={() => decide('reject')}>Từ chối</button></div>
                </div>
            ) : <div className="dx-note info" style={{ marginTop: 14 }}><span>ℹ</span><span>Đã {ST[r.status]?.[0]?.toLowerCase()} bởi <b>{r.decided_by_name || '—'}</b> lúc {dmy(r.decided_at)}{r.decision_note ? ` — ${r.decision_note}` : ''}</span></div>}
        </div>
    );
}

function Inner() {
    const { q, toast } = useDash(); const router = useRouter(); const sp = useSearchParams();
    const [tab, setTab] = useState<'pending' | 'done'>('pending');
    const [f, setF] = useState({ type: '', priority: '', sla: sp.get('sla') || '', q: '' });
    const [open, setOpen] = useState<number | null>(sp.get('id') ? Number(sp.get('id')) : null);
    const [sel, setSel] = useState<number[]>([]); const [busy, setBusy] = useState(false);
    const { data, error, loading, reload, refresh } = useDx<any>('approvals', { ...q, tab, ...f });
    useEffect(() => { setSel([]); }, [tab, f.type, f.priority, f.sla, f.q]);
    const items: any[] = data?.items || [];
    const all = useMemo(() => items.length > 0 && sel.length === items.length, [items, sel]);
    const bulk = async () => {
        if (!sel.length || !confirm(`Duyệt ${sel.length} yêu cầu đã chọn?`)) return;
        setBusy(true);
        try { const r = await gv<any>('approvals/bulk', { ids: sel, action: 'approve' }); toast(r.message || 'Đã xử lý'); setSel([]); await refresh(true, true); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
    };
    if (loading && !data) return <PageSkeleton rows={1} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    return (
        <>
            <Head title="Phê duyệt" desc="Mọi yêu cầu chờ Ban giám hiệu quyết định, kèm thời hạn xử lý (SLA). Bấm vào một dòng để xem chi tiết và duyệt ngay."
                  right={<><button className="dx-btn ghost" onClick={() => router.push('/bgh/approvals')}>Trung tâm phê duyệt đầy đủ</button>{sel.length > 0 && <button className="dx-btn" disabled={busy} onClick={bulk}>Duyệt {sel.length} đã chọn</button>}</>} />
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
                <Kpi label="Chờ phê duyệt" value={data.counts.pending || 0} note="Tất cả loại" /><Kpi label="Quá hạn" value={data.sla.overdue} note="Vượt thời hạn cam kết" tone={data.sla.overdue ? 'bad' : 'ok'} />
                <Kpi label="Sắp hết hạn" value={data.sla.soon} note="Còn dưới 24 giờ" tone={data.sla.soon ? 'warn' : 'ok'} /><Kpi label="Đã xử lý 30 ngày" value={data.decided_30d} note={`${data.approved_30d} được duyệt`} tone="ok" />
            </div>
            <div className="dx-grid dx-g-4" style={{ marginBottom: 16 }}>{data.types.map((t: any) => (
                <button key={t.code} className="dx-card" style={{ padding: '12px 14px', textAlign: 'left', border: f.type === t.code ? '1px solid var(--dx-azure)' : undefined, cursor: 'pointer' }} onClick={() => setF((o) => ({ ...o, type: o.type === t.code ? '' : t.code }))}>
                    <b style={{ fontSize: 13 }}>{t.name}</b><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}><span className="dx-muted" style={{ fontSize: 12 }}>Hạn {t.sla_hours} giờ · {t.approver_role === 'principal' ? 'Hiệu trưởng' : 'Phó HT'}</span><span style={{ fontFamily: 'var(--font-serif), serif', fontSize: 22, fontWeight: 600 }}>{t.pending}</span></div></button>))}</div>
            <div className="dx-filters">
                <Tabs value={tab} onChange={setTab} items={[{ id: 'pending', label: 'Chờ duyệt', badge: data.counts.pending || undefined }, { id: 'done', label: 'Đã xử lý' }]} />
                <input className="dx-in" placeholder="Tìm tiêu đề, người gửi, mã…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
                <select className="dx-sel" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}><option value="">Mọi mức ưu tiên</option><option value="urgent">Khẩn</option><option value="high">Ưu tiên</option><option value="normal">Bình thường</option></select>
                {tab === 'pending' && <select className="dx-sel" value={f.sla} onChange={(e) => setF({ ...f, sla: e.target.value })}><option value="">Mọi hạn xử lý</option><option value="overdue">Quá hạn</option><option value="soon">Sắp hết hạn</option><option value="ok">Còn hạn</option></select>}
            </div>
            <Card flush>
                {items.length === 0 ? <Empty>Không có yêu cầu nào phù hợp.</Empty> : (
                    <div className="dx-tbl-wrap"><table className="dx-tbl"><thead><tr>{tab === 'pending' && <th style={{ width: 32 }}><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : items.map((i) => i.id))} aria-label="Chọn tất cả" /></th>}<th>Yêu cầu</th><th>Loại</th><th>Người gửi</th><th>{tab === 'pending' ? 'Hạn xử lý' : 'Kết quả'}</th><th>Mức</th></tr></thead>
                        <tbody>{items.map((a) => (
                            <tr key={a.id} className="click" onClick={() => setOpen(a.id)}>
                                {tab === 'pending' && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(a.id)} onChange={() => setSel((s) => (s.includes(a.id) ? s.filter((x) => x !== a.id) : [...s, a.id]))} aria-label={`Chọn ${a.code}`} /></td>}
                                <td><b>{a.title}</b><br /><small className="dx-muted">{a.code}</small></td><td>{a.type_name}</td><td>{a.requester_name}<br /><small className="dx-muted">{a.requester_info}</small></td>
                                <td>{a.sla ? <span className={`dx-sla ${a.sla.state}`}>{hours(a.sla.hours)}</span> : <><Pill tone={ST[a.status]?.[1]}>{ST[a.status]?.[0] || a.status}</Pill><br /><small className="dx-muted">{a.decided_by_name} · {ago(a.decided_at)}</small></>}</td>
                                <td><Pill tone={PRIORITY[a.priority]?.[1] as any}>{PRIORITY[a.priority]?.[0] || a.priority}</Pill></td></tr>))}</tbody></table></div>
                )}
            </Card>
            <Drawer open={open !== null} onClose={() => setOpen(null)} title="Chi tiết yêu cầu" wide>{open !== null && <Detail id={open} onClose={() => setOpen(null)} onDone={() => refresh(true, true)} />}</Drawer>
        </>
    );
}
export default function Approvals() { return <Suspense fallback={<PageSkeleton rows={1} />}><Inner /></Suspense>; }