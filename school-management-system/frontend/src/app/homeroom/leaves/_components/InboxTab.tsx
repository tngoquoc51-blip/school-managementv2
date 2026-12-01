'use client';
import { useEffect, useState } from 'react';
import { api, fmtDT, initials, LvError, Overview, QUICK_NO, QUICK_OK, range, Row, STATUS, Toast, TYPES, useGet } from '../_lib/lv';
import DetailDrawer from './DetailDrawer';
import CreateModal from './CreateModal';

export default function InboxTab({ ov, tick, reload, toast }: { ov: Overview; tick: number; reload: () => void; toast: Toast }) {
    const [status, setStatus] = useState(ov.counts.pending ? 'pending' : '');
    const [type, setType] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1);
    const [sel, setSel] = useState<number[]>([]);
    const [open, setOpen] = useState<number | null>(null);
    const [adding, setAdding] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dq, setDq] = useState('');
    useEffect(() => { const t = setTimeout(() => setDq(q), 250); return () => clearTimeout(t); }, [q]);
    useEffect(() => { setPage(1); setSel([]); }, [status, type, dq]);
    const { data, err, loading, reload: refetch } = useGet<{ items: Row[]; meta: any }>('', { status, type, q: dq, page, per: 15 }, tick);
    const rows = data?.items ?? [];
    const pendingIds = rows.filter((r) => r.status === 'pending').map((r) => r.id);
    const changed = () => { reload(); refetch(); setSel([]); };

    const bulk = async (decision: 'approve' | 'reject') => {
        let note: string | undefined;
        if (decision === 'reject') { const x = window.prompt('Lý do từ chối (gửi cho các học sinh được chọn):', QUICK_NO[0]); if (!x || !x.trim()) return; note = x.trim(); }
        else if (!confirm(`Duyệt ${sel.length} đơn đã chọn?`)) return; else note = QUICK_OK[0];
        setBusy(true);
        try { const r = await api<{ done: number; failed: { id: number; message: string }[] }>('bulk', { method: 'POST', body: { ids: sel, decision, note } }); toast(`${r.done} đơn đã xử lý${r.failed.length ? `, ${r.failed.length} đơn lỗi` : ''}.`, r.failed.length ? 'err' : 'ok', 'Xử lý hàng loạt'); changed(); }
        catch (e) { toast((e as LvError).message, 'err'); }
        setBusy(false);
    };
    const chips: [string, string, number][] = [['pending', 'Chờ duyệt', ov.counts.pending], ['approved', 'Đã duyệt', ov.counts.approved], ['rejected', 'Từ chối', ov.counts.rejected], ['cancelled', 'Đã hủy', ov.counts.cancelled], ['', 'Tất cả', ov.counts.total]];

    return (
        <>
            <div className="lv-bar">
                <div className="lv-chips">{chips.map(([k, l, n]) => <button key={k || 'all'} className={`lv-chip ${status === k ? 'on' : ''}`} onClick={() => setStatus(k)}>{l}<i>{n}</i></button>)}</div>
                <span className="lv-grow" />
                <input className="lv-in" style={{ minWidth: 220 }} placeholder="Tìm tên, mã hoặc lý do…" value={q} onChange={(e) => setQ(e.target.value)} />
                <select className="lv-sel" value={type} onChange={(e) => setType(e.target.value)}><option value="">Mọi loại nghỉ</option>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <button className="lv-btn pri" onClick={() => setAdding(true)}>＋ Lập đơn thay phụ huynh</button>
            </div>
            {sel.length > 0 && (
                <div className="lv-note" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><b>{sel.length} đơn được chọn</b><span className="lv-grow" />
                    <button className="lv-btn ok sm" disabled={busy} onClick={() => bulk('approve')}>Duyệt đã chọn</button><button className="lv-btn bad sm" disabled={busy} onClick={() => bulk('reject')}>Từ chối đã chọn</button><button className="lv-btn sm" onClick={() => setSel([])}>Bỏ chọn</button></div>)}
            {err && <div className="lv-note b">{err}</div>}
            <div className="lv-tbl"><table>
                <thead><tr><th style={{ width: 36 }}><input type="checkbox" aria-label="Chọn tất cả đơn chờ duyệt" checked={pendingIds.length > 0 && pendingIds.every((i) => sel.includes(i))} onChange={(e) => setSel(e.target.checked ? pendingIds : [])} onClick={(e) => e.stopPropagation()} /></th><th>Học sinh</th><th>Thời gian nghỉ</th><th>Loại</th><th>Lý do</th><th>Gửi lúc</th><th>Trạng thái</th></tr></thead>
                <tbody>{rows.map((r) => (
                    <tr key={r.id} onClick={() => setOpen(r.id)}>
                        <td onClick={(e) => e.stopPropagation()}>{r.status === 'pending' && <input type="checkbox" checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id))} />}</td>
                        <td><span className="lv-av">{initials(r.full_name)}</span><b>{r.full_name}</b><small style={{ display: 'block', color: '#64748b', marginLeft: 44 }}>{r.code}</small></td>
                        <td>{range(r.from_date, r.to_date)}<small style={{ display: 'block', color: '#64748b' }}>{r.days} ngày</small></td>
                        <td>{r.type_label}</td><td style={{ maxWidth: 260, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.reason}>{r.reason}</td>
                        <td>{fmtDT(r.created_at)}{r.overdue && <small style={{ display: 'block', color: '#dc2626', fontWeight: 700 }}>Quá {r.age_days} ngày</small>}</td>
                        <td><span className={`lv-pill ${STATUS[r.status].tone}`}>{STATUS[r.status].label}</span></td>
                    </tr>))}</tbody></table>
                {!loading && !rows.length && <div className="lv-empty">{status === 'pending' ? 'Không có đơn nào đang chờ duyệt. 🎉' : 'Không có đơn phù hợp.'}</div>}{loading && !rows.length && <div className="lv-empty">Đang tải…</div>}
            </div>
            {data && data.meta.pages > 1 && <div className="lv-bar" style={{ justifyContent: 'center', marginTop: 14 }}><button className="lv-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button><span>Trang {data.meta.page}/{data.meta.pages} · {data.meta.total} đơn</span><button className="lv-btn" disabled={page >= data.meta.pages} onClick={() => setPage(page + 1)}>Sau ›</button></div>}
            {open && <DetailDrawer id={open} onClose={() => setOpen(null)} onChanged={changed} toast={toast} />}
            {adding && <CreateModal onClose={() => setAdding(false)} onDone={changed} toast={toast} />}
        </>
    );
}