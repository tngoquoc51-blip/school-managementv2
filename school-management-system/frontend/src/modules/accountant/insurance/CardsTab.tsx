'use client';
import { useCallback, useEffect, useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { fmtDate } from './format';
import { Avatar, CardBadge, Empty, Field, Icon, Modal, Pager, Seg, Skeleton, StateChip, useDebounced, useUI } from './ui';
import { ImportModal } from './Modals';
import type { Enrollment, Paged } from './types';

const FILTERS = ['all', 'waiting', 'issued', 'handed', 'expiring', 'expired'] as const;
type Flt = (typeof FILTERS)[number];

export default function CardsTab() {
    const { campaign, classes, tick, refresh, preset, canWrite } = useBh();
    const { toast, confirm } = useUI();
    const [filter, setFilter] = useState<Flt>('all');
    const [q, setQ] = useState('');
    const dq = useDebounced(q, 300);
    const [classId, setClassId] = useState('');
    const [page, setPage] = useState(1);
    const [res, setRes] = useState<Paged<Enrollment> | null>(null);
    const [loading, setLoading] = useState(true);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [importing, setImporting] = useState(false);
    const [one, setOne] = useState<Enrollment | null>(null);

    useEffect(() => { const x = preset?.filters.filter; if (typeof x === 'string' && (FILTERS as readonly string[]).includes(x)) { setFilter(x as Flt); setPage(1); } }, [preset]);

    const load = useCallback(async () => {
        if (!campaign) return;
        setLoading(true);
        try { setRes(await bApi.cards({ campaign_id: campaign.id, filter, q: dq, class_id: classId, page, per_page: 30 })); }
        catch (e) { toast('error', 'Không tải được danh sách thẻ', errMsg(e)); } finally { setLoading(false); }
    }, [campaign, filter, dq, classId, page, toast]);
    useEffect(() => { load(); }, [load, tick]);

    const c = res?.counts || {};
    const rows = res?.data || [];
    const issuedSel = rows.filter((r) => sel.has(r.id) && r.card_status === 'issued').map((r) => r.id);
    const toggle = (id: number) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

    const handover = async (ids: number[]) => {
        const ok = await confirm({ title: `Bàn giao ${ids.length} thẻ cho học sinh`, message: 'Ghi nhận học sinh đã nhận thẻ BHYT. Thao tác được lưu vào nhật ký.', okText: 'Đã bàn giao' });
        if (!ok.ok) return;
        try { const r = await bApi.handover(ids); toast('success', `Đã bàn giao ${r.handed} thẻ`, r.skipped ? `${r.skipped} hồ sơ bị bỏ qua vì chưa có thẻ.` : undefined); setSel(new Set()); refresh(); }
        catch (e) { toast('error', 'Chưa bàn giao được', errMsg(e)); }
    };

    return (
        <div>
            <div className="bh-bar2">
                <Seg<Flt> value={filter} label="Lọc thẻ" onChange={(v) => { setFilter(v); setPage(1); }} options={[
                    { v: 'all', label: 'Tất cả' }, { v: 'waiting', label: 'Chờ BHXH cấp', count: c.waiting }, { v: 'issued', label: 'Đã có thẻ', count: c.issued },
                    { v: 'handed', label: 'Đã giao', count: c.handed }, { v: 'expiring', label: 'Sắp hết hạn', count: c.expiring }, { v: 'expired', label: 'Hết hạn', count: c.expired },
                ]} />
                <span style={{ flex: 1 }} />
                {canWrite && <button className="bh-btn" onClick={() => setImporting(true)}><Icon n="upload" /> Nhập danh sách thẻ</button>}
            </div>
            <div className="bh-bar2">
                <div className="bh-search"><Icon n="search" /><input className="bh-input" placeholder="Tìm tên, mã học sinh, số thẻ…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Tìm thẻ" /></div>
                <select className="bh-sel" value={classId} onChange={(e) => { setClassId(e.target.value); setPage(1); }} aria-label="Lớp"><option value="">Mọi lớp</option>{classes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            </div>

            {issuedSel.length > 0 && canWrite && (
                <div className="bh-bulk"><b>Đã chọn {issuedSel.length} thẻ</b><span style={{ flex: 1 }} /><button className="bh-btn" onClick={() => handover(issuedSel)}><Icon n="check" /> Bàn giao cho học sinh</button><button className="bh-btn" onClick={() => setSel(new Set())}>Bỏ chọn</button></div>
            )}

            <div className="bh-card flush">
                {loading && !res ? <Skeleton rows={8} /> : rows.length === 0 ? (
                    <Empty icon="card" title="Chưa có thẻ nào ở mục này" hint="Thẻ xuất hiện sau khi bảng kê được nộp cho BHXH. Khi BHXH cấp thẻ, nhập số thẻ tại đây." />
                ) : (
                    <>
                        <div className="bh-tablewrap" style={{ opacity: loading ? 0.6 : 1 }}>
                            <table className="bh-table">
                                <thead><tr>{canWrite && <th className="ck" />}<th>Học sinh</th><th>Lớp</th><th>Số thẻ</th><th>Hiệu lực</th><th>Trạng thái</th><th /></tr></thead>
                                <tbody>
                                {rows.map((r) => (
                                    <tr key={r.id} className={sel.has(r.id) ? 'sel' : ''}>
                                        {canWrite && <td className="ck">{r.card_status === 'issued' && <input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Chọn ${r.full_name}`} />}</td>}
                                        <td><div className="who"><Avatar name={r.full_name} /><div><b>{r.full_name}</b><span>{r.student_code}</span></div></div></td>
                                        <td>{r.class_name}</td>
                                        <td>{r.card_no ? <b className="bh-code">{r.card_no}</b> : r.other_card_no ? <><span className="bh-code">{r.other_card_no}</span><div className="bh-sub">Thẻ nguồn khác</div></> : <span className="bh-dim">Chưa có số thẻ</span>}</td>
                                        <td>{r.card_to ? <>{fmtDate(r.card_from)} – {fmtDate(r.card_to)}<div><StateChip state={r.card_state} days={r.card_days_left} /></div></> : r.other_card_to ? <>đến {fmtDate(r.other_card_to)}</> : '—'}</td>
                                        <td>{r.participation === 'other' ? <span className="bh-chip okc">Nguồn khác</span> : <CardBadge s={r.card_status} />}{r.handed_at && <div className="bh-sub">Giao {fmtDate(r.handed_at)}</div>}</td>
                                        <td className="bh-num">
                                            {canWrite && r.participation === 'school' && ['submitted', 'issued'].includes(r.card_status) && <button className="bh-btn sm" onClick={() => setOne(r)}>{r.card_no ? 'Sửa số thẻ' : 'Nhập số thẻ'}</button>}{' '}
                                            {canWrite && r.card_status === 'issued' && <button className="bh-btn sm pri" onClick={() => handover([r.id])}>Bàn giao</button>}
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                        <Pager page={res!.page} last={res!.last_page} total={res!.total} onPage={setPage} unit="thẻ" />
                    </>
                )}
            </div>

            {importing && <ImportModal mode="cards" onClose={() => setImporting(false)} onDone={refresh} />}
            {one && <OneCardModal e={one} onClose={() => setOne(null)} onDone={() => { setOne(null); refresh(); }} />}
        </div>
    );
}

function OneCardModal({ e, onClose, onDone }: { e: Enrollment; onClose: () => void; onDone: () => void }) {
    const { campaign } = useBh();
    const { toast } = useUI();
    const [no, setNo] = useState(e.card_no || '');
    const [from, setFrom] = useState(e.card_from || campaign?.card_from || '');
    const [to, setTo] = useState(e.card_to || campaign?.card_to || '');
    const [busy, setBusy] = useState(false);
    const norm = no.replace(/\s+/g, '').toUpperCase();
    const valid = /^[A-Z]{2}[0-9]{13}$/.test(norm);
    const run = async () => {
        if (!campaign) return;
        setBusy(true);
        try {
            const r = await bApi.issueCards(campaign.id, [{ enrollment_id: e.id, card_no: norm, card_from: from || undefined, card_to: to || undefined }]);
            if (r.updated) { toast('success', 'Đã ghi nhận thẻ', e.full_name); onDone(); } else toast('error', 'Chưa ghi nhận được thẻ', r.errors[0]);
        } catch (er) { toast('error', 'Chưa ghi nhận được thẻ', errMsg(er)); } finally { setBusy(false); }
    };
    return (
        <Modal title={`Số thẻ BHYT · ${e.full_name}`} size="sm" onClose={onClose} footer={<><button className="bh-btn" onClick={onClose}>Hủy bỏ</button><button className="bh-btn pri" disabled={!valid || busy} onClick={run}>Lưu số thẻ</button></>}>
            <div className="bh-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Số thẻ *" hint={no && !valid ? 'Số thẻ gồm 2 chữ cái và 13 chữ số, ví dụ HS40101234567890.' : '15 ký tự do BHXH cấp.'}><input className="bh-input bh-code" value={no} maxLength={20} autoFocus onChange={(x) => setNo(x.target.value)} /></Field>
                <Field label="Có giá trị từ"><input type="date" className="bh-input" value={from} onChange={(x) => setFrom(x.target.value)} /></Field>
                <Field label="Đến hết ngày"><input type="date" className="bh-input" value={to} onChange={(x) => setTo(x.target.value)} /></Field>
            </div>
        </Modal>
    );
}