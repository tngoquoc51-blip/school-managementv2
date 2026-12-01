'use client';
// Tab "Văn bản đến" và "Văn bản đi & nội bộ": bộ lọc, tìm kiếm, sắp xếp, phân trang, gắn sao, xuất CSV.
import React, { useEffect, useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Ico, Loading, Pager, Seg, dc, downloadCsv, fmtD, qs, useDebounced, useDc, useLoad, type Doc, type Page } from './lib';
import { DocRow } from './drawer';

export function TabList({ dir, init }: { dir: 'in' | 'out'; init: Record<string, string> }) {
    const { meta, year, tick, openDoc, openForm, toast } = useDc();
    const [sub, setSub] = useState<string>(dir === 'out' ? init.sub || 'all' : 'all');
    const [status, setStatus] = useState(init.status || ''); const [cat, setCat] = useState(init.category_id || ''); const [ag, setAg] = useState(init.agency_id || '');
    const [urg, setUrg] = useState(init.urgency || ''); const [q, setQ] = useState(init.q || ''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
    const [od, setOd] = useState(init.overdue === '1'); const [nr, setNr] = useState(false); const [stv, setStv] = useState(false); const [cf, setCf] = useState(false);
    const [sort, setSort] = useState('new'); const [page, setPage] = useState(1); const [more, setMore] = useState(false);
    const dq = useDebounced(q);
    useEffect(() => { setPage(1); }, [sub, status, cat, ag, urg, dq, from, to, od, nr, stv, cf, sort, year]);
    const direction = dir === 'in' ? 'in' : sub === 'internal' ? 'internal' : sub === 'out' ? 'out' : 'out_all';
    const L = useLoad<Page<Doc>>(() => dc<Page<Doc>>(`${qs({ year, direction: direction === 'out_all' ? 'out' : direction, status, category_id: cat, agency_id: ag, urgency: urg, q: dq, from, to, overdue: od, need_reply: nr, starred: stv, confidential: cf, sort, per: 15, page })}`), [year, direction, status, cat, ag, urg, dq, from, to, od, nr, stv, cf, sort, page, tick]);
    const r = L.data;
    const reset = () => { setStatus(''); setCat(''); setAg(''); setUrg(''); setQ(''); setFrom(''); setTo(''); setOd(false); setNr(false); setStv(false); setCf(false); setSort('new'); };
    const stOpts = Object.entries(meta.status).filter(([k]) => (dir === 'in' ? ['received', 'assigned', 'processing', 'done', 'archived', 'cancelled'] : ['draft', 'pending', 'approved', 'rejected', 'issued', 'recalled', 'archived', 'cancelled']).includes(k));
    const exportCsv = async () => {
        try { const a = await dc<Page<Doc>>(`${qs({ year, direction: direction === 'out_all' ? 'out' : direction, status, category_id: cat, agency_id: ag, urgency: urg, q: dq, from, to, overdue: od, need_reply: nr, starred: stv, confidential: cf, sort, per: 500, page: 1 })}`);
            downloadCsv(`cong-van-${dir === 'in' ? 'den' : 'di'}-${year}.csv`, ['Số', 'Số, ký hiệu', 'Trích yếu', 'Loại', dir === 'in' ? 'Cơ quan gửi' : 'Nơi nhận', 'Ngày VB', dir === 'in' ? 'Ngày đến' : 'Ngày phát hành', 'Hạn xử lý', 'Mức khẩn', 'Trạng thái'], a.data.map((d) => [d.number, d.symbol, d.title, d.cat_name, d.agency_name, d.doc_date, dir === 'in' ? d.received_date : d.issued_date, d.deadline, d.urgency, d.status_label])); toast(`Đã xuất ${a.data.length} văn bản.`); } catch (e: any) { toast(e.message, 'err'); }
    };
    const flag = (on: boolean, set: (b: boolean) => void, t: string) => <button type="button" className={`dc-chip ${on ? 'on' : ''}`} onClick={() => set(!on)}>{t}</button>;
    return (
        <div className="dc-stack-y">
            <Card pad>
                <div className="dc-subtabs" style={{ marginBottom: 12 }}>
                    {dir === 'out' ? <Seg value={sub as any} onChange={setSub} options={[{ v: 'all', t: 'Tất cả' }, { v: 'out', t: 'Văn bản đi' }, { v: 'internal', t: 'Nội bộ' }]} /> : <span style={{ fontWeight: 700 }}>Sổ công văn đến năm {year}</span>}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Btn icon="csv" onClick={exportCsv}>Xuất CSV</Btn>
                        {dir === 'in' ? <Btn kind="primary" icon="plus" onClick={() => openForm('in')}>Vào sổ văn bản đến</Btn> : <><Btn icon="plus" onClick={() => openForm('internal')}>Văn bản nội bộ</Btn><Btn kind="primary" icon="edit" onClick={() => openForm('out')}>Soạn văn bản đi</Btn></>}
                    </div>
                </div>
                <div className="dc-filters">
                    <label className="dc-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm số, ký hiệu, trích yếu, cơ quan, từ khóa…" /></label>
                    <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Trạng thái"><option value="">Mọi trạng thái</option><option value="open">{dir === 'in' ? 'Đang xử lý' : 'Chưa phát hành'}</option><option value="closed">Đã đóng</option>{stOpts.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Loại"><option value="">Mọi loại văn bản</option>{meta.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                    <select value={urg} onChange={(e) => setUrg(e.target.value)} aria-label="Mức khẩn"><option value="">Mọi mức khẩn</option><option value="urgent">Khẩn</option><option value="flash">Hỏa tốc</option></select>
                    <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sắp xếp"><option value="new">Mới nhất</option><option value="number">Theo số</option><option value="deadline">Theo hạn xử lý</option><option value="urgency">Theo mức khẩn</option><option value="updated">Mới cập nhật</option></select>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
                    {dir === 'in' && flag(od, setOd, 'Quá hạn')}{dir === 'in' && flag(nr, setNr, 'Cần trả lời')}{flag(stv, setStv, '★ Đánh dấu')}{flag(cf, setCf, 'Mật')}
                    <button type="button" className="dc-chip" onClick={() => setMore(!more)}>{more ? 'Ẩn bộ lọc' : 'Lọc thêm'}</button>
                    <button type="button" className="dc-chip" onClick={reset}>Xóa lọc</button>
                </div>
                {more && <div className="dc-filters more"><select value={ag} onChange={(e) => setAg(e.target.value)} aria-label="Cơ quan"><option value="">Mọi cơ quan</option>{meta.agencies.map((a) => <option key={a.id} value={a.id}>{a.short_name || a.name}</option>)}</select><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Từ ngày" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Đến ngày" /></div>}
            </Card>
            <Card pad={false}>
                {L.err && !r ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !r ? <Loading rows={6} /> : r.data.length === 0 ? <Empty icon="file" title="Không có văn bản phù hợp" hint="Thử bỏ bớt bộ lọc hoặc đổi năm." /> : (
                    <>
                        <div className="dc-list">{r.data.map((d) => <DocRow key={d.id} d={d} onOpen={openDoc} extra={d.deadline && dir === 'in' && !['done', 'archived', 'cancelled'].includes(d.status) ? <div className="m"><span>Hạn xử lý: {fmtD(d.deadline)}</span></div> : null} />)}</div>
                        <Pager page={r.meta.page} pages={r.meta.pages} total={r.meta.total} onPage={setPage} />
                    </>
                )}
            </Card>
        </div>
    );
}