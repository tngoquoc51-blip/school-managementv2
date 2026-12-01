'use client';

import { useEffect, useState } from 'react';
import { academicContact } from '@/services/academicContact';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Badge, Empty, Spinner } from '@/modules/admin/exams/ui';
import { downloadCsv } from '@/modules/admin/exams/lib';
import DetailDrawer from './DetailDrawer';
import { Av, CtModal, useNotify } from './ui';
import { STATUS, TOPICS, ago, errMsg, when } from './lib';
import type { CtCtx } from './lib';

const DEF = { status: 'open', topic: '', assigned: '', priority: false, starred: false, overdue: false, from: '', to: '', q: '', sort: 'smart' };

export default function InboxTab({ ctx }: { ctx: CtCtx }) {
    const notify = useNotify();
    const [f, setF] = useState<Record<string, any>>({ ...DEF, ...(ctx.filter || {}) });
    const [page, setPage] = useState(1);
    const [d, setD] = useState<any>(null);
    const [sel, setSel] = useState<number[]>([]);
    const [open, setOpen] = useState<number | null>(ctx.openId);
    const [bulk, setBulk] = useState({ action: 'status', value: 'working' });
    const [conf, setConf] = useState(false);
    const [busy, setBusy] = useState(false);
    const [tick, setTick] = useState(0);

    useEffect(() => { if (ctx.filter) { setF({ ...DEF, ...ctx.filter }); setPage(1); } }, [ctx.filter]);
    useEffect(() => { if (ctx.openId) setOpen(ctx.openId); }, [ctx.openId]);
    useEffect(() => { setPage(1); }, [f]);
    useEffect(() => {
        const t = setTimeout(() => {
            setD(null); setSel([]);
            academicContact.inbox({ ...f, page }).then((r) => setD(r.data)).catch((e) => { notify('err', 'Không tải được hộp thư', errMsg(e)); setD({ items: [], total: 0, page: 1, pages: 1, tabs: {} }); });
        }, f.q ? 280 : 0);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [f, page, tick, ctx.tick]);

    const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
    const changed = () => { setTick((t) => t + 1); ctx.bump(); };
    const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    const items: any[] = d?.items || [];
    const allOn = items.length > 0 && items.every((x) => sel.includes(x.id));

    const runBulk = async () => {
        setBusy(true);
        try {
            const r = await academicContact.bulk({ ids: sel, action: bulk.action, value: bulk.action === 'priority' ? bulk.value : bulk.value });
            notify('ok', r.message || 'Đã cập nhật'); setConf(false); changed();
        } catch (e) { notify('err', 'Không thực hiện được', errMsg(e)); }
        setBusy(false);
    };
    const exportCsv = async () => {
        try {
            const r = await academicContact.exportRows(f);
            downloadCsv('tin-nhan-lien-he.csv', [['Mã', 'Người gửi', 'Điện thoại', 'Email', 'Chủ đề', 'Nội dung', 'Trạng thái', 'Ưu tiên', 'Người phụ trách', 'Thời gian gửi', 'Trả lời lần đầu'],
                ...r.data.items.map((x: any) => [x.id, x.full_name, x.phone, x.email, x.topic, x.message, STATUS[x.status]?.label || x.status, x.priority ? 'Cao' : '', x.assigned_name || '', x.created_at, x.first_response_at])]);
            notify('ok', 'Đã xuất file Excel (CSV)', `${r.data.items.length} tin nhắn`);
        } catch (e) { notify('err', 'Không xuất được', errMsg(e)); }
    };

    const tabs: [string, string][] = [['open', 'Đang mở'], ['new', 'Mới'], ['working', 'Đang xử lý'], ['done', 'Đã trả lời'], ['spam', 'Spam'], ['', 'Tất cả']];
    const cnt = (k: string) => d?.tabs?.[k === '' ? 'all' : k];

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card">
                <div className="ex-bar-row">
                    <div className="ct-seg">{tabs.map(([k, l]) => <button key={k || 'all'} className={f.status === k ? 'on' : ''} onClick={() => set('status', k)}>{l}{cnt(k) != null ? ` (${cnt(k)})` : ''}</button>)}</div>
                    <div className="ex-grow" />
                    <input className="ex-in" style={{ minWidth: 240 }} placeholder="Tìm tên, số điện thoại, email, nội dung…" value={f.q} onChange={(e) => set('q', e.target.value)} />
                    <button className="ex-btn" onClick={exportCsv}><Icon name="download" size={15} />Xuất Excel</button>
                </div>
                <div className="ex-bar-row" style={{ marginTop: 12 }}>
                    <select className="ex-sel" value={f.topic} onChange={(e) => set('topic', e.target.value)}><option value="">Mọi chủ đề</option>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select>
                    <select className="ex-sel" value={f.assigned} onChange={(e) => set('assigned', e.target.value)}><option value="">Mọi người phụ trách</option><option value="me">Của tôi</option><option value="none">Chưa giao</option>{ctx.staff.map((s: any) => <option key={s.username} value={s.username}>{s.full_name}</option>)}</select>
                    <input type="date" className="ex-in" value={f.from} onChange={(e) => set('from', e.target.value)} /><input type="date" className="ex-in" value={f.to} onChange={(e) => set('to', e.target.value)} />
                    <select className="ex-sel" value={f.sort} onChange={(e) => set('sort', e.target.value)}><option value="smart">Ưu tiên thông minh</option><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select>
                    <label className="ex-check"><input type="checkbox" checked={f.priority} onChange={(e) => set('priority', e.target.checked)} />Ưu tiên cao</label>
                    <label className="ex-check"><input type="checkbox" checked={f.starred} onChange={(e) => set('starred', e.target.checked)} />Gắn sao</label>
                    <label className="ex-check"><input type="checkbox" checked={f.overdue} onChange={(e) => set('overdue', e.target.checked)} />Quá hạn</label>
                    <button className="ex-btn sm" onClick={() => setF({ ...DEF, status: '' })}>Xóa lọc</button>
                </div>
            </div>

            {!d ? <Spinner /> : items.length === 0 ? <div className="ex-card"><Empty icon="list" title="Không có tin nhắn phù hợp" text="Thử đổi bộ lọc hoặc xóa lọc để xem tất cả." /></div> : (
                <>
                    <div className="ex-tw"><table className="ex-t ct-tbl" style={{ minWidth: 900 }}><thead><tr><th style={{ width: 40 }}><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? [] : items.map((x) => x.id))} aria-label="Chọn tất cả" /></th><th>Người gửi</th><th>Chủ đề</th><th>Nội dung</th><th>Trạng thái</th><th>Phụ trách</th><th>Thời gian</th></tr></thead><tbody>
                    {items.map((m) => (
                        <tr key={m.id} className={sel.includes(m.id) ? 'sel' : ''} onClick={() => setOpen(m.id)}>
                            <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.includes(m.id)} onChange={() => toggle(m.id)} aria-label="Chọn" /></td>
                            <td><div className="ct-who"><Av name={m.full_name} size={38} /><div><b>{m.is_starred ? '★ ' : ''}{m.full_name}{m.priority ? <span className="ct-flag">Ưu tiên</span> : null}</b><small>{m.phone || m.email || '—'}</small></div></div></td>
                            <td><Badge tone="indigo">{m.topic}</Badge></td>
                            <td><div className="ct-snip">{m.message}</div>{m.notes > 0 && <small style={{ color: 'var(--ex-mut)' }}>{m.notes} ghi chú / trả lời</small>}</td>
                            <td><Badge tone={STATUS[m.status]?.tone || 'slate'}>{STATUS[m.status]?.label}</Badge>{m.overdue && <small className="ct-late" style={{ display: 'block' }}>Quá hạn</small>}</td>
                            <td>{m.assigned_name || <span style={{ color: 'var(--ex-mut)' }}>Chưa giao</span>}</td>
                            <td title={when(m.created_at)}>{ago(m.created_at)}</td>
                        </tr>))}
                    </tbody></table></div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', color: 'var(--ex-mut)' }}>
                        <span>{d.total} tin nhắn · Trang {d.page}/{d.pages}</span>
                        <button className="ex-btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><button className="ex-btn sm" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Sau</button>
                    </div>
                </>
            )}

            {sel.length > 0 && (
                <div className="ct-bulk">
                    <b>Đã chọn {sel.length}</b>
                    <select className="ex-sel" value={bulk.action} onChange={(e) => setBulk({ action: e.target.value, value: e.target.value === 'status' ? 'working' : e.target.value === 'priority' ? '1' : '' })}><option value="status">Đổi trạng thái</option><option value="assign">Giao người phụ trách</option><option value="priority">Đặt ưu tiên</option><option value="delete">Xóa</option></select>
                    {bulk.action === 'status' && <select className="ex-sel" value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>}
                    {bulk.action === 'assign' && <select className="ex-sel" value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })}><option value="">— Bỏ phân công —</option><option value="me">Giao cho tôi</option>{ctx.staff.map((s: any) => <option key={s.username} value={s.username}>{s.full_name}</option>)}</select>}
                    {bulk.action === 'priority' && <select className="ex-sel" value={bulk.value} onChange={(e) => setBulk({ ...bulk, value: e.target.value })}><option value="1">Ưu tiên cao</option><option value="0">Bình thường</option></select>}
                    <button className={`ex-btn ${bulk.action === 'delete' ? 'dng' : 'pri'}`} disabled={busy} onClick={() => (bulk.action === 'delete' ? setConf(true) : runBulk())}>Áp dụng</button>
                    <button className="ex-btn glass" onClick={() => setSel([])}>Bỏ chọn</button>
                </div>
            )}

            {open && <DetailDrawer id={open} ctx={ctx} onClose={() => setOpen(null)} onNav={setOpen} onChanged={changed} />}
            <CtModal open={conf} onClose={() => setConf(false)} title={`Xóa ${sel.length} tin nhắn?`} footer={<><button className="ex-btn" onClick={() => setConf(false)}>Không</button><button className="ex-btn dng" disabled={busy} onClick={runBulk}>{busy ? 'Đang xóa…' : 'Xóa vĩnh viễn'}</button></>}>
                <p>Các tin nhắn đã chọn và nhật ký xử lý của chúng sẽ bị xóa, không khôi phục được.</p>
            </CtModal>
        </div>
    );
}