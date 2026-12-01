'use client';

import { useEffect } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Card, Empty, ErrorBox, Skeleton, useAsync, useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { Ic, PtsChip, RankNo, Tone, errText } from '../components/bits';
import { useCp } from '../ctx';
import { AWARD_ICON, GROUP, KIND, P_STATUS, TIER, fmtD, moveText, moveTone, num, pts, range } from '../format';
import type { Report, Tier } from '../types';

export default function ReportsTab() {
    const cp = useCp(); const toast = useToast();
    const st = useAsync<Report>();
    const load = () => st.run(() => cpApi.report(cp.periodId));
    useEffect(() => { if (cp.periodId) load(); }, [cp.periodId, cp.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!cp.periodId) return <div className={s.card}><Empty icon="trophy" title="Chưa có kỳ thi đua" /></div>;
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    const d = st.data;
    if (!d) return <Skeleton h={420} />;
    const p = d.period;
    const exportCsv = async () => { try { await cpApi.exportCsv(p.id); toast('ok', 'Đã xuất file CSV'); } catch (e) { toast('err', errText(e)); } };

    return (
        <div className={s.stack}>
            <div className={`${c.toolbar} ${c.noPrint}`}>
                <div className={`${s.small} ${s.muted}`}>Báo cáo tổng hợp kỳ <b>{p.name}</b>{d.previous ? <> · so sánh với <b>{d.previous.name}</b></> : ' · chưa có kỳ trước để so sánh'}</div>
                <div className={c.right} />
                <button className={s.btn} onClick={exportCsv}><Ic name="download" size={15} /> Xuất CSV</button>
                <button className={`${s.btn} ${s.primary}`} onClick={() => window.print()}><Ic name="print" size={15} /> In báo cáo</button>
            </div>

            <div className={c.hero} style={{ background: undefined }}>
                <div>
                    <h2>BÁO CÁO THI ĐUA — {p.name.toUpperCase()}</h2>
                    <p>{KIND[p.kind]} · {range(p)} · {P_STATUS[p.status].label} · Năm học {cp.lk.year.label}</p>
                </div>
                <div className={c.heroStats}>
                    {(Object.keys(TIER) as Tier[]).map((t) => <div key={t} className={c.heroStat}><b>{d.tiers[t]}</b><span>{TIER[t].label}</span></div>)}
                </div>
            </div>

            {Object.entries(d.by_grade).map(([g, rows]) => (
                <Card key={g} title={`Khối ${g}`} sub={`${rows.length} lớp · xếp theo điểm trong khối`}>
                    <div className={s.tableWrap} style={{ border: 0 }}>
                        <table className={s.table}>
                            <thead><tr><th>Hạng khối</th><th>Lớp</th><th>GVCN</th><th>Cộng</th><th>Trừ</th><th>Tổng điểm</th><th>Xếp loại</th><th>Hạng trường</th><th>So kỳ trước</th></tr></thead>
                            <tbody>
                            {rows.map((r) => (
                                <tr key={r.id} className={s.clickable} onClick={() => cp.openClass(r.id)}>
                                    <td><RankNo n={r.rank_grade} /></td><td><b>{r.name}</b></td><td>{r.homeroom ?? '—'}</td>
                                    <td><span className={`${c.mini} ${c.pos}`}>{pts(r.plus)}</span></td><td><span className={`${c.mini} ${c.neg}`}>{pts(r.minus)}</span></td>
                                    <td><b className={c.total}>{num(r.total)}</b></td><td><Tone tone={TIER[r.tier].tone}>{TIER[r.tier].label}</Tone></td>
                                    <td>{r.rank}</td><td><Tone tone={moveTone(r.move)}>{moveText(r.move)}</Tone></td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            ))}

            <div className={`${s.grid} ${s.g2}`}>
                <Card title="Tiêu chí ảnh hưởng nhiều nhất" sub="Tổng điểm đã duyệt theo tiêu chí (trị tuyệt đối giảm dần)">
                    {d.criteria.length === 0 ? <Empty icon="list" title="Chưa có dữ liệu" /> : d.criteria.slice(0, 10).map((k) => (
                        <div key={k.code} className={c.flex} style={{ padding: '7px 0', borderBottom: '1px dashed var(--line)' }}>
                            <span className={c.critCode}>{k.code}</span>
                            <div className={c.grow}><div className={c.tdMain}>{k.name}</div><div className={c.tdSub}>{GROUP[k.group_key].label} · {k.times} lần</div></div>
                            <PtsChip v={k.pts} text={pts(k.pts)} />
                        </div>
                    ))}
                </Card>
                <Card title="Khen thưởng của kỳ" sub={`${d.awards.length} danh hiệu`}>
                    {d.awards.length === 0 ? <Empty icon="trophy" title="Chưa có khen thưởng" hint="Công bố kỳ để hệ thống tạo danh hiệu." /> : d.awards.map((a) => (
                        <div key={a.id} className={c.flex} style={{ padding: '7px 0', borderBottom: '1px dashed var(--line)' }}>
                            <span style={{ fontSize: 22 }}>{AWARD_ICON[a.award_type] ?? '🏅'}</span>
                            <div className={c.grow}><div className={c.tdMain}>{a.title}</div><div className={c.tdSub}>Lớp {a.class_name} · GVCN {a.homeroom ?? '—'}</div></div>
                            {a.total !== null && <b>{num(a.total)}</b>}
                        </div>
                    ))}
                </Card>
            </div>
            <div className={`${c.printOnly} ${s.small}`}>In ngày {fmtD(new Date().toISOString())} · Hệ thống quản lý trường THPT</div>
        </div>
    );
}