'use client';

import { useMemo, useState } from 'react';
import s from '../bgh.module.css';
import { bghApi } from '../api';
import { Rank, Score } from '../components/bits';
import { ExportBtn, GradeSelect, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { GRADE_COLORS, money, pc } from '../format';
import { Bar, Card, Icon } from '../ui';

const SORTS = { rank: 'Xếp hạng ĐTB', name: 'Tên lớp', weak: 'Nhiều học sinh yếu', debt: 'Nhiều học sinh nợ' } as const;

export default function ClassesTab() {
    const c = useBgh(); const [grade, setGrade] = useState(0); const [sort, setSort] = useState<keyof typeof SORTS>('rank'); const [q, setQ] = useState('');
    const a = useLoad(() => bghApi.classes(c.scope, { grade }), [grade]);
    const rows = useMemo(() => {
        const l = (a.data ?? []).filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()) || (x.homeroom ?? '').toLowerCase().includes(q.toLowerCase()));
        const f = { rank: (x: typeof l[0], y: typeof l[0]) => (x.rank ?? 99) - (y.rank ?? 99), name: (x: typeof l[0], y: typeof l[0]) => x.grade - y.grade || x.name.localeCompare(y.name), weak: (x: typeof l[0], y: typeof l[0]) => y.yeu - x.yeu, debt: (x: typeof l[0], y: typeof l[0]) => y.debtors - x.debtors }[sort];
        return [...l].sort(f);
    }, [a.data, sort, q]);
    return (
        <div className={s.stack}>
            <div className={s.filters}>
                <GradeSelect value={grade} onChange={setGrade} />
                <select className={s.input} value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} aria-label="Sắp xếp">{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>Sắp xếp: {v}</option>)}</select>
                <div className={s.searchBox}><input className={s.input} placeholder="Tìm lớp hoặc tên GVCN…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <ExportBtn type="classes" params={{ grade }} />
            </div>
            <Loading a={a} h={380}>
                <div className={s.classGrid}>
                    {rows.map((x) => (
                        <button key={x.id} className={s.classCard} onClick={() => c.openClass(x.id)}>
                            <div className={s.classTop}><b style={{ fontSize: 17 }}>{x.name}</b><span className={s.gradeTag} style={{ ['--gc' as string]: GRADE_COLORS[x.grade] }}>Khối {x.grade}</span></div>
                            <div className={s.muted}>GVCN: <b style={{ color: 'var(--ink)' }}>{x.homeroom ?? 'chưa phân công'}</b></div>
                            <div className={s.rowBar}><Rank n={x.rank} /><Score v={x.avg} /><span className={s.muted}>· {x.size} HS</span></div>
                            <div className={s.hbar}><Bar value={x.good_pct} tone="ok" /><span className={s.muted}>Khá–Giỏi {pc(x.good_pct)}</span></div>
                            <div className={s.classFoot}><span>Yếu–Kém: <b className={x.yeu ? s.neg : ''}>{x.yeu}</b></span><span>Nợ HP: <b>{x.debtors}</b> HS</span><span>Thu {pc(x.collect_pct)}</span></div>
                        </button>))}
                </div>
                {!rows.length && <Card><span className={s.muted}>Không có lớp phù hợp.</span></Card>}
                <Card title="Bảng so sánh các lớp" flush>
                    <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Hạng</th><th>Lớp</th><th>GVCN</th><th className={s.r}>HS</th><th className={s.r}>ĐTB</th><th className={s.r}>% Khá–Giỏi</th><th className={s.r}>% Yếu–Kém</th><th className={s.r}>% HK Tốt</th><th className={s.r}>Cần kèm</th><th className={s.r}>Phải thu</th><th className={s.r}>% Thu</th><th /></tr></thead><tbody>
                    {rows.map((x) => <tr key={x.id} className={s.click} onClick={() => c.openClass(x.id)}><td><Rank n={x.rank} /></td><td><b>{x.name}</b></td><td>{x.homeroom ?? '—'}</td><td className={s.r}>{x.size}</td><td className={s.r}><Score v={x.avg} /></td><td className={s.r}>{pc(x.good_pct)}</td><td className={s.r}>{pc(x.weak_pct)}</td><td className={s.r}>{pc(x.conduct_good_pct)}</td><td className={s.r}>{x.at_risk}</td><td className={s.r}>{money(x.due)}</td><td className={s.r}>{pc(x.collect_pct)}</td>
                        <td className={s.actions}>{c.me.can_admin && <button className={s.btnSm} onClick={(e) => { e.stopPropagation(); c.openNotify(x.id); }}><Icon name="send" size={12} /> Nhắn GVCN</button>}</td></tr>)}</tbody></table></div>
                </Card>
            </Loading>
        </div>
    );
}