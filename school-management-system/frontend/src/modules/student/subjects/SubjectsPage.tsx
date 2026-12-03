// Đặt tại: frontend/src/modules/student/subjects/SubjectsPage.tsx
'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import './sb.css';
import { useCurrentStudent } from '@/hooks/useCurrentStudent';
import { sb } from './api';
import { SEM_LABEL, dmy, fmt, hm, rankTone, subjColor, tone } from './format';
import { Card, Ring, Skeleton, Toasts, useToasts } from './ui';
import SubjectDrawer from './SubjectDrawer';

const RANKS = ['Tất cả', 'Giỏi', 'Khá', 'Trung bình', 'Yếu'];
const SORTS: [string, string][] = [['order', 'Theo thứ tự môn'], ['high', 'Điểm cao → thấp'], ['low', 'Điểm thấp → cao'], ['drop', 'Giảm nhiều nhất'], ['rise', 'Tăng nhiều nhất']];

export default function SubjectsPage() {
    const { student } = useCurrentStudent();
    const toasts = useToasts();
    const [yearId, setYearId] = useState<number | null>(null);
    const [sem, setSem] = useState<number>(2);
    const [data, setData] = useState<any>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [tick, setTick] = useState(0);
    const [q, setQ] = useState('');
    const [rank, setRank] = useState('Tất cả');
    const [sort, setSort] = useState('order');
    const [view, setView] = useState<'grid' | 'table'>('grid');
    const [open, setOpen] = useState<{ id: number; tab?: string } | null>(null);
    const [exporting, setExporting] = useState(false);

    // đọc ?mon=… từ trang Bảng điểm (liên kết cũ)
    const [preMon, setPreMon] = useState<string | null>(null);
    useEffect(() => { try { setPreMon(new URLSearchParams(window.location.search).get('mon')); } catch { /* bỏ qua */ } }, []);

    useEffect(() => {
        let alive = true; setLoading(true); setError('');
        sb.overview(yearId, sem).then((x) => { if (!alive) return; setData(x); if (yearId === null && x.year) setYearId(x.year.id); })
            .catch((e) => alive && setError(e.message)).finally(() => alive && setLoading(false));
        return () => { alive = false; };
    }, [yearId, sem, tick]);

    useEffect(() => {
        if (preMon && data?.subjects) { const s = data.subjects.find((x: any) => x.name === preMon); if (s) setOpen({ id: s.subject_id }); setPreMon(null); }
    }, [preMon, data]);

    const notify = toasts.push;
    const reload = useCallback(() => setTick((t) => t + 1), []);
    const year = data?.year;
    const sum = data?.summary;
    const features = data?.features ?? {};

    const list = useMemo(() => {
        let r: any[] = data?.subjects ?? [];
        const kw = q.trim().toLowerCase();
        if (kw) r = r.filter((s) => s.name.toLowerCase().includes(kw) || (s.teacher ?? '').toLowerCase().includes(kw));
        if (rank !== 'Tất cả') r = r.filter((s) => s.rank === rank);
        const cmp: Record<string, (a: any, b: any) => number> = {
            high: (a, b) => (b.tbm ?? -1) - (a.tbm ?? -1), low: (a, b) => (a.tbm ?? 99) - (b.tbm ?? 99),
            drop: (a, b) => (a.delta ?? 99) - (b.delta ?? 99), rise: (a, b) => (b.delta ?? -99) - (a.delta ?? -99),
        };
        return cmp[sort] ? [...r].sort(cmp[sort]) : r;
    }, [data, q, rank, sort]);

    const openItem = open ? (data?.subjects ?? []).find((s: any) => s.subject_id === open.id) : null;
    const doExport = async () => {
        setExporting(true);
        try { await sb.exportCsv(year?.id ?? null); notify('ok', 'Đã tải bảng điểm (mở được bằng Excel).'); } catch (e: any) { notify('err', e.message); } finally { setExporting(false); }
    };

    return (
        <div className="sb">
            <header className="sb-hero">
                <div>
                    <p className="sb-eye">Góc học tập</p>
                    <h1>Chi tiết môn học</h1>
                    <p className="sub">{student?.full_name || 'Học sinh'}{year ? ` · Lớp ${year.class_name} · Năm học ${year.label.replace('-', ' – ')}` : ''} · {SEM_LABEL[sem]}</p>
                </div>
                <div className="sb-hacts">
                    {sum && <Ring value={sum.gpa} size={104} />}
                    <button className="sb-btn ghost" onClick={reload}>↻ Làm mới</button>
                    <button className="sb-btn ghost" onClick={() => window.print()}>🖨 In / PDF</button>
                    <button className="sb-btn" disabled={exporting || !year} onClick={doExport}>{exporting ? 'Đang xuất…' : '⬇ Xuất Excel (CSV)'}</button>
                </div>
            </header>

            <nav className="sb-tabs" aria-label="Điều hướng điểm số">
                <Link href="/student/grades">Bảng điểm</Link>
                <Link href="/student/grades/summary">Tổng kết học kỳ</Link>
                <Link href="/student/grades/subjects" className="on" aria-current="page">Chi tiết môn học</Link>
            </nav>

            {error && <div className="sb-err" role="alert">{error} <button className="sb-btn sm" onClick={reload}>Thử lại</button></div>}
            {loading && !data && <Skeleton rows={5} />}

            {data && (
                <>
                    <section className="sb-bar" aria-label="Chọn năm học và học kỳ">
                        <div className="sb-years" role="group" aria-label="Năm học">
                            {data.years.map((y: any) => (
                                <button key={y.id} className={`sb-year ${y.id === year?.id ? 'on' : ''}`} aria-pressed={y.id === year?.id} onClick={() => setYearId(y.id)}>
                                    {y.label.replace('-', ' – ')}<small>Lớp {y.class_name}</small>
                                </button>))}
                        </div>
                        <div className="sb-seg" role="group" aria-label="Học kỳ">
                            {[1, 2, 0].map((s) => <button key={s} className={sem === s ? 'on' : ''} aria-pressed={sem === s} onClick={() => setSem(s)}>{SEM_LABEL[s]}</button>)}
                        </div>
                    </section>

                    {sum && (
                        <div className="sb-kpis">
                            <div className={`sb-kpi ${tone(sum.gpa)}`}><i>🎓</i><div><span>Điểm trung bình</span><b>{fmt(sum.gpa)}</b>
                                <em>{sum.gpa_rank ?? 'Chưa có điểm'}{sum.delta !== null ? ` · ${sum.delta >= 0 ? '▲' : '▼'} ${Math.abs(sum.delta).toFixed(1)} so với kỳ trước` : ''}</em></div></div>
                            <div className="sb-kpi hi"><i>🏅</i><div><span>Môn đạt Giỏi</span><b>{sum.counts['Giỏi']}/{sum.scored}</b><em>{sum.counts['Khá']} Khá · {sum.counts['Trung bình']} Trung bình</em></div></div>
                            <div className={`sb-kpi ${sum.below_avg ? 'bad' : 'hi'}`}><i>⚠️</i><div><span>Môn dưới trung bình</span><b>{sum.below_avg}</b><em>{sum.below_avg ? 'Cần cải thiện' : 'Không có môn nào'}</em></div></div>
                            <div className="sb-kpi vi"><i>🎯</i><div><span>Mục tiêu đã đạt</span><b>{sum.goal_total ? `${sum.goal_met}/${sum.goal_total}` : '—'}</b><em>{sum.goal_total ? 'trên các môn đã đặt mục tiêu' : 'Mở một môn để đặt mục tiêu'}</em></div></div>
                            <div className={`sb-kpi ${sum.hw_open ? 'lo' : 'hi'}`}><i>📝</i><div><span>Bài tập chờ nộp</span><b>{sum.hw_open}</b><em>Nghỉ không phép: {sum.absent} tiết</em></div></div>
                            {sum.conduct && <div className="sb-kpi"><i>😊</i><div><span>Hạnh kiểm</span><b style={{ fontSize: 21 }}>{sum.conduct}</b><em>{SEM_LABEL[sem]}</em></div></div>}
                        </div>
                    )}

                    <div className="sb-cols sb-c32">
                        <Card title="Thông báo học tập" right={<span className="sb-meta">Bấm để mở chi tiết môn</span>}>
                            <div className="sb-alerts">
                                {data.alerts.length === 0 ? <div className="sb-ok">✅ Không có cảnh báo nào. Mọi thứ đang ổn!</div> : data.alerts.map((a: any, i: number) => (
                                    <button key={i} className={`sb-alert ${a.level}`} onClick={() => setOpen({ id: a.subject_id, tab: a.title.includes('bài tập') ? 'study' : a.title.includes('mục tiêu') ? 'sim' : 'scores' })}>
                                        <i>{a.level === 'danger' ? '🔴' : a.level === 'warn' ? '🟠' : a.level === 'ok' ? '🟢' : '🔵'}</i><div><b>{a.title}</b><span>{a.text}</span></div>
                                    </button>))}
                            </div>
                        </Card>
                        <Card title={data.exams.upcoming.length ? 'Lịch thi sắp tới' : 'Lịch thi gần nhất'}>
                            {(data.exams.upcoming.length ? data.exams.upcoming : data.exams.recent).length === 0 ? <div className="sb-empty">Chưa có lịch thi.</div> : (
                                <div className="sb-rows">{(data.exams.upcoming.length ? data.exams.upcoming : data.exams.recent).map((e: any, i: number) => (
                                    <button key={i} className="sb-row" style={{ cursor: 'pointer', textAlign: 'left', font: 'inherit' }} onClick={() => setOpen({ id: e.subject_id, tab: 'study' })}>
                                        <div><b>{e.subject}</b><span className="s">{e.period_name} · {hm(e.start_time)} · {e.duration_minutes} phút</span></div><span className="sb-tag w">{dmy(e.exam_date)}</span></button>))}</div>
                            )}
                        </Card>
                    </div>

                    <section className="sb-card">
                        <div className="sb-tool" style={{ marginBottom: 16 }}>
                            <input className="sb-in" type="search" placeholder="🔍 Tìm môn hoặc giáo viên…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 230 }} aria-label="Tìm môn học" />
                            <div className="sb-chips" role="group" aria-label="Lọc theo xếp loại">{RANKS.map((r) => <button key={r} className={`sb-chip ${rank === r ? 'on' : ''}`} onClick={() => setRank(r)}>{r}</button>)}</div>
                            <select className="sb-sel" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sắp xếp">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                            <div className="sb-seg" style={{ marginLeft: 'auto' }}><button className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')}>▦ Thẻ</button><button className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>☰ Bảng</button></div>
                        </div>

                        {data.subjects.length === 0 ? <div className="sb-empty">Chưa có môn học nào cho năm học này.</div> : list.length === 0 ? <div className="sb-empty">Không có môn nào phù hợp bộ lọc.</div> : view === 'grid' ? (
                            <div className="sb-grid">
                                {list.map((s) => {
                                    const pass = s.kind === 'pass';
                                    return (
                                        <button key={s.subject_id} className="sb-sc" style={{ ['--c' as any]: subjColor(s.color) }} onClick={() => setOpen({ id: s.subject_id })} aria-label={`Mở chi tiết môn ${s.name}`}>
                                            <div className="sb-sc-top"><h3>{s.name}</h3>{s.rank && <span className={`sb-badge ${rankTone(s.rank)}`}>{s.rank}</span>}</div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                <div className={`sb-score ${pass ? 'none' : tone(s.tbm)}`}>{pass ? '—' : fmt(s.tbm)}</div>
                                                {s.delta !== null && s.delta !== undefined && <span className={`sb-delta ${s.delta > 0 ? 'up' : s.delta < 0 ? 'down' : 'eq'}`}>{s.delta > 0 ? '▲' : s.delta < 0 ? '▼' : '＝'} {Math.abs(s.delta).toFixed(1)}</span>}
                                            </div>
                                            <p className="sb-meta">{pass ? 'Đánh giá Đạt / Chưa đạt' : SEM_LABEL[sem]}{s.teacher ? ` · GV ${s.teacher}` : ''}</p>
                                            {!pass && sem !== 0 && s.tx.length > 0 && (
                                                <div className="sb-comp"><div>Giữa kỳ<b>{fmt(s.gk)}</b></div><div>Cuối kỳ<b>{fmt(s.ck)}</b></div><div>TX TB<b>{s.tx.filter((v: any) => v !== null).length ? fmt(s.tx.filter((v: any) => v !== null).reduce((a: number, b: number) => a + b, 0) / s.tx.filter((v: any) => v !== null).length) : '—'}</b></div></div>
                                            )}
                                            {!pass && s.class && s.tbm !== null && (
                                                <div className="sb-vs"><span>So với lớp: TB lớp <b>{fmt(s.class.avg)}</b> · Hạng {s.class.rank}/{s.class.n}</span>
                                                    <div className="sb-track"><i style={{ width: `${(s.tbm / 10) * 100}%` }} /><s style={{ left: `${(s.class.avg / 10) * 100}%` }} />{s.goal !== null && <u style={{ left: `${(s.goal / 10) * 100}%` }} />}</div></div>
                                            )}
                                            <div className="sb-tags">
                                                {s.goal !== null && <span className={`sb-tag ${s.tbm !== null && s.tbm >= s.goal ? 'g' : 'w'}`}>🎯 Mục tiêu {fmt(s.goal)}</span>}
                                                {s.hw_open > 0 && <span className="sb-tag w">📝 {s.hw_open} bài chờ nộp</span>}
                                                {s.absent > 0 && <span className="sb-tag r">Nghỉ {s.absent} tiết</span>}
                                                {s.reviews_pending > 0 && <span className="sb-tag">⏳ {s.reviews_pending} yêu cầu xem lại</span>}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="sb-tw"><table className="sb-t">
                                <thead><tr><th>Môn học</th><th>Giáo viên</th><th className="n">Giữa kỳ</th><th className="n">Cuối kỳ</th><th className="n">TBM</th><th className="n">TB lớp</th><th className="n">Hạng</th><th>Xếp loại</th><th>Mục tiêu</th></tr></thead>
                                <tbody>{list.map((s) => (
                                    <tr key={s.subject_id} className="click" onClick={() => setOpen({ id: s.subject_id })}>
                                        <td><span className="sb-dot" style={{ background: subjColor(s.color) }} /><b>{s.name}</b></td><td>{s.teacher ?? '—'}</td>
                                        <td className="n">{fmt(s.gk)}</td><td className="n">{fmt(s.ck)}</td>
                                        <td className="n"><b className={`sb-score ${s.kind === 'pass' ? 'none' : tone(s.tbm)}`} style={{ fontSize: 19 }}>{s.kind === 'pass' ? '—' : fmt(s.tbm)}</b></td>
                                        <td className="n">{fmt(s.class?.avg)}</td><td className="n">{s.class?.rank ? `${s.class.rank}/${s.class.n}` : '—'}</td>
                                        <td>{s.rank ? <span className={`sb-badge ${rankTone(s.rank)}`}>{s.rank}</span> : '—'}</td><td>{s.goal !== null ? fmt(s.goal) : '—'}</td>
                                    </tr>))}</tbody>
                            </table></div>
                        )}
                        {features.goals === false && <p className="sb-note" style={{ marginTop: 14 }}>Các chức năng mục tiêu, ghi chú và xem lại điểm sẽ hoạt động sau khi quản trị viên chạy file <b>student_subjects.sql</b>.</p>}
                    </section>
                </>
            )}

            {open && openItem && year && (
                <SubjectDrawer item={openItem} yearId={year.id} sem={sem} notify={notify} onChanged={reload} onClose={() => setOpen(null)} initialTab={open.tab} />
            )}
            <Toasts items={toasts.items} onClose={toasts.close} />
        </div>
    );
}