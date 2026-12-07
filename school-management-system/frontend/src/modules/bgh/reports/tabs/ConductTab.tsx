'use client';

import { useState } from 'react';
import s from '../bgh.module.css';
import { bghApi } from '../api';
import { Donut, HkChip, HlChip, Score } from '../components/bits';
import { ClassSelect, ExportBtn, GradeSelect, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { HK_COLOR, pc } from '../format';
import { Card, Icon } from '../ui';

export default function ConductTab() {
    const c = useBgh(); const [grade, setGrade] = useState(0); const [cls, setCls] = useState(0);
    const a = useLoad(() => bghApi.conduct(c.scope, { grade, class_id: cls }), [grade, cls]); const d = a.data;
    return (
        <div className={s.stack}>
            <div className={s.filters}>
                <GradeSelect value={grade} onChange={(v) => { setGrade(v); setCls(0); }} /><ClassSelect value={cls} grade={grade} onChange={setCls} /><span className={s.grow} /><ExportBtn type="conduct" params={{ grade, class_id: cls }} />
            </div>
            <Loading a={a} h={400}>
                {d && (<>
                    <div className={s.grid2}>
                        <Card title="Phân bố hạnh kiểm" sub={`${d.total} học sinh có xếp loại`}><Donut data={d.dist} kind="hk" centre={pc(d.dist[0]?.pct)} sub="hạnh kiểm Tốt" /></Card>
                        <Card title="Học lực × Hạnh kiểm" sub="Số học sinh ở từng ô — giúp phát hiện học sinh lệch (học khá nhưng hạnh kiểm thấp…)">
                            <div className={s.tableWrap}><table className={`${s.table} ${s.matrix}`}><thead><tr><th>Học lực \ Hạnh kiểm</th>{c.lk.hk.map((k) => <th key={k} style={{ color: HK_COLOR[k] }}>{k}</th>)}</tr></thead><tbody>
                            {d.matrix.map((r) => <tr key={String(r.hl)}><td style={{ textAlign: 'left' }}><b>{String(r.hl)}</b></td>{c.lk.hk.map((k) => <td key={k} className={Number(r[k]) > 0 && (k === 'Chưa đạt' || k === 'Đạt') ? s.cellHot : ''}>{String(r[k])}</td>)}</tr>)}</tbody></table></div>
                        </Card>
                    </div>
                    <Card title="Hạnh kiểm theo lớp" sub="Bấm vào lớp để xem chi tiết" flush>
                        <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Lớp</th><th>GVCN</th><th className={s.r}>HS</th>{c.lk.hk.map((k) => <th key={k} className={s.r}>{k}</th>)}<th className={s.r}>% Tốt</th></tr></thead><tbody>
                        {d.by_class.map((x) => <tr key={x.id} className={s.click} onClick={() => c.openClass(x.id)}><td><b>{x.name}</b></td><td>{x.homeroom ?? '—'}</td><td className={s.r}>{x.size}</td>{c.lk.hk.map((k) => <td key={k} className={`${s.r} ${k === 'Chưa đạt' && Number(x[k]) > 0 ? s.neg : ''}`}>{String(x[k])}</td>)}<td className={s.r}>{pc(x.good_pct)}</td></tr>)}</tbody></table></div>
                    </Card>
                    <Card title={`Học sinh hạnh kiểm Đạt / Chưa đạt (${d.students_total})`} sub="Chưa đạt hiển thị trước. Hiển thị tối đa 100 em." flush>
                        <div className={s.tableWrap} style={{ border: 0, maxHeight: 460, overflowY: 'auto' }}><table className={s.table}><thead><tr><th>Học sinh</th><th>Lớp</th><th>GVCN</th><th className={s.r}>ĐTB</th><th>Học lực</th><th>Hạnh kiểm</th><th /></tr></thead><tbody>
                        {d.students.map((x) => <tr key={x.id}><td><button className={s.nameCell} onClick={() => c.openStudent(x.id)}>{x.name}<small>{x.code}</small></button></td><td>{x.class_name}</td><td>{x.homeroom ?? '—'}</td><td className={s.r}><Score v={x.avg} /></td><td><HlChip v={x.hl} /></td><td><HkChip v={x.hk} /></td>
                            <td className={s.actions}>{c.me.can_admin && !x.watching && <button className={s.btnSm} onClick={() => c.openWatch(x.id, 'hanh_kiem')}><Icon name="eye" size={12} /> Theo dõi</button>}</td></tr>)}</tbody></table></div>
                    </Card>
                </>)}
            </Loading>
        </div>
    );
}