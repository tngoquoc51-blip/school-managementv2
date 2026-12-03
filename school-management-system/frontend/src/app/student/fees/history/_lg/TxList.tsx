'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Btn, cx, Empty, Icon, Skeleton, useDebounced } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import { RowIcon } from './Overview';
import { exportCsv } from './exportLg';
import { api, dayLabel, F0, Filters, fmtTime, KIND, Kind, LgError, METHODS, Row, signed, vnd } from './lib';

const KINDS: { k: '' | Kind; label: string }[] = [{ k: '', label: 'Tất cả' }, { k: 'fee', label: 'Nộp học phí' }, { k: 'topup', label: 'Nạp ví' }, { k: 'wallet_pay', label: 'Trừ ví' }, { k: 'refund', label: 'Hoàn tiền' }];
const STATUSES = [{ k: '', label: 'Mọi trạng thái' }, { k: 'success', label: 'Thành công' }, { k: 'pending', label: 'Chờ xác nhận' }, { k: 'failed', label: 'Thất bại / từ chối' }, { k: 'cancelled', label: 'Đã hủy' }];

export default function TxList({ rk, preset, onOpen }: { rk: number; preset: Partial<Filters>; onOpen: (r: Row) => void }) {
    const { toast } = useFeedback();
    const [f, setF] = useState<Filters>({ ...F0, ...preset });
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState<Row[] | null>(null);
    const [meta, setMeta] = useState({ total: 0, page: 1, per_page: 15, last_page: 1 });
    const [totals, setTotals] = useState({ in: 0, out: 0, count: 0 });
    const [err, setErr] = useState('');
    const [adv, setAdv] = useState(false);
    const [busy, setBusy] = useState(false);
    const dq = useDebounced(f.q);
    const eff = useMemo(() => ({ ...f, q: dq }), [f, dq]);

    const load = useCallback(() => {
        setErr('');
        api.list(eff, page).then((r) => { setRows(r.rows); setMeta(r.meta); setTotals(r.totals); }).catch((e) => { setRows([]); setErr(e instanceof LgError ? e.message : 'Không tải được giao dịch.'); });
    }, [eff, page]);
    useEffect(() => { load(); }, [load, rk]);
    const upd = (p: Partial<Filters>) => { setF((x) => ({ ...x, ...p })); setPage(1); };
    const active = f.q || f.kind || f.status || f.method || f.from || f.to || f.min || f.max || f.starred;

    const exportAll = async () => {
        setBusy(true);
        try { const r = await api.list(eff, 1, true); exportCsv(r.rows); toast({ tone: 'success', title: 'Đã xuất CSV', text: `${r.rows.length} giao dịch, mở bằng Excel.` }); }
        catch (e) { toast({ tone: 'error', title: 'Chưa xuất được', text: e instanceof LgError ? e.message : 'Vui lòng thử lại.' }); } finally { setBusy(false); }
    };

    const groups = useMemo(() => {
        const m = new Map<string, Row[]>();
        (rows ?? []).forEach((r) => { const k = r.at.slice(0, 10); m.set(k, [...(m.get(k) ?? []), r]); });
        return Array.from(m.entries());
    }, [rows]);

    return (
        <div className="lg-list">
            <div className="lg-toolbar">
                <label className="lg-search"><Icon n="search" s={17} /><input value={f.q} onChange={(e) => upd({ q: e.target.value })} placeholder="Tìm theo nội dung, mã giao dịch, hóa đơn, ghi chú…" aria-label="Tìm giao dịch" /></label>
                <select value={f.status} onChange={(e) => upd({ status: e.target.value })} aria-label="Trạng thái">{STATUSES.map((s) => <option key={s.k} value={s.k}>{s.label}</option>)}</select>
                <select value={f.sort} onChange={(e) => upd({ sort: e.target.value })} aria-label="Sắp xếp"><option value="new">Mới nhất</option><option value="old">Cũ nhất</option><option value="amount_desc">Số tiền giảm dần</option><option value="amount_asc">Số tiền tăng dần</option></select>
                <button className={cx('lg-pill', adv && 'on')} onClick={() => setAdv((v) => !v)}><Icon n="filter" s={14} />Bộ lọc nâng cao</button>
                <button className={cx('lg-pill', f.starred && 'on')} onClick={() => upd({ starred: !f.starred })}><Icon n="star" s={14} fill={f.starred} />Đã gắn sao</button>
            </div>
            <div className="lg-kinds">{KINDS.map((k) => <button key={k.k} className={cx('lg-kind', f.kind === k.k && 'on')} onClick={() => upd({ kind: k.k })}>{k.label}</button>)}</div>
            {adv && (
                <div className="lg-adv">
                    <label><span>Từ ngày</span><input type="date" value={f.from} onChange={(e) => upd({ from: e.target.value })} /></label>
                    <label><span>Đến ngày</span><input type="date" value={f.to} onChange={(e) => upd({ to: e.target.value })} /></label>
                    <label><span>Phương thức</span><select value={f.method} onChange={(e) => upd({ method: e.target.value })}><option value="">Tất cả</option>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                    <label><span>Số tiền từ (đ)</span><input inputMode="numeric" value={f.min} onChange={(e) => upd({ min: e.target.value.replace(/\D/g, '') })} placeholder="0" /></label>
                    <label><span>Đến (đ)</span><input inputMode="numeric" value={f.max} onChange={(e) => upd({ max: e.target.value.replace(/\D/g, '') })} placeholder="Không giới hạn" /></label>
                </div>
            )}

            <div className="lg-sumbar">
                <span><b>{meta.total}</b> giao dịch</span>
                <span className="in">Vào: <b>{vnd(totals.in)}</b></span><span className="out">Ra: <b>{vnd(totals.out)}</b></span>
                <span className="lg-mu">Chỉ tính giao dịch thành công</span>
                <span className="lg-grow" />
                {active && <button className="lg-link" onClick={() => { setF(F0); setPage(1); }}>Xóa bộ lọc</button>}
                <Btn size="sm" icon="download" busy={busy} onClick={exportAll}>Xuất CSV</Btn>
            </div>

            {rows === null ? <Skeleton rows={5} h={64} /> : err ? <Empty icon="alert" title="Không tải được giao dịch" text={err} action={<Btn icon="refresh" onClick={load}>Thử lại</Btn>} />
                : rows.length === 0 ? <Empty icon="inbox" title={active ? 'Không có giao dịch phù hợp' : 'Chưa có giao dịch nào'} text={active ? 'Thử bỏ bớt bộ lọc hoặc đổi từ khóa.' : 'Khi em nạp ví hoặc nộp học phí, giao dịch sẽ hiện ở đây.'} />
                    : (
                        <div className="lg-groups">
                            {groups.map(([day, list]) => (
                                <section key={day}>
                                    <h5>{dayLabel(day)}</h5>
                                    <ul className="lg-rows card">
                                        {list.map((r) => (
                                            <li key={r.key} onClick={() => onOpen(r)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(r)}>
                                                <RowIcon r={r} />
                                                <div><b>{r.title}{r.starred && <Icon n="star" s={13} fill />}</b><em>{KIND[r.kind].label} · {r.subtitle} · {fmtTime(r.at)}</em>{r.note && <small><Icon n="comment" s={12} />{r.note}</small>}</div>
                                                <span className={`lg-amt ${r.direction} ${r.status}`}>{signed(r)}</span><span className={`lg-badge ${r.status}`}><i />{r.status_label}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </div>
                    )}
            {meta.last_page > 1 && <div className="lg-pager"><Btn size="sm" icon="chevL" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Trước</Btn><span>Trang {meta.page}/{meta.last_page}</span><Btn size="sm" disabled={page >= meta.last_page} onClick={() => setPage((p) => p + 1)}>Sau<Icon n="chevR" s={15} /></Btn></div>}
        </div>
    );
}