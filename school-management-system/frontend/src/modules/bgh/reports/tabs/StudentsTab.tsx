'use client';

import { useEffect, useState } from 'react';
import s from '../bgh.module.css';
import { bghApi } from '../api';
import { HkChip, HlChip, Score } from '../components/bits';
import { ClassSelect, ExportBtn, GradeSelect, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { num } from '../format';
import { Card, Chip, Icon, Pager } from '../ui';

const FLAGS = [['', 'Tất cả'], ['risk', 'Cần kèm cặp'], ['top', 'Giỏi (ĐTB ≥ 8)'], ['debt', 'Còn nợ học phí'], ['overdue', 'Nợ quá hạn'], ['watch', 'Đang theo dõi']] as const;

export default function StudentsTab() {
    const c = useBgh(); const [q, setQ] = useState(''); const [dq, setDq] = useState(''); const [grade, setGrade] = useState(0); const [cls, setCls] = useState(0);
    const [hl, setHl] = useState(''); const [hk, setHk] = useState(''); const [flag, setFlag] = useState(''); const [sort, setSort] = useState('name'); const [page, setPage] = useState(1); const per = 25;
    useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
    const f = { q: dq, grade, class_id: cls, hl, hk, flag, sort };
    const a = useLoad(() => bghApi.students(c.scope, f, page, per), [dq, grade, cls, hl, hk, flag, sort, page]);
    const set = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };
    return (
        <div className={s.stack}>
            <div className={s.filters}>
                <div className={s.searchBox}><input className={s.input} placeholder="Tìm theo tên hoặc mã học sinh…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <GradeSelect value={grade} onChange={set((v: number) => { setGrade(v); setCls(0); })} />
                <ClassSelect value={cls} grade={grade} onChange={set(setCls)} />
                <select className={s.input} value={hl} onChange={(e) => set(setHl)(e.target.value)} aria-label="Học lực"><option value="">Mọi học lực</option>{c.lk.hl.map((x) => <option key={x}>{x}</option>)}</select>
                <select className={s.input} value={hk} onChange={(e) => set(setHk)(e.target.value)} aria-label="Hạnh kiểm"><option value="">Mọi hạnh kiểm</option>{c.lk.hk.map((x) => <option key={x}>{x}</option>)}</select>
                <select className={s.input} value={sort} onChange={(e) => set(setSort)(e.target.value)} aria-label="Sắp xếp"><option value="name">Theo lớp, tên</option><option value="avg_desc">ĐTB cao → thấp</option><option value="avg_asc">ĐTB thấp → cao</option><option value="debt">Nợ nhiều nhất</option></select>
            </div>
            <div className={s.statusTabs}>{FLAGS.map(([k, l]) => <button key={k} className={`${s.chipBtn} ${flag === k ? s.chipBtnOn : ''}`} onClick={() => { setFlag(k); setPage(1); }}>{l}</button>)}<span className={s.grow} /><ExportBtn type="students" params={f} label="Xuất danh sách" /></div>
            <Loading a={a} h={420}>
                {a.data && (
                    <Card title={`${num(a.data.total)} học sinh`} sub="Bấm vào một học sinh để xem hồ sơ, bảng điểm, học phí và ghi chú theo dõi" flush>
                        <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Học sinh</th><th>Lớp</th><th>GVCN</th><th className={s.r}>ĐTB</th><th className={s.r}>Thấp nhất</th><th>Học lực</th><th>Hạnh kiểm</th><th className={s.r}>Còn nợ</th><th /></tr></thead><tbody>
                        {a.data.rows.map((x) => <tr key={x.id} className={s.click} onClick={() => c.openStudent(x.id)}>
                            <td><b>{x.name}</b><span className={s.sub}>{x.code} · {x.gender}</span></td><td>{x.class_name}</td><td>{x.homeroom ?? '—'}</td><td className={s.r}><Score v={x.avg} /></td><td className={s.r}><Score v={x.min} /></td><td><HlChip v={x.hl} /></td><td><HkChip v={x.hk} /></td>
                            <td className={`${s.r} ${x.debt > 0 ? s.neg : ''}`}>{x.debt > 0 ? num(x.debt) : '—'}</td>
                            <td className={s.actions}>{x.watching > 0 ? <Chip tone="info">Theo dõi</Chip> : c.me.can_admin && <button className={s.btnSm} onClick={(e) => { e.stopPropagation(); c.openWatch(x.id); }}><Icon name="eye" size={12} /> Theo dõi</button>}</td></tr>)}
                        {!a.data.rows.length && <tr><td colSpan={9} className={s.muted}>Không có học sinh phù hợp bộ lọc.</td></tr>}</tbody></table></div>
                        <div style={{ padding: '0 18px 12px' }}><Pager page={page} per={per} total={a.data.total} onPage={setPage} /></div>
                    </Card>
                )}
            </Loading>
        </div>
    );
}