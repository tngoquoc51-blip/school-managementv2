'use client';

import { useState } from 'react';
import s from '../bgh.module.css';
import { bghApi } from '../api';
import { Rank, Score } from '../components/bits';
import { ExportBtn, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { GRADE_COLORS, pc } from '../format';
import { Card, Icon } from '../ui';

export default function TeachersTab() {
    const c = useBgh(); const [mode, setMode] = useState<'hr' | 'sub'>('hr'); const [q, setQ] = useState('');
    const a = useLoad(() => bghApi.teachers(c.scope), []); const d = a.data;
    const hr = (d?.homeroom ?? []).filter((x) => !q || (x.teacher + x.class_name).toLowerCase().includes(q.toLowerCase()));
    const sub = (d?.teaching ?? []).filter((x) => !q || (x.name + (x.main_subject ?? '')).toLowerCase().includes(q.toLowerCase()));
    return (
        <div className={s.stack}>
            <div className={s.filters}>
                <div className={s.statusTabs}>
                    <button className={`${s.chipBtn} ${mode === 'hr' ? s.chipBtnOn : ''}`} onClick={() => setMode('hr')}>Giáo viên chủ nhiệm ({d?.homeroom.length ?? '…'})</button>
                    <button className={`${s.chipBtn} ${mode === 'sub' ? s.chipBtnOn : ''}`} onClick={() => setMode('sub')}>Giáo viên bộ môn ({d?.teaching.length ?? '…'})</button>
                </div>
                <div className={s.searchBox}><input className={s.input} placeholder="Tìm giáo viên, lớp, môn…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <ExportBtn type="teachers" />
            </div>
            <Loading a={a} h={420}>
                {d && mode === 'hr' && (
                    <Card title="Kết quả theo giáo viên chủ nhiệm" sub="Mỗi GVCN phụ trách một lớp — đánh giá theo ĐTB, tỷ lệ học sinh yếu, hạnh kiểm và thu học phí của lớp" flush>
                        <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Hạng</th><th>Giáo viên chủ nhiệm</th><th>Lớp</th><th className={s.r}>HS</th><th className={s.r}>ĐTB</th><th className={s.r}>% Khá–Giỏi</th><th className={s.r}>% Yếu–Kém</th><th className={s.r}>% HK Tốt</th><th className={s.r}>HS cần kèm</th><th className={s.r}>HS nợ</th><th /></tr></thead><tbody>
                        {hr.map((x) => <tr key={x.class_id}><td><Rank n={x.rank} /></td><td><button className={s.nameCell} onClick={() => c.openTeacher(x.teacher_id)}>{x.teacher}<small>{x.code}</small></button></td>
                            <td><button className={s.link} onClick={() => c.openClass(x.class_id)}>{x.class_name}</button> <span className={s.gradeTag} style={{ ['--gc' as string]: GRADE_COLORS[x.grade] }}>K{x.grade}</span></td>
                            <td className={s.r}>{x.size}</td><td className={s.r}><Score v={x.avg} /></td><td className={s.r}>{pc(x.good_pct)}</td><td className={s.r}>{pc(x.weak_pct)}</td><td className={s.r}>{pc(x.conduct_good_pct)}</td><td className={s.r}>{x.at_risk}</td><td className={s.r}>{x.debtors}</td>
                            <td className={s.actions}>{c.me.can_admin && <button className={s.btnSm} onClick={() => c.openNotify(x.class_id)}><Icon name="send" size={12} /> Nhắn</button>}</td></tr>)}
                        {!hr.length && <tr><td colSpan={11} className={s.muted}>Không có kết quả.</td></tr>}</tbody></table></div>
                    </Card>
                )}
                {d && mode === 'sub' && (
                    <Card title="Kết quả theo giáo viên bộ môn" sub="ĐTB tính trên điểm môn mà giáo viên được phân công giảng dạy (các lớp của năm học đang chọn)" flush>
                        <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Giáo viên</th><th>Môn chính</th><th className={s.r}>Số lớp</th><th className={s.r}>Tiết/tuần</th><th className={s.r}>Chủ nhiệm</th><th className={s.r}>ĐTB môn</th><th className={s.r}>% ≥ 8,0</th><th className={s.r}>% &lt; 5,0</th></tr></thead><tbody>
                        {sub.map((x) => <tr key={x.id} className={s.click} onClick={() => c.openTeacher(x.id)}><td><b>{x.name}</b><span className={s.sub}>{x.code}</span></td><td>{x.main_subject ?? '—'}</td><td className={s.r}>{x.classes}</td><td className={s.r}>{x.periods_week || '—'}</td><td className={s.r}>{x.homeroom_classes || '—'}</td><td className={s.r}><Score v={x.avg} /></td><td className={s.r}>{pc(x.good_pct)}</td><td className={s.r}>{pc(x.weak_pct)}</td></tr>)}
                        {!sub.length && <tr><td colSpan={8} className={s.muted}>Không có kết quả.</td></tr>}</tbody></table></div>
                    </Card>
                )}
            </Loading>
        </div>
    );
}