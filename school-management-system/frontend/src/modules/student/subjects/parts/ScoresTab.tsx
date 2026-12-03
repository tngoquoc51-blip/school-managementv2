// Đặt tại: frontend/src/modules/student/subjects/parts/ScoresTab.tsx
'use client';
import { dmyHm, fmt, rankOf, rankTone, tone } from '../format';
import { Card } from '../ui';

export default function ScoresTab({ d }: { d: any }) {
    const sub = d.subject, w = d.weights;
    if (sub.kind === 'pass') {
        return (
            <Card title="Đánh giá môn học">
                <div className="sb-parts">
                    {d.semesters.map((s: any) => (
                        <div key={s.semester} className="sb-part fin"><span>Học kỳ {s.semester}</span><b className={`sb-score ${rankTone(s.assessment)}`} style={{ fontSize: 22 }}>{s.assessment ?? '—'}</b></div>
                    ))}
                </div>
                <p className="sb-meta" style={{ marginTop: 12 }}>Môn này đánh giá bằng nhận xét Đạt / Chưa đạt, không tính điểm trung bình.</p>
            </Card>
        );
    }
    const st = d.distribution.stat;
    const maxN = Math.max(1, ...d.distribution.buckets.map((b: any) => b.n));
    const yearAvg = d.semesters[0].tbm !== null && d.semesters[1].tbm !== null ? Math.round(((d.semesters[0].tbm + 2 * d.semesters[1].tbm) / 3) * 10) / 10 : null;
    return (
        <>
            {d.semesters.map((s: any) => (
                <Card key={s.semester} title={`Học kỳ ${s.semester}`} right={s.updated_at && <span className="sb-meta">Cập nhật {dmyHm(s.updated_at)}</span>}>
                    {s.grade_id === null ? <div className="sb-empty">Chưa có điểm học kỳ này.</div> : (
                        <>
                            <div className="sb-parts">
                                {[0, 1, 2, 3].map((i) => <div key={i} className="sb-part"><span>Thường xuyên {i + 1}</span><small>hệ số {w.tx}</small><b className={`sb-score ${tone(s.tx[i])}`} style={{ fontSize: 24 }}>{fmt(s.tx[i])}</b></div>)}
                                <div className="sb-part"><span>Giữa kỳ</span><small>hệ số {w.gk}</small><b className={`sb-score ${tone(s.gk)}`} style={{ fontSize: 24 }}>{fmt(s.gk)}</b></div>
                                <div className="sb-part"><span>Cuối kỳ</span><small>hệ số {w.ck}</small><b className={`sb-score ${tone(s.ck)}`} style={{ fontSize: 24 }}>{fmt(s.ck)}</b></div>
                                <div className="sb-part fin"><span>Trung bình môn</span><small>{rankOf(s.tbm) ?? ''}</small><b className={`sb-score ${tone(s.tbm)}`} style={{ fontSize: 28 }}>{fmt(s.tbm)}</b></div>
                            </div>
                            <div className="sb-formula" style={{ marginTop: 12 }}>
                                TBM = (tổng TX × {w.tx} + Giữa kỳ × {w.gk} + Cuối kỳ × {w.ck}) ÷ ({s.tx.filter((v: number | null) => v !== null).length * w.tx} + {w.gk} + {w.ck})
                            </div>
                        </>
                    )}
                </Card>
            ))}
            {yearAvg !== null && (
                <Card title="Điểm cả năm">
                    <div className="sb-parts"><div className="sb-part fin"><span>(HK1 + 2 × HK2) ÷ 3</span><small>{rankOf(yearAvg)}</small><b className={`sb-score ${tone(yearAvg)}`}>{fmt(yearAvg)}</b></div></div>
                </Card>
            )}
            <Card title="So với cả lớp" right={st && <span className="sb-meta">{st.n} học sinh có điểm</span>}>
                {!st ? <div className="sb-empty">Chưa đủ dữ liệu so sánh.</div> : (
                    <>
                        <div className="sb-parts" style={{ marginBottom: 14 }}>
                            <div className="sb-part fin"><span>Điểm của bạn</span><b style={{ fontSize: 24 }}>{st.rank ? `Hạng ${st.rank}/${st.n}` : '—'}</b></div>
                            <div className="sb-part"><span>Trung bình lớp</span><b>{fmt(st.avg)}</b></div>
                            <div className="sb-part"><span>Cao nhất</span><b>{fmt(st.max)}</b></div>
                            <div className="sb-part"><span>Thấp nhất</span><b>{fmt(st.min)}</b></div>
                        </div>
                        <div className="sb-hist">
                            {d.distribution.buckets.map((b: any) => (
                                <div key={b.l} className={b.mine ? 'me' : ''}>{b.n}<i style={{ height: `${(b.n / maxN) * 100}%`, minHeight: b.n ? 6 : 2 }} /><small>{b.l}{b.mine ? <><br />⬆ Bạn ở đây</> : ''}</small></div>
                            ))}
                        </div>
                        <p className="sb-meta" style={{ marginTop: 8 }}>Chỉ hiển thị số liệu thống kê của lớp, không hiển thị điểm của từng bạn.</p>
                    </>
                )}
            </Card>
            <Card title="Nhật ký điều chỉnh điểm">
                {d.changes.length === 0 ? <div className="sb-empty">Chưa có điều chỉnh điểm nào cho môn này.</div> : (
                    <div className="sb-rows">{d.changes.map((c: any, i: number) => (
                        <div key={i} className="sb-row">
                            <div><b>{c.column_label} (HK{c.semester}): {c.old_value ?? '—'} → {c.new_value ?? '—'}</b><span className="s">{c.reason || 'Không ghi lý do'} · {c.account_name}</span></div>
                            <span className="sb-meta">{dmyHm(c.created_at)}</span>
                        </div>))}</div>
                )}
            </Card>
        </>
    );
}