'use client';

import { useCallback, useEffect, useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Empty, ErrorBox, Skeleton, useAsync, useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { Avatar, Ic, Meter, RankNo, SearchBox, Tone, errText, useDebounced } from '../components/bits';
import { useCp } from '../ctx';
import { GROUP, GROUP_KEYS, TIER, medal, num, pts } from '../format';
import type { Ranking, Tier } from '../types';

export default function RankingTab() {
    const cp = useCp(); const toast = useToast();
    const [q, setQ] = useState(''); const dq = useDebounced(q);
    const [grade, setGrade] = useState(''); const [tier, setTier] = useState('');
    const [sort, setSort] = useState('rank'); const [dir, setDir] = useState('asc');
    const st = useAsync<Ranking>();
    const load = useCallback(() => st.run(() => cpApi.ranking({ period_id: cp.periodId, q: dq, grade, tier, sort, dir })), [cp.periodId, dq, grade, tier, sort, dir]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (cp.periodId) load(); }, [load, cp.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const sortBy = (k: string, d = 'desc') => { if (sort === k) setDir(dir === 'asc' ? 'desc' : 'asc'); else { setSort(k); setDir(d); } };
    const arrow = (k: string) => (sort === k ? (dir === 'asc' ? ' ▲' : ' ▼') : '');
    const grades = Array.from(new Set(cp.lk.classes.map((x) => Number(x.grade)))).sort();
    const base = Number(cp.period?.base_score ?? 100);
    const exportCsv = async () => { try { await cpApi.exportCsv(cp.periodId); toast('ok', 'Đã xuất file CSV'); } catch (e) { toast('err', errText(e)); } };

    if (!cp.periodId) return <div className={s.card}><Empty icon="trophy" title="Chưa có kỳ thi đua" /></div>;
    return (
        <div className={s.stack}>
            <div className={c.toolbar}>
                <SearchBox value={q} onChange={setQ} placeholder="Tìm lớp hoặc giáo viên chủ nhiệm…" />
                <select className={s.field} value={grade} onChange={(e) => setGrade(e.target.value)} aria-label="Khối"><option value="">Mọi khối</option>{grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                <select className={s.field} value={tier} onChange={(e) => setTier(e.target.value)} aria-label="Xếp loại"><option value="">Mọi xếp loại</option>{(Object.keys(TIER) as Tier[]).map((t) => <option key={t} value={t}>{TIER[t].label}</option>)}</select>
                <div className={c.right} />
                <button className={s.btn} onClick={exportCsv}><Ic name="download" size={15} /> Xuất CSV</button>
                {cp.period?.status === 'open' && <button className={`${s.btn} ${s.primary}`} onClick={() => cp.newEntry()}><Ic name="plus" size={15} /> Ghi nhận điểm</button>}
            </div>

            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !st.data ? <Skeleton h={420} /> : st.data.items.length === 0 ? <div className={s.card}><Empty icon="users" title="Không có lớp phù hợp" /></div> : (
                <div className={s.card} style={{ padding: 0 }}>
                    <div className={s.tableWrap} style={{ border: 0 }}>
                        <table className={s.table}>
                            <thead><tr>
                                <th className={s.sortable} onClick={() => sortBy('rank', 'asc')}>Hạng{arrow('rank')}</th>
                                <th className={s.sortable} onClick={() => sortBy('name', 'asc')}>Lớp{arrow('name')}</th>
                                <th className={s.sortable} onClick={() => sortBy('plus')}>Cộng{arrow('plus')}</th>
                                <th className={s.sortable} onClick={() => sortBy('minus', 'asc')}>Trừ{arrow('minus')}</th>
                                <th className={s.sortable} onClick={() => sortBy('total')}>Tổng điểm{arrow('total')}</th>
                                <th>Xếp loại</th>
                                {GROUP_KEYS.slice(0, 5).map((g) => <th key={g} className={s.sortable} onClick={() => sortBy(g)} title={GROUP[g].label}>{GROUP[g].label.split(' ')[0]}{arrow(g)}</th>)}
                                <th>Chờ duyệt</th>
                            </tr></thead>
                            <tbody>
                            {st.data.items.map((r) => (
                                <tr key={r.id} onClick={() => cp.openClass(r.id)} className={s.clickable}>
                                    <td><div className={c.flex} style={{ gap: 6 }}><RankNo n={r.rank} /><span style={{ fontSize: 18 }}>{medal(r.rank)}</span></div></td>
                                    <td><div className={s.who}><Avatar name={r.name} /><div><div className={c.tdMain}>Lớp {r.name}</div><div className={c.tdSub}>GVCN {r.homeroom ?? '—'} · {r.students} HS</div></div></div></td>
                                    <td><span className={`${c.mini} ${c.pos}`}>{pts(r.plus)}</span></td>
                                    <td><span className={`${c.mini} ${c.neg}`}>{pts(r.minus)}</span></td>
                                    <td style={{ minWidth: 150 }}><div className={c.flex} style={{ gap: 8 }}><span className={c.total}>{num(r.total)}</span><span className={`${s.small} ${s.muted}`}>{pts(r.total - base)}</span></div><Meter value={r.total - 70} max={50} /></td>
                                    <td><Tone tone={TIER[r.tier].tone}>{TIER[r.tier].label}</Tone></td>
                                    {GROUP_KEYS.slice(0, 5).map((g) => <td key={g}><span className={`${c.mini} ${r.groups[g] > 0 ? c.pos : r.groups[g] < 0 ? c.neg : ''}`}>{pts(r.groups[g])}</span></td>)}
                                    <td>{r.pending ? <Tone tone="warn">{r.pending}</Tone> : <span className={s.faint}>—</span>}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                    <div style={{ padding: '10px 18px 14px' }} className={`${s.small} ${s.muted}`}>{st.data.items.length}/{st.data.total} lớp · điểm gốc {num(base)} · bằng điểm thì lớp ít điểm trừ hơn xếp trên</div>
                </div>
            )}
        </div>
    );
}