'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, cx, Empty, Icon, Segmented, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import AutoFillModal from './AutoFillModal';
import CellDrawer from './CellDrawer';
import { printGrid } from './exportTt';
import { Cell, cellStyle, Meta, SubjectRow, T, ViewData, WD } from './lib';

export interface Focus { mode: 'class' | 'teacher'; id: number; weekday?: number; period?: number; n: number }

export default function Workbench({ meta, reloadMeta, focus, rk }: { meta: Meta; reloadMeta: () => void; focus: Focus | null; rk: number }) {
    const { toast } = useFeedback();
    const locked = meta.settings.locked;
    const [mode, setMode] = useState<'class' | 'teacher'>('class');
    const [sel, setSel] = useState<number>(meta.classes[0]?.id ?? 0);
    const [view, setView] = useState<ViewData | null>(null);
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [paint, setPaint] = useState<SubjectRow | null>(null);
    const [drawer, setDrawer] = useState<{ weekday: number; period: number } | null>(null);
    const [auto, setAuto] = useState(false);
    const [flash, setFlash] = useState<string>('');
    const [busyCell, setBusyCell] = useState('');
    const drag = useRef<Cell | null>(null);
    const [over, setOver] = useState('');

    const load = useCallback(() => {
        if (!sel) return;
        setLoading(true); setErr('');
        T.view(mode, sel).then(setView).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không tải được thời khóa biểu.')).finally(() => setLoading(false));
    }, [mode, sel]);
    useEffect(() => { load(); }, [load, rk]);

    useEffect(() => {
        if (!focus) return;
        setMode(focus.mode); setSel(focus.id); setPaint(null);
        if (focus.weekday && focus.period) { const k = `${focus.weekday}-${focus.period}`; setFlash(k); setTimeout(() => setFlash(''), 3200); }
    }, [focus]);

    useEffect(() => {
        const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setPaint(null); };
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    }, []);

    const changeMode = (m: 'class' | 'teacher') => {
        setMode(m); setPaint(null); setView(null); setSearch('');
        setSel(m === 'class' ? meta.classes[0]?.id ?? 0 : meta.teachers.find((t) => t.load > 0)?.id ?? meta.teachers[0]?.id ?? 0);
    };

    const fail = (e: unknown, title: string) => toast({ tone: 'error', title, text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' });
    const refreshed = () => { load(); reloadMeta(); };

    const place = async (weekday: number, period: number, csId: number | null) => {
        if (!view || view.mode !== 'class') return;
        const key = `${weekday}-${period}`;
        setBusyCell(key);
        try {
            const r = await T.setCell(view.id, weekday, period, csId);
            r.warnings.forEach((w) => toast({ tone: 'warn', title: 'Lưu ý khi xếp tiết', text: w }));
            if (r.changed) toast({ tone: 'success', title: csId ? 'Đã xếp tiết' : 'Đã bỏ tiết', text: `${WD[weekday]} · tiết ${period}` });
            setDrawer(null); refreshed();
        } catch (e) { fail(e, 'Không xếp được tiết này'); } finally { setBusyCell(''); }
    };

    const drop = async (weekday: number, period: number) => {
        const src = drag.current; drag.current = null; setOver('');
        if (!src || !view || view.mode !== 'class' || locked) return;
        if (src.weekday === weekday && src.period === period) return;
        const filled = view.cells.some((c) => c.weekday === weekday && c.period === period);
        try {
            await T.move(view.id, src.weekday, src.period, weekday, period, filled);
            toast({ tone: 'success', title: filled ? 'Đã hoán đổi hai tiết' : 'Đã chuyển tiết', text: `${src.subject}: ${WD[src.weekday]} tiết ${src.period} → ${WD[weekday]} tiết ${period}` });
            refreshed();
        } catch (e) { fail(e, 'Không chuyển được tiết'); }
    };

    const cellOf = (w: number, p: number) => view?.cells.find((c) => c.weekday === w && c.period === p);
    const clickCell = (w: number, p: number) => {
        if (!view) return;
        const c = cellOf(w, p);
        if (view.mode === 'teacher') { if (c) { setMode('class'); setSel(c.class_id); setFlash(`${w}-${p}`); setTimeout(() => setFlash(''), 3200); } return; }
        if (locked) { toast({ tone: 'warn', title: 'Thời khóa biểu đang khóa', text: 'Mở khóa trong tab Cài đặt để chỉnh sửa.' }); return; }
        if (paint) { if (c && c.cs_id === paint.cs_id) return; void place(w, p, paint.cs_id); return; }
        setDrawer({ weekday: w, period: p });
    };

    const list = useMemo(() => {
        const s = search.trim().toLowerCase();
        if (mode === 'class') return meta.classes.filter((c) => !s || c.name.toLowerCase().includes(s));
        return meta.teachers.filter((t) => !s || t.name.toLowerCase().includes(s) || (t.subject ?? '').toLowerCase().includes(s));
    }, [mode, search, meta]);

    const conflicts = view?.cells.filter((c) => c.conflict).length ?? 0;
    const sum = view?.summary;
    const classRow = view?.mode === 'class' ? meta.classes.find((c) => c.id === view.id) : undefined;

    return (
        <div className="tt-work">
            {/* ---------- danh sách lớp / giáo viên ---------- */}
            <aside className="tt-rail">
                <Segmented value={mode} onChange={changeMode} options={[{ v: 'class', label: 'Theo lớp', icon: 'school' }, { v: 'teacher', label: 'Theo giáo viên', icon: 'users' }]} />
                <label className="gn-search"><Icon n="search" s={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={mode === 'class' ? 'Tìm lớp…' : 'Tìm giáo viên, môn…'} aria-label="Tìm" /></label>
                <div className="tt-list">
                    {mode === 'class' ? (list as Meta['classes']).map((c, i, arr) => (
                        <div key={c.id}>
                            {(i === 0 || arr[i - 1].grade !== c.grade) && <h6>Khối {c.grade}</h6>}
                            <button className={cx('tt-item', sel === c.id && 'on')} onClick={() => { setSel(c.id); setPaint(null); }}>
                                <b>{c.name}</b>
                                <span className="tt-meter"><i className={c.placed >= c.slots ? 'full' : c.placed >= c.required ? 'ok' : ''} style={{ width: `${Math.min(100, (c.placed / Math.max(1, c.slots)) * 100)}%` }} /></span>
                                <em>{c.placed}/{c.slots}</em>
                            </button>
                        </div>
                    )) : (list as Meta['teachers']).map((t) => (
                        <button key={t.id} className={cx('tt-item', 'tch', sel === t.id && 'on')} onClick={() => setSel(t.id)}>
                            <span><b>{t.name}</b><small>{t.subject ?? 'Chưa có môn chính'}</small></span>
                            <span className={cx('tt-load', t.load > meta.settings.max_teacher_periods && 'over', t.load === 0 && 'zero')}>{t.load}</span>
                        </button>
                    ))}
                    {list.length === 0 && <p className="gn-mu tt-none">Không có kết quả.</p>}
                </div>
            </aside>

            {/* ---------- lưới tuần ---------- */}
            <section className="tt-main">
                {err ? <Empty icon="alert" title="Không tải được" text={err} action={<Btn icon="refresh" onClick={load}>Thử lại</Btn>} /> : !view ? <Skeleton rows={4} h={90} /> : (
                    <>
                        <header className="tt-bar">
                            <div className="tt-bar-t"><h2>{view.title}</h2><p>{view.subtitle ?? ''}{classRow?.room ? ` · Phòng ${classRow.room}` : ''}</p></div>
                            <div className="tt-bar-a">
                                {view.mode === 'class' && <span className={cx('tt-chip', (sum?.placed ?? 0) >= (sum?.slots ?? 30) ? 'ok' : 'warn')}><Icon n="grid" s={14} />{sum?.placed}/{sum?.slots} ô</span>}
                                {view.mode === 'teacher' && <span className={cx('tt-chip', (sum?.total ?? 0) > (sum?.limit ?? 99) ? 'bad' : 'ok')}><Icon n="clock" s={14} />{sum?.total}/{sum?.limit} tiết/tuần</span>}
                                {conflicts > 0 && <span className="tt-chip bad"><Icon n="alert" s={14} />{conflicts} xung đột</span>}
                                {view.mode === 'class' && !locked && <Btn kind="soft" icon="spark" onClick={() => setAuto(true)}>Xếp tự động</Btn>}
                                <Btn icon="print" onClick={() => { if (!printGrid(view.title, `Năm học ${meta.year.label}`, view.cells, meta.periods, view.mode === 'teacher')) toast({ tone: 'warn', title: 'Trình duyệt chặn cửa sổ in' }); }}>In</Btn>
                            </div>
                        </header>

                        {locked && <div className="gn-banner warn"><Icon n="lock" s={18} /><p>Thời khóa biểu đang khóa{meta.settings.lock_note ? `: ${meta.settings.lock_note}` : ''}. Bạn chỉ xem được, mở khóa trong tab Cài đặt để chỉnh sửa.</p></div>}
                        {paint && (
                            <div className="tt-paint" style={cellStyle(paint.color, paint.subject)}>
                                <span className="tt-opt-dot" /><p><b>Đang tô: {paint.subject}</b> – {paint.teacher}. Bấm vào ô để xếp tiết, bấm Esc để thoát.</p>
                                <Btn size="sm" onClick={() => setPaint(null)}>Thoát chế độ tô</Btn>
                            </div>
                        )}

                        <div className={cx('tt-gridwrap', loading && 'busy')}>
                            <table className="tt-grid">
                                <thead><tr><th className="tt-corner">Tiết</th>{meta.weekdays.map((d) => <th key={d.weekday}>{d.label}</th>)}</tr></thead>
                                <tbody>
                                {meta.periods.map((p) => (
                                    <tr key={p.period}>
                                        <th className="tt-per"><b>Tiết {p.period}</b><span>{p.start}–{p.end}</span></th>
                                        {meta.weekdays.map((d) => {
                                            const c = cellOf(d.weekday, p.period); const key = `${d.weekday}-${p.period}`;
                                            const editable = view.mode === 'class' && !locked;
                                            return (
                                                <td key={key} className={cx(c ? 'has' : 'empty', c?.conflict && 'clash', flash === key && 'flash', over === key && 'over', busyCell === key && 'wait', paint && editable && 'paintable')}
                                                    style={c ? cellStyle(c.color, c.subject) : undefined}
                                                    onDragOver={(e) => { if (editable) { e.preventDefault(); setOver(key); } }} onDragLeave={() => setOver((o) => (o === key ? '' : o))} onDrop={(e) => { e.preventDefault(); void drop(d.weekday, p.period); }}>
                                                    <button className="tt-cell" onClick={() => clickCell(d.weekday, p.period)} draggable={!!c && editable}
                                                            onDragStart={(e) => { if (c) { drag.current = c; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', key); } }} onDragEnd={() => { drag.current = null; setOver(''); }}
                                                            aria-label={c ? `${c.subject} ${d.label} tiết ${p.period}` : `Ô trống ${d.label} tiết ${p.period}`}>
                                                        {c ? (<><b>{c.subject}</b><small>{view.mode === 'teacher' ? `Lớp ${c.class_name}` : c.teacher}</small>
                                                                {c.conflict && <span className="tt-warn" title={`Trùng với lớp ${c.conflict_with}`}><Icon n="alert" s={13} />Trùng {c.conflict_with}</span>}</>)
                                                            : (<span className="tt-plus"><Icon n="plus" s={16} />{view.mode === 'class' && !locked ? 'Xếp tiết' : '—'}</span>)}
                                                    </button>
                                                    {c && editable && <button className="tt-x" title="Bỏ tiết này" onClick={() => void place(d.weekday, p.period, null)}><Icon n="x" s={13} /></button>}
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                        {view.mode === 'class' && !locked && <p className="tt-hint"><Icon n="info" s={14} />Mẹo: kéo một ô thả sang ô khác để chuyển hoặc hoán đổi. Chọn môn ở bảng bên phải rồi bấm các ô để xếp nhanh.</p>}
                    </>
                )}
            </section>

            {/* ---------- bảng định mức / khối lượng ---------- */}
            <aside className="tt-side">
                {view?.mode === 'class' && sum?.subjects && (
                    <>
                        <h3>Định mức môn học</h3>
                        <ul className="tt-subj">
                            {sum.subjects.map((s) => (
                                <li key={s.cs_id}><button className={cx(paint?.cs_id === s.cs_id && 'on')} style={cellStyle(s.color, s.subject)} disabled={locked}
                                                          onClick={() => setPaint((p) => (p?.cs_id === s.cs_id ? null : s))}>
                                    <span className="tt-opt-dot" /><span className="tt-opt-main"><b>{s.subject}</b><em>{s.teacher}</em></span>
                                    <span className={cx('tt-qty', s.placed === s.required ? 'full' : s.placed > s.required ? 'over' : 'need')}>{s.placed}/{s.required}</span>
                                </button></li>
                            ))}
                        </ul>
                        <p className="gn-mu">Bấm một môn để bật chế độ tô nhanh.</p>
                    </>
                )}
                {view?.mode === 'teacher' && sum && (
                    <>
                        <h3>Khối lượng giảng dạy</h3>
                        <div className="tt-load-card">
                            <b>{sum.total}<small>/{sum.limit} tiết/tuần</small></b>
                            <div className="gn-bar"><i className={(sum.total ?? 0) > (sum.limit ?? 99) ? 'st-returned' : ''} style={{ width: `${Math.min(100, ((sum.total ?? 0) / Math.max(1, sum.limit ?? 24)) * 100)}%` }} /></div>
                        </div>
                        <h4>Theo ngày</h4>
                        <ul className="tt-days">{meta.weekdays.map((d) => <li key={d.weekday}><span>{d.label}</span><b>{sum.per_day?.[d.weekday] ?? 0}</b></li>)}</ul>
                        <h4>Các lớp đang dạy</h4>
                        <div className="tt-tags">{Object.entries(sum.classes ?? {}).map(([k, n]) => <span key={k} className="gn-chip">{k} · {n}</span>)}{Object.keys(sum.classes ?? {}).length === 0 && <p className="gn-mu">Chưa có tiết nào.</p>}</div>
                    </>
                )}
            </aside>

            {drawer && view?.mode === 'class' && (
                <CellDrawer classId={view.id} className={view.title.replace('Lớp ', '')} weekday={drawer.weekday} period={drawer.period} time={meta.periods.find((p) => p.period === drawer.period)?.start} onClose={() => setDrawer(null)} onPick={(cs) => void place(drawer.weekday, drawer.period, cs)} />
            )}
            {auto && view?.mode === 'class' && <AutoFillModal classId={view.id} className={view.title.replace('Lớp ', '')} onClose={() => setAuto(false)} onApplied={() => { setAuto(false); refreshed(); }} />}
        </div>
    );
}