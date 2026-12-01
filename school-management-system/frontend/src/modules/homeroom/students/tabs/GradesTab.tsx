'use client';

import s from '../students.module.css';
import { avgTone, conductTone, RANK_META } from '../format';
import type { StudentDetail } from '../types';
import { Badge, Empty } from '../ui';

export default function GradesTab({ d }: { d: StudentDetail }) {
    const g = d.grades;
    const c = d.conduct;

    if (!g.rows.length && !c) {
        return <Empty icon="book" title="Chưa có điểm số" text="Điểm trung bình môn sẽ xuất hiện khi giáo viên bộ môn nhập điểm." />;
    }

    const cell = (v: number | null) => (v === null ? <span className={s.dim}>—</span> : <b className={s['x_' + avgTone(v)]}>{v}</b>);

    return (
        <div className={s.tabGrid}>
            <div className={s.colMain}>
                <section className={s.block}>
                    <h4>Điểm trung bình các môn</h4>
                    <div className={s.tableWrap}>
                        <table className={`${s.table} ${s.tableSm}`}>
                            <thead>
                            <tr><th>Môn học</th><th className={s.num}>HK1</th><th className={s.num}>HK2</th><th className={s.num}>Cả năm</th><th className={s.wBar}>Mức điểm</th></tr>
                            </thead>
                            <tbody>
                            {g.rows.map((r) => (
                                <tr key={r.name}>
                                    <td><b>{r.name}</b></td>
                                    <td className={s.num}>{cell(r.hk1)}</td>
                                    <td className={s.num}>{cell(r.hk2)}</td>
                                    <td className={s.num}>{cell(r.avg)}</td>
                                    <td>
                                            <span className={s.rateTrack}>
                                                <i className={s['bg_' + avgTone(r.avg)]} style={{ width: `${Math.max(0, Math.min(100, (r.avg ?? 0) * 10))}%` }} />
                                            </span>
                                    </td>
                                </tr>
                            ))}
                            {g.rows.length === 0 && <tr><td colSpan={5} className={s.dim}>Chưa có điểm môn nào.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            <aside className={s.colSide}>
                <section className={s.block}>
                    <h4>Tổng kết học lực</h4>
                    <div className={s.bigStat}>
                        <b className={g.avg === null ? s.dim : s['x_' + avgTone(g.avg)]}>{g.avg ?? '—'}</b>
                        <span>Điểm trung bình</span>
                    </div>
                    <dl className={s.info}>
                        <div><dt>Học lực</dt><dd>{g.rank ? <Badge tone={RANK_META[g.rank].tone}>{RANK_META[g.rank].label}</Badge> : '—'}</dd></div>
                        <div><dt>Xếp hạng trong lớp</dt><dd>{g.class_pos ? `${g.class_pos} / ${g.class_total}` : '—'}</dd></div>
                    </dl>
                </section>

                <section className={s.block}>
                    <h4>Hạnh kiểm</h4>
                    {!c ? <p className={s.dim}>Chưa xếp loại hạnh kiểm.</p> : (
                        <dl className={s.info}>
                            <div><dt>Học kỳ 1</dt><dd>{c.hk1 ? <Badge tone={conductTone(c.hk1)}>{c.hk1}</Badge> : '—'}</dd></div>
                            <div><dt>Học kỳ 2</dt><dd>{c.hk2 ? <Badge tone={conductTone(c.hk2)}>{c.hk2}</Badge> : '—'}</dd></div>
                            <div><dt>Cả năm</dt><dd>{c.year_result ? <Badge tone={conductTone(c.year_result)}>{c.year_result}</Badge> : '—'}</dd></div>
                        </dl>
                    )}
                </section>
            </aside>
        </div>
    );
}