'use client';

import { useState } from 'react';
import s from '../bgh.module.css';
import { bghApi } from '../api';
import { Columns, Donut, HlChip, Rank, Score } from '../components/bits';
import { ClassSelect, ExportBtn, GradeSelect, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { pc, score } from '../format';
import type { ClassRow } from '../types';
import { Bar, Card, Chip, Icon } from '../ui';

export default function AcademicTab() {
    const c = useBgh(); const [grade, setGrade] = useState(0); const [cls, setCls] = useState(0); const [sub, setSub] = useState(0);
    const a = useLoad(() => bghApi.academic(c.scope, { grade, class_id: cls, subject_id: sub }), [grade, cls, sub]);
    const d = a.data;
    return (
        <div className={s.stack}>
            <div className={s.filters}>
                <GradeSelect value={grade} onChange={(v) => { setGrade(v); setCls(0); }} />
                <ClassSelect value={cls} grade={grade} onChange={setCls} />
                <select className={s.input} value={sub} onChange={(e) => setSub(Number(e.target.value))} aria-label="Môn học"><option value={0}>Tất cả môn</option>{c.lk.subjects.filter((x) => x.kind === 'score').map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <span className={s.grow} />
                <ExportBtn type="students" params={{ grade, class_id: cls }} label="Xuất danh sách học sinh" />
            </div>
            <Loading a={a} h={400}>
                {d && (
                    <>
                        <div className={s.grid2}>
                            <Card title="Phân bố học lực" sub={`${d.graded}/${d.total} học sinh có điểm · ĐTB ${score(d.avg)}`}><Donut data={d.hl} kind="hl" centre={score(d.avg)} sub="ĐTB chung" /></Card>
                            <Card title="Phổ điểm trung bình học sinh" sub="Số học sinh theo từng khoảng điểm"><Columns data={d.hist.map((h) => ({ label: h.label, value: h.count }))} /></Card>
                        </div>
                        <Card title="Điểm trung bình theo môn" sub="% ≥ 8,0 và % dưới 5,0 tính trên số học sinh có điểm môn" flush>
                            <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Môn</th><th className={s.r}>HS có điểm</th><th className={s.r}>ĐTB</th><th>% ≥ 8,0</th><th>% &lt; 5,0</th></tr></thead><tbody>
                            {d.by_subject.map((x) => <tr key={x.id}><td><b>{x.name}</b></td><td className={s.r}>{x.n}</td><td className={s.r}><Score v={x.avg} /></td><td style={{ minWidth: 150 }}><div className={s.hbar}><Bar value={x.good_pct} tone="ok" /><b>{pc(x.good_pct)}</b></div></td><td style={{ minWidth: 150 }}><div className={s.hbar}><Bar value={x.weak_pct * 4} tone="danger" /><b>{pc(x.weak_pct)}</b></div></td></tr>)}</tbody></table></div>
                        </Card>
                        <div className={s.grid2}>
                            <Card title="Top 10 học sinh" sub="Điểm trung bình cao nhất trong phạm vi lọc" flush>
                                <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>#</th><th>Học sinh</th><th>Lớp</th><th className={s.r}>ĐTB</th></tr></thead><tbody>
                                {d.top.map((x, i) => <tr key={x.id} className={s.click} onClick={() => c.openStudent(x.id)}><td><Rank n={i + 1} /></td><td><b>{x.name}</b><span className={s.sub}>{x.code}</span></td><td>{x.class_name}</td><td className={s.r}><Score v={x.avg} /></td></tr>)}</tbody></table></div>
                            </Card>
                            <Card title={`Học sinh cần kèm cặp (${d.risk_total})`} sub="ĐTB dưới 5,0, từ 3 môn dưới 5,0 hoặc học lực Yếu/Kém" flush>
                                <div className={s.tableWrap} style={{ border: 0, maxHeight: 420, overflowY: 'auto' }}><table className={s.table}><thead><tr><th>Học sinh</th><th>Lớp</th><th className={s.r}>ĐTB</th><th className={s.r}>Môn &lt;5</th><th>Học lực</th><th /></tr></thead><tbody>
                                {d.risk.map((x) => <tr key={x.id}><td><button className={s.nameCell} onClick={() => c.openStudent(x.id)}>{x.name}<small>{x.code}</small></button></td><td>{x.class_name}</td><td className={s.r}><Score v={x.avg} /></td><td className={s.r}>{x.low}</td><td><HlChip v={x.hl} /></td><td className={s.actions}>{c.me.can_admin && (x.watching ? <Chip tone="info">Đang theo dõi</Chip> : <button className={s.btnSm} onClick={() => c.openWatch(x.id, 'hoc_luc')}><Icon name="eye" size={12} /> Theo dõi</button>)}</td></tr>)}
                                {!d.risk.length && <tr><td colSpan={6} className={s.muted}>Không có học sinh nào trong phạm vi này.</td></tr>}</tbody></table></div>
                            </Card>
                        </div>
                        <Card title="Kết quả từng lớp" sub="Bấm vào lớp để xem danh sách học sinh" flush>
                            <ClassTable rows={d.classes} />
                        </Card>
                    </>
                )}
            </Loading>
        </div>
    );
}

export function ClassTable({ rows }: { rows: ClassRow[] }) {
    const c = useBgh();
    return (
        <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Hạng</th><th>Lớp</th><th>GVCN</th><th className={s.r}>Sĩ số</th><th className={s.r}>ĐTB</th><th className={s.r}>Giỏi</th><th className={s.r}>Khá</th><th className={s.r}>TB</th><th className={s.r}>Yếu</th><th className={s.r}>% Khá–Giỏi</th></tr></thead><tbody>
        {rows.map((x) => <tr key={x.id} className={s.click} onClick={() => c.openClass(x.id)}><td><Rank n={x.rank} /></td><td><b>{x.name}</b></td><td>{x.homeroom ?? <span className={s.muted}>—</span>}</td><td className={s.r}>{x.size}</td><td className={s.r}><Score v={x.avg} /></td><td className={s.r}>{x.gioi}</td><td className={s.r}>{x.kha}</td><td className={s.r}>{x.tb}</td><td className={s.r}>{x.yeu}</td><td className={s.r}>{pc(x.good_pct)}</td></tr>)}</tbody></table></div>
    );
}