'use client';
import React, { useMemo, useState } from 'react';
import { download, get, qs } from './api';
import { Badge, Bar, Empty, ErrorBox, SEM_LABEL, Skeleton, fmt, scoreColor, signed, useLoad, useToast } from './ui';

export default function GradeTable({ ctx }: { ctx: any }) {
    const toast = useToast();
    const sem = ctx.sem as number;
    const [q, setQ] = useState('');
    const [filter, setFilter] = useState('all');
    const [sort, setSort] = useState('default');
    const { data, loading, error, reload } = useLoad(() => get('/grades' + qs({ year_id: ctx.yearId, semester: sem })), [ctx.yearId, sem]);
    const d: any = data?.data;

    const rows = useMemo(() => {
        let r: any[] = d?.rows || [];
        if (q.trim()) r = r.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()));
        if (filter === 'weak') r = r.filter((x) => x.view.tbm !== null && x.view.tbm < 5);
        if (filter === 'good') r = r.filter((x) => x.view.tbm !== null && x.view.tbm >= 8);
        if (filter === 'pending') r = r.filter((x) => x.state !== 'full');
        if (sort === 'high') r = [...r].sort((a, b) => (b.view.tbm ?? -1) - (a.view.tbm ?? -1));
        if (sort === 'low') r = [...r].sort((a, b) => (a.view.tbm ?? 99) - (b.view.tbm ?? 99));
        return r;
    }, [d, q, filter, sort]);

    const exportCsv = async () => {
        try { await download('/export' + qs({ year_id: ctx.yearId, semester: sem }), `bang-diem-${sem === 0 ? 'ca-nam' : 'hk' + sem}.csv`); toast('Đã xuất file CSV', 'ok'); }
        catch (e: any) { toast(e.message, 'err'); }
    };

    const txCols = Math.max(4, ...(d?.rows || []).map((x: any) => x.tx_count || 0));
    const t = d?.term;
    return (
        <div className="sg-grid">
            <div className="sg-card">
                <div className="sg-row" style={{ justifyContent: 'space-between' }}>
                    <div className="sg-seg">{[1, 2, 0].map((s) => <button key={s} className={sem === s ? 'on' : ''} onClick={() => ctx.setSem(s)}>{SEM_LABEL[s]}</button>)}</div>
                    <div className="sg-row">
                        <input className="sg-input" style={{ width: 220 }} placeholder="🔍 Tìm môn học…" value={q} onChange={(e) => setQ(e.target.value)} />
                        <select className="sg-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
                            <option value="all">Tất cả môn</option><option value="weak">Dưới 5.0</option><option value="good">Từ 8.0</option><option value="pending">Chưa đủ điểm</option>
                        </select>
                        <select className="sg-select" value={sort} onChange={(e) => setSort(e.target.value)}>
                            <option value="default">Theo chương trình</option><option value="high">Điểm cao → thấp</option><option value="low">Điểm thấp → cao</option>
                        </select>
                        <button className="sg-btn" onClick={exportCsv}>⬇ Xuất CSV</button>
                        <button className="sg-btn" onClick={() => ctx.go('print')}>🖨 In</button>
                    </div>
                </div>
                {t ? (
                    <div className="sg-row" style={{ marginTop: 14, gap: 26 }}>
                        <span>ĐTB: <b style={{ fontSize: 20, color: scoreColor(t.avg) }}>{fmt(t.avg)}</b></span>
                        <span>Xếp loại: <Badge text={t.level} /></span>
                        {t.rank ? <span>Hạng: <b>{t.rank}</b>/{t.ranked}</span> : null}
                        {t.class_avg !== null ? <span>TB lớp: <b>{fmt(t.class_avg)}</b></span> : null}
                        <span>Hạnh kiểm: <b>{t.conduct || '—'}</b></span>
                        <span className="sg-muted">Có điểm {t.filled}/{t.expected} môn</span>
                    </div>
                ) : null}
            </div>

            {loading ? <Skeleton h={420} /> : error ? <ErrorBox msg={error} onRetry={reload} /> : !rows.length ? <Empty icon="🔎" title="Không có môn nào phù hợp" /> : (
                <div className="sg-tablewrap">
                    <table className="sg-table">
                        <thead>
                        {sem === 0 ? (
                            <tr><th>Môn học</th><th>HK1</th><th>HK2</th><th>Cả năm</th><th>Thay đổi</th><th>TB lớp</th><th>Hạng môn</th><th>Xếp loại</th></tr>
                        ) : (
                            <tr><th>Môn học</th>{Array.from({ length: txCols }).map((_, i) => <th key={i}>TX{i + 1}</th>)}<th>Giữa kỳ</th><th>Cuối kỳ</th><th>TBM</th><th>TB lớp</th><th>Hạng môn</th><th>Xếp loại</th></tr>
                        )}
                        </thead>
                        <tbody>
                        {rows.map((x) => {
                            const h = x.hk1, h2 = x.hk2, cur = sem === 0 ? null : x['hk' + sem];
                            const cls = x.class;
                            return (
                                <tr key={x.subject_id} className="click" onClick={() => ctx.openSubject(x.subject_id, sem === 0 ? 1 : sem)}>
                                    <td><div className="sg-sub"><span className="sg-dot" style={{ background: x.color && x.color.startsWith('#') ? x.color : '#0b6fc2' }} />
                                        <div>{x.name}<div className="sg-muted" style={{ fontSize: 12.5, fontWeight: 500 }}>{x.teacher || ''}{x.kind === 'pass' ? ' · đánh giá nhận xét' : ''}</div></div></div></td>
                                    {sem === 0 ? (<>
                                        <td className="sg-score">{x.kind === 'pass' ? <Badge text={h.assessment} /> : fmt(h.tbm)}</td>
                                        <td className="sg-score">{x.kind === 'pass' ? <Badge text={h2.assessment} /> : fmt(h2.tbm)}</td>
                                        <td className="sg-tbm" style={{ color: scoreColor(x.view.tbm) }}>{x.kind === 'pass' ? <Badge text={x.view.assessment} /> : fmt(x.view.tbm)}</td>
                                        <td className={x.delta > 0 ? 'sg-up' : x.delta < 0 ? 'sg-down' : ''}><b>{x.delta === null ? '—' : signed(x.delta)}</b></td>
                                    </>) : (<>
                                        {Array.from({ length: txCols }).map((_, i) => <td key={i} className="sg-score" style={{ color: i < x.tx_count ? scoreColor(cur.tx[i]) : '#c5d3e3' }}>{i < x.tx_count ? fmt(cur.tx[i]) : ''}</td>)}
                                        <td className="sg-score" style={{ color: scoreColor(cur.gk) }}>{x.kind === 'pass' ? '' : fmt(cur.gk)}</td>
                                        <td className="sg-score" style={{ color: scoreColor(cur.ck) }}>{x.kind === 'pass' ? '' : fmt(cur.ck)}</td>
                                        <td className="sg-tbm" style={{ color: scoreColor(cur.tbm) }}>{x.kind === 'pass' ? <Badge text={cur.assessment} /> : fmt(cur.tbm)}</td>
                                    </>)}
                                    <td>{cls ? <span title={`Thấp nhất ${cls.min} · Cao nhất ${cls.max}`}>{fmt(cls.avg)} {cls.above !== null ? <small className={cls.above >= 0 ? 'sg-up' : 'sg-down'}>({signed(cls.above)})</small> : null}</span> : <span className="sg-muted">—</span>}</td>
                                    <td>{x.rank ? <b>{x.rank}</b> : '—'}{cls && x.rank ? <small className="sg-muted">/{cls.n}</small> : null}</td>
                                    <td><Badge text={x.level} /></td>
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>
                </div>
            )}
            <div className="sg-muted" style={{ fontSize: 13.5 }}>
                Công thức: TBM = (hệ số TX × tổng TX + hệ số GK × GK + hệ số CK × CK) ÷ tổng hệ số · Điểm cả năm = (HK1 + 2 × HK2) ÷ 3 · Bấm vào một môn để xem chi tiết, lịch sử sửa điểm và gửi thắc mắc.
            </div>
        </div>
    );
}