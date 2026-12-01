'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi } from '../api';
import { useAcc } from '../ctx';
import { fmtD, short, vnd } from '../format';
import type { DebtPage } from '../types';
import { Card, Chip, Empty, ErrorBox, Icon, Pager, Skeleton, useAsync, useToast } from '../ui';
import { errorMessage } from '../api';

export default function DebtsTab() {
    const acc = useAcc(); const toast = useToast(); const st = useAsync<DebtPage>();
    const [f, setF] = useState({ q: '', term: '', grade: '', class_id: '', status: '', min: '', sort: 'balance', dir: 'desc' });
    const [page, setPage] = useState(1); const [sel, setSel] = useState<number[]>([]);
    const per = 20;
    useEffect(() => { if (acc.tabFilter?.tab === 'debts' && acc.tabFilter.value) setF((x) => ({ ...x, status: acc.tabFilter!.value })); }, [acc.tabFilter]);
    const load = () => st.run(() => accApi.debts(acc.yearId, f, page, per));
    useEffect(() => { const t = setTimeout(load, f.q ? 250 : 0); return () => clearTimeout(t); }, [f, page, acc.yearId, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const set = (k: string, v: string) => { setF({ ...f, [k]: v }); setPage(1); setSel([]); };
    const sort = (k: string) => { setF({ ...f, sort: k, dir: f.sort === k && f.dir === 'desc' ? 'asc' : 'desc' }); setPage(1); };
    const d = st.data;
    const classes = acc.lk.classes.filter((c) => !f.grade || c.grade === Number(f.grade));
    const all = d ? d.items.map((x) => x.id) : [];
    const exp = async () => { try { await accApi.exportDebts(acc.yearId, f); toast('ok', 'Đã xuất file công nợ (CSV)'); } catch (e) { toast('err', errorMessage(e)); } };
    const th = (k: string, l: string, r?: boolean) => <th className={r ? s.r : ''}><button className={s.thBtn} onClick={() => sort(k)}>{l}{f.sort === k ? (f.dir === 'desc' ? ' ↓' : ' ↑') : ''}</button></th>;

    return (
        <div className={s.stack}>
            <div className={s.stats3}>
                <div className={s.statPlain}><em>Học sinh còn nợ</em><b>{d ? d.total : '…'}</b></div>
                <div className={s.statPlain}><em>Tổng còn nợ</em><b className={s.neg}>{d ? vnd(d.sum_balance) : '…'}</b></div>
                <div className={s.statPlain}><em>Trong đó quá hạn</em><b className={s.neg}>{d ? vnd(d.sum_overdue) : '…'}</b></div>
            </div>
            <Card title="Công nợ học sinh" sub="Một dòng cho mỗi học sinh, cộng dồn các hóa đơn của năm học" right={<><button className={s.btn} onClick={exp}><Icon name="download" size={15} /> Xuất CSV</button>{acc.me.can_write && <button className={`${s.btn} ${s.primary}`} disabled={!sel.length} onClick={() => acc.remind(sel)}><Icon name="bell" size={15} /> Nhắc nợ ({sel.length})</button>}</>}>
                <div className={s.filters}>
                    <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Tìm tên hoặc mã học sinh…" value={f.q} onChange={(e) => set('q', e.target.value)} /></div>
                    <select className={s.input} value={f.term} onChange={(e) => set('term', e.target.value)}><option value="">Mọi kỳ thu</option>{Object.entries(acc.lk.terms).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <select className={s.input} value={f.grade} onChange={(e) => { setF({ ...f, grade: e.target.value, class_id: '' }); setPage(1); }}><option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                    <select className={s.input} value={f.class_id} onChange={(e) => set('class_id', e.target.value)}><option value="">Mọi lớp</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                    <select className={s.input} value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">Mọi tình trạng</option><option value="overdue">Đã quá hạn</option><option value="due">Chưa đến hạn</option></select>
                    <select className={s.input} value={f.min} onChange={(e) => set('min', e.target.value)}><option value="">Mọi mức nợ</option><option value="500000">Từ 500 nghìn</option><option value="1000000">Từ 1 triệu</option><option value="3000000">Từ 3 triệu</option></select>
                </div>
                {d && d.aging.some((a) => a.amount > 0) && <div className={s.agingStrip}>{d.aging.map((a) => <span key={a.key}><em>{a.label}</em><b>{short(a.amount)}đ</b></span>)}</div>}
                {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={320} /> : d.items.length === 0 ? <Empty icon="check" title="Không có học sinh nào còn nợ theo bộ lọc" /> : (
                    <>
                        <div className={s.tableWrap}><table className={s.table}>
                            <thead><tr><th className={s.chk}><input type="checkbox" aria-label="Chọn tất cả" checked={all.length > 0 && all.every((i) => sel.includes(i))} onChange={(e) => setSel(e.target.checked ? Array.from(new Set([...sel, ...all])) : sel.filter((i) => !all.includes(i)))} /></th>{th('name', 'Học sinh')}{th('class', 'Lớp')}<th>GVCN</th>{th('due', 'Hạn sớm nhất')}<th className={s.r}>Phải thu</th>{th('balance', 'Còn nợ', true)}{th('overdue', 'Quá hạn', true)}<th>Nhắc gần nhất</th></tr></thead>
                            <tbody>{d.items.map((r) => (
                                <tr key={r.id} className={s.click} onClick={() => acc.openStudent(r.id)}>
                                    <td className={s.chk} onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Chọn ${r.full_name}`} checked={sel.includes(r.id)} onChange={(e) => setSel(e.target.checked ? [...sel, r.id] : sel.filter((i) => i !== r.id))} /></td>
                                    <td><b>{r.full_name}</b><small className={s.sub}>{r.code}</small></td><td>{r.class_name ?? '—'}</td><td>{r.homeroom ?? '—'}</td>
                                    <td>{fmtD(r.oldest_due)}{r.days_overdue > 0 && <small className={`${s.sub} ${s.neg}`}>Quá {r.days_overdue} ngày</small>}</td>
                                    <td className={s.r}>{vnd(r.invoiced)}</td><td className={`${s.r} ${s.neg}`}><b>{vnd(r.balance)}</b></td>
                                    <td className={s.r}>{r.overdue > 0 ? <Chip tone="danger">{vnd(r.overdue)}</Chip> : <Chip tone="ok">Trong hạn</Chip>}</td>
                                    <td>{r.last_reminder ? fmtD(r.last_reminder) : <span className={s.muted}>Chưa nhắc</span>}</td>
                                </tr>))}</tbody></table></div>
                        <Pager page={page} per={per} total={d.total} onPage={(p) => { setPage(p); }} />
                    </>
                )}
            </Card>
        </div>
    );
}