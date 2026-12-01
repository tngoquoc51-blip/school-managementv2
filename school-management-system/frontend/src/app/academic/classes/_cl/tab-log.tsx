'use client';
// Tab "Nhật ký": toàn bộ thay đổi lớp (tạo/sửa, GVCN, chuyển lớp…), lọc theo loại, tìm, phân trang.
import React, { useEffect, useState } from 'react';
import { Card, Empty, ErrorBox, Ico, KIND_L, Loading, Pager, Pill, ago, cl, fmtDT, qs, useCl, useDebounced, useLoad, type Hist, type Page } from './lib';

export function TabLog() {
    const { tick, meta } = useCl(); const [q, setQ] = useState(''); const dq = useDebounced(q); const [kind, setKind] = useState(''); const [page, setPage] = useState(1);
    useEffect(() => setPage(1), [dq, kind]);
    const L = useLoad<Page<Hist>>(() => cl(`history${qs({ q: dq, kind, page, per: 20 })}`), [dq, kind, page, tick]);
    return (
        <Card title="Nhật ký thay đổi" icon="list" pad={false}>
            <div className="cl-filters" style={{ padding: '0 16px 12px' }}>
                <label className="cl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm nội dung, người thực hiện…" /></label>
                <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Loại"><option value="">Mọi loại</option>{Object.entries(meta.kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </div>
            {L.err && !L.data ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !L.data ? <Loading rows={5} /> : L.data.data.length === 0 ? <Empty title="Không có bản ghi" /> : (
                <><div className="cl-list">{L.data.data.map((h) => (<div key={h.id} className="cl-row static"><span className="rk"><Ico n={KIND_L[h.kind]?.i || 'file'} s={14} /></span><div><b>{h.summary}</b><small>{h.reason ? `Lý do: ${h.reason} · ` : ''}{h.actor || 'Hệ thống'} · {fmtDT(h.created_at)} ({ago(h.created_at)})</small></div><Pill c={KIND_L[h.kind]?.c || 'mute'}>{KIND_L[h.kind]?.t || h.kind}</Pill></div>))}</div>
                    <Pager page={L.data.meta.page} pages={L.data.meta.pages} total={L.data.meta.total} onPage={setPage} /></>)}
        </Card>
    );
}