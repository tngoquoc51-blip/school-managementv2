'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { fmtDate, fmtDateTime } from './format';
import { Avatar, Empty, Icon, Pager, Skeleton, useDebounced, useUI } from './ui';
import { TransferModal } from './Modals';
import type { Paged, StudentRow, TransferRow } from './types';

export default function TransfersTab() {
    const { scope, classes, tick, refresh } = useBc();
    const { toast } = useUI();
    const [from, setFrom] = useState('');
    const [students, setStudents] = useState<StudentRow[] | null>(null);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [q, setQ] = useState('');
    const [move, setMove] = useState(false);

    const [hq, setHq] = useState('');
    const dhq = useDebounced(hq, 300);
    const [page, setPage] = useState(1);
    const [hist, setHist] = useState<Paged<TransferRow> | null>(null);

    const cls = classes.find((c) => String(c.id) === from);
    useEffect(() => {
        setSel(new Set()); setStudents(null);
        if (!from) return;
        cApi.students(Number(from), { semester: scope.semester, days: scope.days }).then((r) => setStudents(r.data)).catch((e) => toast('error', 'Không tải được học sinh', errMsg(e)));
    }, [from, scope.semester, scope.days, tick, toast]);

    const loadHist = useCallback(async () => {
        try { setHist(await cApi.transfers({ year_id: scope.year_id, q: dhq, page, per_page: 15 })); } catch (e) { toast('error', 'Không tải được lịch sử', errMsg(e)); }
    }, [scope.year_id, dhq, page, toast]);
    useEffect(() => { loadHist(); }, [loadHist, tick]);

    const shown = useMemo(() => (students || []).filter((s) => !q || `${s.full_name} ${s.code}`.toLowerCase().includes(q.toLowerCase())), [students, q]);
    const chosen = (students || []).filter((s) => sel.has(s.id));
    const toggle = (id: number) => setSel((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });

    return (
        <div className="bc-stack">
            <section className="bc-card">
                <div className="hd"><h3>Chuyển lớp cho học sinh</h3><span className="bc-sub">Chọn lớp hiện tại → chọn học sinh → chọn lớp mới</span></div>
                <div className="bc-bar2">
                    <select className="bc-sel" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Lớp hiện tại" style={{ minWidth: 240 }}>
                        <option value="">— Chọn lớp hiện tại —</option>{classes.filter((c) => c.status === 'active').map((c) => <option key={c.id} value={c.id}>{c.name} · {c.size}/{c.capacity}</option>)}
                    </select>
                    {from && <div className="bc-search"><Icon n="search" /><input className="bc-input" placeholder="Tìm học sinh…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm học sinh" /></div>}
                    <span style={{ flex: 1 }} />
                    <button className="bc-btn pri" disabled={sel.size === 0} onClick={() => setMove(true)}><Icon n="swap" /> Chuyển {sel.size || ''} học sinh</button>
                </div>
                {!from ? <Empty icon="swap" title="Chọn lớp để bắt đầu" hint="Danh sách học sinh của lớp sẽ hiện ra để bạn chọn." /> : !students ? <Skeleton rows={5} /> : (
                    <div className="bc-checklist" style={{ maxHeight: 340 }}>
                        {shown.map((s) => <label key={s.id}><input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} /><Avatar name={s.full_name} /><span style={{ flex: 1 }}><b>{s.full_name}</b><span className="bc-sub"> · {s.code} · {s.gender} · {fmtDate(s.birth_date)}</span></span>{s.officer_label && <span className="bc-chip expiring">{s.officer_label}</span>}{s.disc_points > 0 && <span className="bc-chip expired">{s.disc_points} đ vi phạm</span>}</label>)}
                    </div>
                )}
            </section>

            <section>
                <div className="bc-bar2"><h3 style={{ margin: 0, flex: 1 }}>Lịch sử chuyển lớp</h3><div className="bc-search"><Icon n="search" /><input className="bc-input" placeholder="Tìm học sinh, mã đợt chuyển…" value={hq} onChange={(e) => { setHq(e.target.value); setPage(1); }} aria-label="Tìm lịch sử" /></div></div>
                <div className="bc-card flush">
                    {!hist ? <Skeleton rows={6} /> : hist.data.length === 0 ? <Empty icon="list" title="Chưa có lần chuyển lớp nào" /> : (
                        <>
                            <div className="bc-tablewrap"><table className="bc-table">
                                <thead><tr><th>Mã đợt</th><th>Học sinh</th><th>Từ lớp</th><th>Đến lớp</th><th>Lý do</th><th>Hiệu lực</th><th>Người thực hiện</th></tr></thead>
                                <tbody>{hist.data.map((t) => <tr key={t.id}><td><span className="bc-code">{t.batch_code}</span></td><td><b>{t.full_name}</b><div className="bc-sub">{t.code}</div></td><td>{t.from_name || '—'}</td><td><b>{t.to_name}</b></td><td>{t.reason}</td><td>{fmtDate(t.effective_date)}</td><td>{t.created_by}<div className="bc-sub">{fmtDateTime(t.created_at)}</div></td></tr>)}</tbody>
                            </table></div>
                            <Pager page={hist.page} last={hist.last_page} total={hist.total} onPage={setPage} unit="lượt chuyển" />
                        </>
                    )}
                </div>
            </section>
            {move && cls && <TransferModal from={cls} students={chosen} onClose={() => setMove(false)} onDone={() => { setSel(new Set()); refresh(); }} />}
        </div>
    );
}