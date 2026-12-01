'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi } from '../api';
import { useAcc } from '../ctx';
import { pct, rateTone, vnd } from '../format';
import type { ClassRow, DebtPage, GradeRow } from '../types';
import { Bar, Card, Chip, Empty, ErrorBox, Icon, Modal, Skeleton, useAsync } from '../ui';

/** Thu theo lớp — liên kết với giáo viên chủ nhiệm để đôn đốc. */
export default function ClassesTab() {
    const acc = useAcc(); const st = useAsync<{ items: ClassRow[]; by_grade: GradeRow[] }>();
    const [term, setTerm] = useState(''); const [grade, setGrade] = useState(''); const [sel, setSel] = useState<ClassRow | null>(null);
    const load = () => st.run(() => accApi.classes(acc.yearId, term));
    useEffect(() => { load(); }, [acc.yearId, acc.tick, term]); // eslint-disable-line react-hooks/exhaustive-deps
    const target = Number(acc.lk.settings.target_rate) || 95;
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    if (!st.data) return <Skeleton h={360} />;
    const rows = st.data.items.filter((c) => !grade || c.grade === Number(grade));
    return (
        <div className={s.stack}>
            <div className={s.stats3}>{st.data.by_grade.map((g) => <div key={g.grade} className={s.statPlain}><em>Khối {g.grade} · {g.students} HS</em><b>{pct(g.rate)}</b><Bar value={g.rate} tone={rateTone(g.rate, target)} target={target} /></div>)}</div>
            <Card title="Tình hình thu theo lớp" sub="Bấm vào lớp để xem danh sách học sinh còn nợ" right={<><select className={s.input} value={grade} onChange={(e) => setGrade(e.target.value)}><option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select><select className={s.input} value={term} onChange={(e) => setTerm(e.target.value)}><option value="">Cả năm học</option>{Object.entries(acc.lk.terms).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></>}>
                {rows.length === 0 ? <Empty icon="users" title="Không có lớp phù hợp" /> : (
                    <div className={s.classGrid}>{rows.map((c) => (
                        <button key={c.id} className={s.classCard} onClick={() => setSel(c)}>
                            <div className={s.classTop}><b>{c.name}</b><Chip tone={rateTone(c.rate, target)}>{pct(c.rate)}</Chip></div>
                            <small>GVCN {c.homeroom ?? '—'}</small>
                            <Bar value={c.rate} tone={rateTone(c.rate, target)} target={target} />
                            <div className={s.classFoot}><span>{c.owing}/{c.students} HS nợ</span><b className={c.balance > 0 ? s.neg : s.pos}>{c.balance > 0 ? vnd(c.balance) : 'Đủ'}</b></div>
                        </button>))}</div>
                )}
            </Card>
            {sel && <ClassModal c={sel} term={term} onClose={() => setSel(null)} />}
        </div>
    );
}

function ClassModal({ c, term, onClose }: { c: ClassRow; term: string; onClose: () => void }) {
    const acc = useAcc(); const st = useAsync<DebtPage>();
    useEffect(() => { st.run(() => accApi.debts(acc.yearId, { class_id: c.id, term, sort: 'balance', dir: 'desc' }, 1, 100)); }, [c.id, term, acc.yearId, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const d = st.data;
    return (
        <Modal wide title={`Lớp ${c.name} — học sinh còn nợ`} sub={`GVCN ${c.homeroom ?? '—'} · ${c.owing}/${c.students} học sinh còn nợ · ${vnd(c.balance)}`} onClose={onClose}
               foot={<>{acc.me.can_write && d && d.items.length > 0 && <button className={`${s.btn} ${s.primary}`} onClick={() => { onClose(); acc.remind(d.items.map((x) => x.id)); }}><Icon name="bell" size={15} /> Nhắc nợ cả lớp ({d.items.length})</button>}<button className={s.btn} onClick={onClose}>Đóng</button></>}>
            {st.error ? <ErrorBox message={st.error} /> : !d ? <Skeleton h={200} /> : d.items.length === 0 ? <Empty icon="check" title="Cả lớp đã nộp đủ" /> : (
                <table className={s.table}><thead><tr><th>Học sinh</th><th className={s.r}>Còn nợ</th><th className={s.r}>Quá hạn</th></tr></thead>
                    <tbody>{d.items.map((r) => <tr key={r.id} className={s.click} onClick={() => { onClose(); acc.openStudent(r.id); }}><td><b>{r.full_name}</b><small className={s.sub}>{r.code}</small></td><td className={`${s.r} ${s.neg}`}><b>{vnd(r.balance)}</b></td><td className={s.r}>{r.days_overdue ? r.days_overdue + ' ngày' : '—'}</td></tr>)}</tbody></table>
            )}
        </Modal>
    );
}