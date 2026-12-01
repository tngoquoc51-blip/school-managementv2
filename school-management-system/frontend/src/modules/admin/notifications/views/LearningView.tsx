'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { getErrorMessage } from '@/modules/admin/categories/catalogApi';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Badge, EmptyState, ErrorState, Pagination, SkeletonRows } from '@/modules/admin/categories/components/ui';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../notices.module.css';
import { noticeApi } from '../noticeApi';
import { FOLLOW_META, LEVELS, LEVEL_COLOR, LEVEL_TONE, RISK_META, SEMESTERS, fmtScore, initials, scoreClass } from '../constants';
import type { HomeroomCard, Integrity, LearningSummary, Lookups, Meta, TrackRow } from '../types';
import NIcon from '../components/NIcon';
import { Donut } from '../components/Charts';
import ClassLearningDrawer from '../components/ClassLearningDrawer';
import StudentLearningDrawer from '../components/StudentLearningDrawer';
import IntegrityModal from '../components/IntegrityModal';

interface Props { lookups: Lookups; yearId: number; refreshKey: number; onOpenNotice: (id: number) => void; onCompose: (preset: { studentId: number }) => void; onChanged: () => void }

export default function LearningView({ lookups, yearId, refreshKey, onOpenNotice, onCompose, onChanged }: Props) {
    const fb = useFeedback();
    const [sem, setSem] = useState(3);
    const [tab, setTab] = useState<'homeroom' | 'students'>('homeroom');
    const [sum, setSum] = useState<LearningSummary | null>(null);
    const [cards, setCards] = useState<HomeroomCard[]>([]);
    const [err, setErr] = useState<string | null>(null);
    const [classId, setClassId] = useState<number | null>(null);
    const [studentId, setStudentId] = useState<number | null>(null);
    const [integ, setInteg] = useState<Integrity | null>(null);
    const [busy, setBusy] = useState(false);
    const [tick, setTick] = useState(0);

    // bảng học sinh
    const [rows, setRows] = useState<TrackRow[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [loading, setLoading] = useState(false);
    const [q, setQ] = useState('');
    const [fClass, setFClass] = useState('');
    const [fGrade, setFGrade] = useState('');
    const [fLevel, setFLevel] = useState('');
    const [fRisk, setFRisk] = useState('');
    const [fFollow, setFFollow] = useState('');
    const [sort, setSort] = useState('school_rank');
    const [page, setPage] = useState(1);
    const [per, setPer] = useState(20);
    const dq = useDebounce(q, 300);

    const loadTop = useCallback(() => {
        setErr(null);
        Promise.all([noticeApi.learningSummary(yearId, sem), noticeApi.homerooms(yearId, sem)])
            .then(([a, b]) => { setSum(a); setCards(b); }).catch((e) => setErr(getErrorMessage(e)));
    }, [yearId, sem]);
    useEffect(loadTop, [loadTop, refreshKey, tick]);

    const loadRows = useCallback(() => {
        if (tab !== 'students') return;
        setLoading(true);
        noticeApi.learningStudents({ year_id: yearId, semester: sem, search: dq, class_id: fClass, grade: fGrade, level: fLevel, risk: fRisk, follow: fFollow, sort, page, per_page: per })
            .then((r) => { setRows(r.items); setMeta(r.meta); }).catch((e) => fb.error('Không tải được danh sách', getErrorMessage(e))).finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, yearId, sem, dq, fClass, fGrade, fLevel, fRisk, fFollow, sort, page, per, tick, refreshKey]);
    useEffect(loadRows, [loadRows]);

    const changed = () => { setTick((t) => t + 1); onChanged(); };

    const sync = async () => {
        setBusy(true);
        try {
            const r = await noticeApi.syncLearning(yearId);
            setInteg(r.integrity); fb.success('Đã đồng bộ học lực', `${r.students} học sinh · ${r.rows} dòng theo dõi`); changed();
        } catch (e) { fb.error('Không đồng bộ được', getErrorMessage(e)); } finally { setBusy(false); }
    };
    const check = async () => { setBusy(true); try { setInteg(await noticeApi.integrity(yearId)); } catch (e) { fb.error('Không kiểm tra được', getErrorMessage(e)); } finally { setBusy(false); } };

    const alertFor = async (ids: number[], label: string) => {
        if (!ids.length) { fb.info('Không có học sinh cần cảnh báo'); return; }
        if (!(await fb.confirm({ title: `Gửi cảnh báo học tập cho ${ids.length} học sinh?`, message: `${label}. Mỗi học sinh nhận một thông báo riêng, nội dung lấy từ chính điểm của em đó; GVCN cũng được báo.`, confirmLabel: 'Gửi cảnh báo' }))) return;
        setBusy(true);
        try { const r = await noticeApi.sendAlerts(yearId, sem, ids, true); fb.success(`Đã tạo ${r.created} thông báo cá nhân`); changed(); }
        catch (e) { fb.error('Không gửi được', getErrorMessage(e)); } finally { setBusy(false); }
    };
    const alertClass = async (cid: number) => {
        const r = await noticeApi.learningStudents({ year_id: yearId, semester: sem, class_id: cid, risk: 'high', per_page: 100 });
        const w = await noticeApi.learningStudents({ year_id: yearId, semester: sem, class_id: cid, risk: 'watch', per_page: 100 });
        alertFor([...r.items, ...w.items].map((x) => x.student_id), 'Học sinh cần hỗ trợ / theo dõi của lớp');
    };
    const alertAllHigh = async () => {
        const ids: number[] = [];
        for (let p = 1; p < 20; p++) {
            const r = await noticeApi.learningStudents({ year_id: yearId, semester: sem, risk: 'high', per_page: 100, page: p });
            ids.push(...r.items.map((x) => x.student_id));
            if (p >= r.meta.last_page) break;
        }
        alertFor(ids, 'Toàn bộ học sinh ở mức cần hỗ trợ ngay');
    };
    const digest = async (ids: number[]) => {
        if (!(await fb.confirm({ title: ids.length === 1 ? 'Gửi báo cáo cho GVCN lớp này?' : `Gửi báo cáo tới ${ids.length} GVCN?`, message: 'Mỗi GVCN nhận danh sách học sinh cần theo dõi của chính lớp mình.', confirmLabel: 'Gửi báo cáo' }))) return;
        setBusy(true);
        try { const r = await noticeApi.sendDigest(yearId, sem, ids); fb.success(`Đã gửi ${r.created} báo cáo GVCN`); changed(); }
        catch (e) { fb.error('Không gửi được', getErrorMessage(e)); } finally { setBusy(false); }
    };

    if (err) return <ErrorState message={err} onRetry={loadTop} />;
    const empty = sum && sum.tracked === 0;

    return (
        <>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <div className={s.sem}>{SEMESTERS.map((x) => <button key={x.value} type="button" className={sem === x.value ? s.semOn : ''} onClick={() => { setSem(x.value); setPage(1); }}>{x.label}</button>)}</div>
                <span style={{ flex: 1 }} />
                <button className={c.btnSoft} disabled={busy} onClick={check}><NIcon name="shield" size={16} /> Kiểm tra trùng dữ liệu</button>
                <button className={c.btnSoft} disabled={busy} onClick={() => digest(cards.map((x) => x.class_id))}><NIcon name="mail" size={16} /> Báo cáo 18 GVCN</button>
                <button className={c.btnSoft} disabled={busy || !sum?.risk.high} onClick={alertAllHigh}><NIcon name="alert" size={16} /> Cảnh báo HS cần hỗ trợ</button>
                <button className={c.btnPrimary} disabled={busy} onClick={sync}><NIcon name="refresh" size={16} /> Đồng bộ học lực</button>
            </div>

            {!sum ? <div className={s.empty}>Đang tải…</div> : empty ? (
                <EmptyState icon="target" title="Chưa có dữ liệu theo dõi học lực" hint="Bấm “Đồng bộ học lực” để tính từ bảng điểm thật của từng học sinh." action={<button className={c.btnPrimary} onClick={sync}>Đồng bộ ngay</button>} />
            ) : (
                <>
                    <div className={s.kpis}>
                        <div className={s.kpi} style={{ '--k': '#0b6aa2' } as React.CSSProperties}><small>Học sinh theo dõi</small><strong>{sum.tracked}</strong><span>/ {sum.enrolled} học sinh đang học</span></div>
                        <div className={s.kpi} style={{ '--k': '#059669' } as React.CSSProperties}><small>Điểm TB toàn trường</small><strong>{fmtScore(sum.avg)}</strong><span>{SEMESTERS.find((x) => x.value === sem)?.label}</span></div>
                        <button type="button" className={`${s.kpi} ${s.kpiBtn}`} style={{ '--k': '#dc2626' } as React.CSSProperties} onClick={() => { setTab('students'); setFRisk('high'); setPage(1); }}><small>Cần hỗ trợ ngay</small><strong>{sum.risk.high}</strong><span>bấm để xem danh sách</span></button>
                        <button type="button" className={`${s.kpi} ${s.kpiBtn}`} style={{ '--k': '#d97706' } as React.CSSProperties} onClick={() => { setTab('students'); setFRisk('watch'); setPage(1); }}><small>Cần theo dõi</small><strong>{sum.risk.watch}</strong><span>{sum.follow.open + sum.follow.contacted} đang được GVCN theo dõi</span></button>
                    </div>
                    <div className={s.grid2}>
                        <section className={s.card}>
                            <h3><NIcon name="award" /> Phân loại học lực</h3>
                            <Donut data={LEVELS.map((l) => ({ label: l, value: sum.levels.find((x) => x.label === l)?.count ?? 0, color: LEVEL_COLOR[l] }))} center={String(sum.tracked)} sub="học sinh" />
                        </section>
                        <section className={s.card}>
                            <h3><NIcon name="layers" /> Theo khối</h3>
                            {sum.by_grade.map((g) => <div key={g.grade} className={s.hbar}><span>Khối {g.grade}</span><div className={s.rate}><i style={{ width: `${g.avg * 10}%`, background: '#0b6aa2' }} /></div><b>{g.avg.toFixed(2)}</b></div>)}
                            <p className={s.muted} style={{ marginBottom: 0 }}>{sum.by_grade.map((g) => `Khối ${g.grade}: ${g.students} HS, ${g.high} cần hỗ trợ`).join(' · ')}</p>
                        </section>
                    </div>
                </>
            )}

            <div className={s.tabsRow}>
                <button type="button" className={`${s.tabBtn} ${tab === 'homeroom' ? s.tabOn : ''}`} onClick={() => setTab('homeroom')}>Giáo viên chủ nhiệm<em>{cards.length}</em></button>
                <button type="button" className={`${s.tabBtn} ${tab === 'students' ? s.tabOn : ''}`} onClick={() => setTab('students')}>Toàn bộ học sinh<em>{sum?.tracked ?? 0}</em></button>
            </div>

            {tab === 'homeroom' ? (
                <div className={s.hrGrid}>
                    {cards.map((k) => (
                        <button key={k.class_id} type="button" className={s.hrCard} onClick={() => setClassId(k.class_id)}>
                            <div className={s.hrHead}>
                                <span className={`${s.avatar} ${k.teacher_gender === 'Nam' ? s.avM : s.avF}`}>{k.teacher_name ? initials(k.teacher_name) : '?'}</span>
                                <div><b>Lớp {k.class_name}</b><small>GVCN: {k.teacher_name ?? 'Chưa phân công'}</small></div>
                                <div className={s.hrAvg}><strong>{fmtScore(k.avg)}</strong><small>TB lớp</small></div>
                            </div>
                            <div className={s.stack} title="Tốt / Khá / Đạt / Chưa đạt">
                                {LEVELS.map((l) => <i key={l} style={{ width: `${k.tracked ? (k.levels[l] / k.tracked) * 100 : 0}%`, background: LEVEL_COLOR[l] }} />)}
                            </div>
                            <div className={s.hrMeta}>
                                {LEVELS.map((l) => <Badge key={l} tone={LEVEL_TONE[l]}>{l} {k.levels[l]}</Badge>)}
                            </div>
                            <div className={s.hrMeta}>
                                <Badge tone={k.high ? 'danger' : 'success'}>{k.high} cần hỗ trợ</Badge>
                                <Badge tone={k.watch ? 'warning' : 'neutral'}>{k.watch} theo dõi</Badge>
                                <Badge tone="info">{k.following} đang xử lý</Badge>
                            </div>
                            <small className={s.muted}>{k.students} học sinh · {k.notices} thông báo · đọc {k.read_rate ?? 0}%</small>
                        </button>
                    ))}
                </div>
            ) : (
                <section className={c.panel}>
                    <div className={c.toolbar} style={{ flexWrap: 'wrap' }}>
                        <label className={c.search} style={{ flex: 1, minWidth: 220 }}><NIcon name="search" size={18} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Tìm học sinh theo tên, mã…" /></label>
                        <select className={c.select} value={fGrade} onChange={(e) => { setFGrade(e.target.value); setPage(1); }}><option value="">Mọi khối</option><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select>
                        <select className={c.select} value={fClass} onChange={(e) => { setFClass(e.target.value); setPage(1); }}><option value="">Mọi lớp</option>{lookups.classes.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
                        <select className={c.select} value={fLevel} onChange={(e) => { setFLevel(e.target.value); setPage(1); }}><option value="">Mọi học lực</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
                        <select className={c.select} value={fRisk} onChange={(e) => { setFRisk(e.target.value); setPage(1); }}><option value="">Mọi mức cảnh báo</option><option value="high">Cần hỗ trợ ngay</option><option value="watch">Cần theo dõi</option><option value="none">Bình thường</option></select>
                        <select className={c.select} value={fFollow} onChange={(e) => { setFFollow(e.target.value); setPage(1); }}><option value="">Mọi trạng thái xử lý</option>{Object.entries(FOLLOW_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                        <select className={c.select} value={sort} onChange={(e) => setSort(e.target.value)}><option value="school_rank">Xếp hạng trường</option><option value="avg_score">Điểm TB</option><option value="full_name">Tên</option><option value="class_name">Lớp</option><option value="trend">Xu hướng</option></select>
                        <button className={c.btnSoft} onClick={() => noticeApi.exportLearning({ year_id: yearId, semester: sem, search: dq, class_id: fClass, grade: fGrade, level: fLevel, risk: fRisk, follow: fFollow }).catch((e) => fb.error('Không xuất được', getErrorMessage(e)))}><NIcon name="download" size={16} /> CSV</button>
                    </div>
                    {loading ? <table className={c.table}><tbody><SkeletonRows rows={8} cols={7} /></tbody></table> : rows.length === 0 ? <EmptyState icon="search" title="Không có học sinh phù hợp" /> : (
                        <>
                            <div className={c.tableWrap}>
                                <table className={c.table}>
                                    <thead><tr><th>Học sinh</th><th>Lớp</th><th>Điểm TB</th><th>Học lực / HK</th><th>Hạng lớp · trường</th><th>Cảnh báo</th><th>Xử lý</th></tr></thead>
                                    <tbody>
                                    {rows.map((r) => (
                                        <tr key={r.student_id} style={{ cursor: 'pointer' }} onClick={() => setStudentId(r.student_id)}>
                                            <td><div className={s.titleCell}><span className={`${s.avatar} ${r.gender === 'Nam' ? s.avM : s.avF}`}>{initials(r.full_name)}</span><div><b>{r.full_name}</b><small>{r.code}</small></div></div></td>
                                            <td>{r.class_name}</td>
                                            <td><span className={`${s.score} ${s[scoreClass(r.avg_score)]}`}>{fmtScore(r.avg_score)}</span></td>
                                            <td>{r.academic_level ? <Badge tone={LEVEL_TONE[r.academic_level]}>{r.academic_level}</Badge> : '—'} <small className={s.muted}>{r.conduct ?? ''}</small></td>
                                            <td><span className={s.rank}>{r.class_rank ?? '—'}</span> · <span className={s.rank}>{r.school_rank ?? '—'}</span></td>
                                            <td><Badge tone={RISK_META[r.risk_level].tone}>{RISK_META[r.risk_level].label}</Badge></td>
                                            <td><Badge tone={FOLLOW_META[r.follow_status].tone}>{FOLLOW_META[r.follow_status].label}</Badge></td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                            {meta && <Pagination meta={meta} onPage={setPage} onPerPage={(v) => { setPer(v); setPage(1); }} />}
                        </>
                    )}
                </section>
            )}

            <ClassLearningDrawer classId={classId} semester={sem} onClose={() => setClassId(null)} onStudent={setStudentId} onDigest={(id) => digest([id])} onAlert={alertClass} />
            <StudentLearningDrawer studentId={studentId} yearId={yearId} semester={sem} onClose={() => setStudentId(null)} onChanged={changed} onNotify={(id) => { setStudentId(null); onCompose({ studentId: id }); }} onOpenNotice={onOpenNotice} />
            <IntegrityModal data={integ} onClose={() => setInteg(null)} onRecheck={check} busy={busy} />
        </>
    );
}