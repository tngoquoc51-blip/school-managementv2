'use client';
// Cần duyệt & chi (/accountant/payments/can-duyet) – hàng đợi xử lý nhanh cho người duyệt và thủ quỹ
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { BulkModal, Btn, CatDot, Confirm, Empty, ErrorBox, Ico, Loading, PayModal, Pill, StatusPill, Tabs, Voucher, VoucherDrawer, fmtD, useLoad, usePv, useTa, vc, vnd, ago } from '../_pv';

type Res = { data: Voucher[]; counts: Record<string, number>; sums: Record<string, number> };
export default function QueuePage() {
    const { yearId } = usePv(); const { toast, refresh } = useTa(); const router = useRouter();
    const [tab, setTab] = useState<'pending' | 'approved'>('pending'); const [open, setOpen] = useState(0); const [sel, setSel] = useState<number[]>([]);
    const [a, setA] = useState<{ v: Voucher; kind: 'approve' | 'reject' } | null>(null); const [pay, setPay] = useState<Voucher | null>(null); const [bulk, setBulk] = useState(false);
    const { data, err, loading, reload } = useLoad(() => vc<Res>(`?status=${tab}&sort=due&per=100&year_id=${yearId}`), [tab, yearId]);
    const { data: o } = useLoad(() => vc<Res>(`?per=5&year_id=${yearId}`), [yearId]);
    const rows = data?.data || []; const after = () => { reload(); refresh(); setSel([]); };
    const mineRows = rows.filter((r) => (tab === 'pending' ? r.can.approve : r.can.pay));
    return (
        <div className="ta-page">
            <Tabs value={tab} onChange={(k) => { setTab(k); setSel([]); }} items={[{ key: 'pending', label: 'Chờ duyệt', count: o?.counts.pending ?? 0, tone: 'amber' }, { key: 'approved', label: 'Chờ chi tiền', count: o?.counts.approved ?? 0, tone: 'sky' }]} />
            {loading && !data ? <Loading /> : err || !data ? <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} /> : rows.length === 0 ? <Empty icon="check" title={tab === 'pending' ? 'Không còn phiếu chờ duyệt' : 'Không còn phiếu chờ chi tiền'} text="Mọi việc đã được xử lý." /> : (
                <>
                    {mineRows.length > 1 && <div className="pv-note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}><span>{mineRows.length} phiếu bạn có thể {tab === 'pending' ? 'duyệt' : 'chi'} ngay.</span><span className="pv-row">{sel.length < mineRows.length ? <Btn size="sm" onClick={() => setSel(mineRows.map((r) => r.id))}>Chọn tất cả</Btn> : <Btn size="sm" onClick={() => setSel([])}>Bỏ chọn</Btn>}{sel.length > 0 && <Btn tone="primary" size="sm" onClick={() => setBulk(true)}>{tab === 'pending' ? 'Duyệt' : 'Chi'} {sel.length} phiếu</Btn>}</span></div>}
                    <div className="pv-cards">{rows.map((v) => (
                        <article key={v.id} className="pv-card" style={{ ['--c' as string]: v.cat_color || '#14b8a6' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}><span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{(v.can.approve || v.can.pay) && <input type="checkbox" checked={sel.includes(v.id)} onChange={() => setSel((s) => (s.includes(v.id) ? s.filter((x) => x !== v.id) : [...s, v.id]))} />}<b>{v.code}</b></span><StatusPill v={v} /></div>
                            <h4 style={{ cursor: 'pointer' }} onClick={() => setOpen(v.id)}>{v.payee_name}</h4><p>{v.purpose}</p>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><b style={{ fontSize: 20, color: '#0f766e' }}>{vnd(v.total_amount)}</b><CatDot c={v.cat_color} name={v.cat_name} /></div>
                            <small className="ta-mute">Lập bởi {v.requested_name} · gửi {ago(v.submitted_at)}{v.due_date ? ` · hạn ${fmtD(v.due_date)}` : ''}</small>
                            {v.high && <Pill tone="violet">Giá trị lớn – cần ghi căn cứ</Pill>}
                            {v.can.self_blocked && <small style={{ color: '#b45309' }}>Bạn là người lập nên không được tự duyệt.</small>}
                            <footer>{v.can.approve && <Btn tone="success" size="sm" onClick={() => setA({ v, kind: 'approve' })}><Ico n="check" size={14} />Duyệt</Btn>}{v.can.reject && <Btn tone="danger" size="sm" onClick={() => setA({ v, kind: 'reject' })}>Từ chối</Btn>}{v.can.pay && <Btn tone="primary" size="sm" onClick={() => setPay(v)}><Ico n="coin" size={14} />Chi tiền</Btn>}<Btn size="sm" onClick={() => setOpen(v.id)}>Chi tiết</Btn></footer>
                        </article>))}</div>
                </>)}
            {a && <Confirm title={a.kind === 'approve' ? 'Duyệt phiếu chi?' : 'Từ chối phiếu chi?'} tone={a.kind === 'approve' ? 'success' : 'danger'} okText={a.kind === 'approve' ? 'Duyệt' : 'Từ chối'} noteLabel={a.kind === 'approve' ? (a.v.high ? 'Căn cứ duyệt (bắt buộc)' : 'Ý kiến (tùy chọn)') : 'Lý do từ chối'} noteRequired={a.kind === 'reject' || a.v.high}
                           text={<><b>{a.v.code}</b> – {a.v.payee_name} – {vnd(a.v.total_amount)}</>} onClose={() => setA(null)} onOk={async (n) => { await vc(`${a.v.id}/${a.kind}`, { method: 'POST', body: { note: n } }); toast(a.kind === 'approve' ? 'Đã duyệt phiếu chi.' : 'Đã từ chối phiếu.'); setA(null); after(); }} />}
            {pay && <PayModal v={pay} onClose={() => setPay(null)} onDone={() => { toast('Đã ghi nhận chi tiền.'); setPay(null); after(); }} />}
            {bulk && <BulkModal kind={tab === 'pending' ? 'approve' : 'pay'} ids={sel} onClose={() => setBulk(false)} onDone={(m) => { toast(m); setBulk(false); after(); }} />}
            {open > 0 && <VoucherDrawer id={open} onClose={() => setOpen(0)} onChanged={after} onEdit={(id) => router.push(`/accountant/payments/tao-moi?id=${id}`)} />}
        </div>
    );
}