'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { MISSING, PART, money } from './format';
import { Avatar, CardBadge, Empty, Icon, PartBadge, PayBadge, Pager, Skeleton, StateChip, useDebounced, useUI } from './ui';
import EnrollmentDrawer from './EnrollmentDrawer';
import { HospitalModal, ImportModal } from './Modals';
import type { Enrollment, Paged } from './types';

type Filters = Record<string, string | boolean>;
const EMPTY: Filters = { q: '', class_id: '', participation: '', pay_status: '', card_status: '', group_id: '', missing: false, ready: false, mismatch: false };

export default function EnrollmentsTab() {
    const { campaign, classes, meta, tick, refresh, preset, canWrite } = useBh();
    const { toast, confirm } = useUI();
    const [f, setF] = useState<Filters>(EMPTY);
    const [page, setPage] = useState(1);
    const [res, setRes] = useState<Paged<Enrollment> | null>(null);
    const [loading, setLoading] = useState(true);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [open, setOpen] = useState<number | null>(null);
    const [importing, setImporting] = useState(false);
    const [hospital, setHospital] = useState(false);
    const [bulkVal, setBulkVal] = useState('');
    const dq = useDebounced(f.q as string, 300);

    // nhận bộ lọc từ tab Tổng quan
    useEffect(() => { if (preset) { setF({ ...EMPTY, ...preset.filters }); setPage(1); setSel(new Set()); } }, [preset]);

    const query = useMemo(() => ({ ...f, q: dq, campaign_id: campaign?.id, page, per_page: 30 }), [f, dq, campaign, page]);
    const load = useCallback(async () => {
        if (!campaign) return;
        setLoading(true);
        try { setRes(await bApi.enrollments(query)); } catch (e) { toast('error', 'Không tải được danh sách', errMsg(e)); } finally { setLoading(false); }
    }, [campaign, query, toast]);
    useEffect(() => { load(); }, [load, tick]);

    const set = (k: string, v: string | boolean) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
    const rows = res?.data || [];
    const allOn = rows.length > 0 && rows.every((r) => sel.has(r.id));
    const toggleAll = () => setSel((s) => { const n = new Set(s); rows.forEach((r) => (allOn ? n.delete(r.id) : n.add(r.id))); return n; });
    const toggle = (id: number) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const ids = Array.from(sel);
    const changed = () => { refresh(); };

    const bulkPart = async (v: string) => {
        if (!v) return;
        let reason = '';
        if (v === 'declined' || v === 'other') {
            const c = await confirm({ title: `Đặt ${ids.length} học sinh: ${PART[v]}`, okText: 'Áp dụng', reason: { label: v === 'declined' ? 'Lý do không tham gia' : 'Nguồn tham gia (thẻ hộ gia đình, bố mẹ là cán bộ…)', required: true } });
            if (!c.ok) return; reason = c.text;
        } else {
            const c = await confirm({ title: `Đặt ${ids.length} học sinh: ${PART[v]}`, message: v === 'school' ? 'Số tiền phải đóng sẽ được tính theo nhóm đối tượng của từng em.' : undefined, okText: 'Áp dụng' });
            if (!c.ok) return;
        }
        try {
            const r = await bApi.bulk(ids, 'set_participation', v, reason);
            toast(r.errors.length ? 'warning' : 'success', `Đã cập nhật ${r.updated} học sinh`, r.errors.slice(0, 2).join(' · ') || undefined);
            setSel(new Set()); setBulkVal(''); changed();
        } catch (e) { toast('error', 'Chưa cập nhật được', errMsg(e)); }
    };
    const bulkGroup = async (gid: string) => {
        if (!gid) return;
        try {
            const r = await bApi.bulk(ids, 'set_group', Number(gid));
            toast(r.errors.length ? 'warning' : 'success', `Đã đổi nhóm đối tượng cho ${r.updated} học sinh`, r.errors.slice(0, 2).join(' · ') || undefined);
            setSel(new Set()); changed();
        } catch (e) { toast('error', 'Chưa đổi được nhóm', errMsg(e)); }
    };

    const chips = [
        { k: '', label: 'Tất cả' }, { k: 'missing', label: 'Thiếu thông tin' }, { k: 'mismatch', label: 'Hóa đơn lệch' }, { k: 'ready', label: 'Sẵn sàng nộp BHXH' },
    ];
    const chipOn = (k: string) => (k === '' ? !f.missing && !f.mismatch && !f.ready : !!f[k]);
    const pickChip = (k: string) => { setF((x) => ({ ...x, missing: false, mismatch: false, ready: false, ...(k ? { [k]: true } : {}) })); setPage(1); };

    return (
        <div>
            <div className="bh-bar2">
                <div className="bh-search"><Icon n="search" /><input className="bh-input" placeholder="Tìm theo tên, mã học sinh, số thẻ…" value={f.q as string} onChange={(e) => set('q', e.target.value)} aria-label="Tìm học sinh" /></div>
                <select className="bh-sel" value={f.class_id as string} onChange={(e) => set('class_id', e.target.value)} aria-label="Lớp"><option value="">Mọi lớp</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <select className="bh-sel" value={f.participation as string} onChange={(e) => set('participation', e.target.value)} aria-label="Hình thức"><option value="">Mọi hình thức</option>{Object.entries(PART).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                <select className="bh-sel" value={f.pay_status as string} onChange={(e) => set('pay_status', e.target.value)} aria-label="Tình trạng đóng"><option value="">Mọi tình trạng đóng</option><option value="paid">Đã đóng đủ</option><option value="partial">Đóng một phần</option><option value="unpaid">Chưa đóng</option><option value="exempt">Ngân sách đóng</option></select>
                <select className="bh-sel" value={f.group_id as string} onChange={(e) => set('group_id', e.target.value)} aria-label="Nhóm đối tượng"><option value="">Mọi nhóm</option>{meta.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
                <span style={{ flex: 1 }} />
                {canWrite && <button className="bh-btn" onClick={() => setImporting(true)}><Icon n="upload" /> Nhập thông tin</button>}
                <button className="bh-btn" onClick={() => campaign && bApi.exportCsv('enrollments', campaign.id).catch((e) => toast('error', 'Chưa xuất được file', errMsg(e)))}><Icon n="download" /> Xuất Excel</button>
            </div>
            <div className="bh-chips">{chips.map((c) => <button key={c.k} className={`bh-chipbtn${chipOn(c.k) ? ' on' : ''}`} onClick={() => pickChip(c.k)}>{c.label}</button>)}</div>

            {sel.size > 0 && canWrite && (
                <div className="bh-bulk" role="region" aria-label="Thao tác hàng loạt">
                    <b>Đã chọn {sel.size} học sinh</b>
                    <select className="bh-sel" value={bulkVal} onChange={(e) => { setBulkVal(e.target.value); bulkPart(e.target.value); }} aria-label="Đặt hình thức tham gia"><option value="">Đặt hình thức…</option>{Object.entries(PART).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                    <select className="bh-sel" value="" onChange={(e) => bulkGroup(e.target.value)} aria-label="Đổi nhóm đối tượng"><option value="">Đổi nhóm đối tượng…</option>{meta.groups.filter((g) => g.is_active).map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
                    <button className="bh-btn" onClick={() => setHospital(true)}><Icon n="hospital" /> Gán nơi KCB</button>
                    <span style={{ flex: 1 }} />
                    <button className="bh-btn" onClick={() => setSel(new Set())}>Bỏ chọn</button>
                </div>
            )}

            <div className="bh-card flush">
                {loading && !res ? <Skeleton rows={9} /> : rows.length === 0 ? (
                    <Empty icon="users" title="Không có hồ sơ nào phù hợp" hint="Thử bỏ bớt bộ lọc, hoặc tạo hồ sơ học sinh ở tab Đợt tham gia." action={<button className="bh-btn" onClick={() => { setF(EMPTY); setPage(1); }}>Xóa bộ lọc</button>} />
                ) : (
                    <>
                        <div className="bh-tablewrap" style={{ opacity: loading ? 0.6 : 1 }}>
                            <table className="bh-table">
                                <thead><tr>
                                    {canWrite && <th className="ck"><input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="Chọn cả trang" /></th>}
                                    <th>Học sinh</th><th>Lớp</th><th>Nhóm đối tượng</th><th>Hình thức</th><th className="bh-num">Phải đóng</th><th>Tình trạng đóng</th><th>Thông tin BHXH</th><th>Thẻ</th>
                                </tr></thead>
                                <tbody>
                                {rows.map((r) => (
                                    <tr key={r.id} className={`click${sel.has(r.id) ? ' sel' : ''}`} onClick={() => setOpen(r.id)}>
                                        {canWrite && <td className="ck" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Chọn ${r.full_name}`} /></td>}
                                        <td><div className="who"><Avatar name={r.full_name} /><div><b>{r.full_name}</b><span>{r.student_code}</span></div></div></td>
                                        <td>{r.class_name || '—'}</td>
                                        <td>{r.group_label || '—'}</td>
                                        <td><PartBadge s={r.participation} /></td>
                                        <td className="bh-num">{r.participation === 'school' ? <><b>{money(r.premium)}</b>{r.invoice_mismatch && <div><span className="bh-chip expiring" title="Hóa đơn tính BHYT khác số phải đóng">Hóa đơn lệch</span></div>}</> : '—'}</td>
                                        <td><PayBadge s={r.pay_status} />{r.pay_status === 'partial' && <div className="bh-sub">Còn {money(r.due)}</div>}</td>
                                        <td>{r.participation !== 'school' ? <span className="bh-dim">—</span> : r.missing.length ? <span className="bh-chip miss" title={r.missing.map((m) => MISSING[m]).join(', ')}>Thiếu {r.missing.length}</span> : <span className="bh-chip okc">Đủ</span>}</td>
                                        <td>{r.card_no ? <><b className="bh-code">{r.card_no}</b><div><StateChip state={r.card_state} days={r.card_days_left} /></div></> : r.card_status !== 'none' ? <CardBadge s={r.card_status} /> : <span className="bh-dim">—</span>}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="bh-foot"><span>Kết quả lọc: phải đóng <b>{money(res?.summary?.premium)}</b></span><span>đã đóng <b>{money(res?.summary?.paid)}</b></span><span>còn thiếu <b style={{ color: 'var(--bad)' }}>{money(res?.summary?.due)}</b></span></div>
                        <Pager page={res!.page} last={res!.last_page} total={res!.total} onPage={setPage} unit="hồ sơ" />
                    </>
                )}
            </div>

            {open && <EnrollmentDrawer id={open} onClose={() => setOpen(null)} onChanged={refresh} />}
            {importing && <ImportModal mode="info" onClose={() => setImporting(false)} onDone={changed} />}
            {hospital && <HospitalModal ids={ids} onClose={() => setHospital(false)} onDone={() => { setSel(new Set()); changed(); }} />}
        </div>
    );
}