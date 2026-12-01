'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errData, errMsg, errStatus, gradeApi } from '../gradesService';
import { COLS, COL_LABEL, type ColKey, type Meta, type SaveRow, type Sheet, type SheetRow } from '../types';
import { BAND_LABEL, Dist, Empty, Ic, Modal, Skeleton, bandOf, cx, dt, downloadCsv, fmt1, fmt2, useToast } from '../ui';

export type Sel = { class_id: number; subject_id: number; semester: number };
type Edit = Partial<Record<ColKey, string>> & { assessment?: string | null };

const REASONS = ['Nhập nhầm điểm', 'Chấm lại bài kiểm tra', 'Phúc khảo theo đề nghị', 'Điều chỉnh theo biên bản của tổ chuyên môn'];

/** Chuyển chuỗi gõ vào thành số: null = để trống, 'bad' = sai, còn lại là số đã làm tròn 1 chữ số. */
function parseScore(s: string | undefined | null): number | null | 'bad' {
    if (s === undefined || s === null) return null;
    const t = String(s).trim().replace(',', '.');
    if (t === '') return null;
    if (!/^\d{1,2}(\.\d+)?$/.test(t)) return 'bad';
    const n = Number(t);
    return n < 0 || n > 10 ? 'bad' : Math.round(n * 10) / 10;
}
const orig = (r: SheetRow, c: ColKey) => r.grade[c];

function liveTbm(vals: Record<ColKey, number | null>): number | null {
    if (vals.gk === null || vals.ck === null) return null;
    const tx = [vals.tx1, vals.tx2, vals.tx3, vals.tx4].filter((x): x is number => x !== null);
    return Math.round(((tx.reduce((a, b) => a + b, 0) + 2 * vals.gk + 3 * vals.ck) / (tx.length + 5)) * 10) / 10;
}

export default function EntryView({ meta, sel, onSel, onOpenStudent, onUnlock, onDirty, onHistory }: {
    meta: Meta; sel: Sel | null; onSel: (s: Sel) => void; onOpenStudent: (id: number) => void;
    onUnlock: (s: Sel) => void; onDirty: (d: boolean) => void; onHistory: (s: Sel) => void;
}) {
    const toast = useToast();
    const [sheet, setSheet] = useState<Sheet | null>(null);
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState('');
    const [edits, setEdits] = useState<Record<number, Edit>>({});
    const [q, setQ] = useState('');
    const [filter, setFilter] = useState<'all' | 'missing' | 'low' | 'dirty'>('all');
    const [saving, setSaving] = useState(false);
    const [askReason, setAskReason] = useState(false);
    const [reason, setReason] = useState('');
    const [extraTx, setExtraTx] = useState(0);
    const refs = useRef<Record<string, HTMLInputElement | null>>({});

    const load = useCallback(async (s: Sel) => {
        setLoading(true); setErr('');
        try { setSheet(await gradeApi.sheet(s.class_id, s.subject_id, s.semester)); setEdits({}); }
        catch (e) { setErr(errMsg(e)); setSheet(null); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { if (sel) { setExtraTx(0); load(sel); } else setSheet(null); }, [sel?.class_id, sel?.subject_id, sel?.semester, load]); // eslint-disable-line

    const isPass = sheet?.subject.kind === 'pass';
    const canEdit = !!sheet?.can_edit;

    /* ---- Giá trị hiệu lực (đã gồm phần đang sửa) ---- */
    const eff = useCallback((r: SheetRow, c: ColKey): number | null | 'bad' => {
        const e = edits[r.student_id];
        return e && e[c] !== undefined ? parseScore(e[c]) : orig(r, c);
    }, [edits]);
    const effAssess = (r: SheetRow) => { const e = edits[r.student_id]; return e && e.assessment !== undefined ? e.assessment : r.grade.assessment; };
    const rowVals = useCallback((r: SheetRow) => {
        const v = {} as Record<ColKey, number | null>; let bad = false;
        COLS.forEach((c) => { const x = eff(r, c); if (x === 'bad') { bad = true; v[c] = null; } else v[c] = x; });
        return { v, bad };
    }, [eff]);
    const isDirtyCell = (r: SheetRow, c: ColKey) => { const e = edits[r.student_id]; if (!e || e[c] === undefined) return false; const p = parseScore(e[c]); return p === 'bad' || p !== orig(r, c); };

    const dirtyRows = useMemo(() => {
        if (!sheet) return [] as SheetRow[];
        return sheet.rows.filter((r) => isPass
            ? edits[r.student_id]?.assessment !== undefined && (edits[r.student_id]?.assessment ?? null) !== r.grade.assessment
            : COLS.some((c) => isDirtyCell(r, c)));
    }, [sheet, edits, isPass]); // eslint-disable-line
    const dirtyCount = dirtyRows.length;
    useEffect(() => { onDirty(dirtyCount > 0); }, [dirtyCount, onDirty]);
    useEffect(() => {
        if (!dirtyCount) return;
        const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h);
    }, [dirtyCount]);

    /* ---- Cột hiển thị ---- */
    const txShown = useMemo(() => {
        if (!sheet) return 0;
        let n = sheet.subject.required_tx;
        sheet.rows.forEach((r) => (['tx1', 'tx2', 'tx3', 'tx4'] as ColKey[]).forEach((c, i) => { if (r.grade[c] !== null && i + 1 > n) n = i + 1; }));
        return Math.min(4, Math.max(n, sheet.subject.required_tx + extraTx));
    }, [sheet, extraTx]);
    const cols: ColKey[] = useMemo(() => [...(['tx1', 'tx2', 'tx3', 'tx4'] as ColKey[]).slice(0, txShown), 'gk', 'ck'], [txShown]);

    /* ---- Dòng hiển thị theo tìm kiếm + bộ lọc ---- */
    const rows = useMemo(() => {
        if (!sheet) return [];
        const k = q.trim().toLowerCase();
        return sheet.rows.filter((r) => {
            if (k && !r.full_name.toLowerCase().includes(k) && !r.code.toLowerCase().includes(k)) return false;
            if (filter === 'dirty') return dirtyRows.includes(r);
            if (filter === 'missing') return isPass ? effAssess(r) === null : rowVals(r).v.gk === null || rowVals(r).v.ck === null;
            if (filter === 'low') { const t = liveTbm(rowVals(r).v); return t !== null && t < 5; }
            return true;
        });
    }, [sheet, q, filter, dirtyRows, rowVals, isPass]); // eslint-disable-line

    /* ---- Thống kê trực tiếp ---- */
    const stats = useMemo(() => {
        if (!sheet) return null;
        const dist: Record<string, number> = { excellent: 0, good: 0, average: 0, weak: 0, poor: 0 };
        let done = 0, sum = 0, n = 0, max: number | null = null, min: number | null = null, pass = 0, fail = 0;
        sheet.rows.forEach((r) => {
            if (isPass) { const a = effAssess(r); if (a) { done++; a === 'Đạt' ? pass++ : fail++; } return; }
            const t = liveTbm(rowVals(r).v);
            if (t !== null) { done++; sum += t; n++; dist[bandOf(t)]++; max = max === null ? t : Math.max(max, t); min = min === null ? t : Math.min(min, t); }
        });
        return { done, total: sheet.rows.length, avg: n ? sum / n : null, max, min, dist, pass, fail };
    }, [sheet, rowVals, isPass, edits]); // eslint-disable-line

    /* ---- Nhập liệu ---- */
    const setCell = (sid: number, c: ColKey, v: string) => {
        const r = sheet?.rows.find((x) => x.student_id === sid); if (!r) return;
        setEdits((p) => {
            const cur = { ...(p[sid] || {}), [c]: v };
            const same = COLS.every((k) => cur[k] === undefined || (parseScore(cur[k]) !== 'bad' && parseScore(cur[k]) === orig(r, k)));
            if (same) { const { [sid]: _, ...rest } = p; return rest; }
            return { ...p, [sid]: cur };
        });
    };
    const setAssess = (sid: number, v: string | null) => {
        const r = sheet?.rows.find((x) => x.student_id === sid); if (!r) return;
        setEdits((p) => {
            if (v === r.grade.assessment) { const { [sid]: _, ...rest } = p; return rest; }
            return { ...p, [sid]: { assessment: v } };
        });
    };
    const focusCell = (ri: number, ci: number) => { const el = refs.current[`${ri}:${ci}`]; if (el) { el.focus(); el.select(); } };
    const onKey = (e: React.KeyboardEvent<HTMLInputElement>, ri: number, ci: number) => {
        const t = e.currentTarget;
        if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); focusCell(Math.min(ri + 1, rows.length - 1), ci); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); focusCell(Math.max(ri - 1, 0), ci); }
        else if (e.key === 'ArrowRight' && t.selectionStart === t.value.length) { e.preventDefault(); focusCell(ri, Math.min(ci + 1, cols.length - 1)); }
        else if (e.key === 'ArrowLeft' && t.selectionStart === 0) { e.preventDefault(); focusCell(ri, Math.max(ci - 1, 0)); }
    };
    const onPaste = (e: React.ClipboardEvent<HTMLInputElement>, ri: number, ci: number) => {
        const text = e.clipboardData.getData('text');
        if (!/[\t\n]/.test(text.trim())) return; // dán 1 ô: để mặc định
        e.preventDefault();
        const lines = text.replace(/\r/g, '').split('\n').filter((l, i, a) => l !== '' || i < a.length - 1);
        let cnt = 0;
        lines.forEach((line, i) => line.split('\t').forEach((cell, j) => {
            const row = rows[ri + i], col = cols[ci + j];
            if (row && col) { setCell(row.student_id, col, cell.trim()); cnt++; }
        }));
        toast('info', 'Đã dán dữ liệu', `${cnt} ô được điền. Hãy kiểm tra rồi bấm Lưu.`);
    };

    /* ---- Lưu ---- */
    const needsReason = dirtyRows.some((r) => isPass ? r.grade.assessment !== null : COLS.some((c) => isDirtyCell(r, c) && orig(r, c) !== null));
    const collect = (): SaveRow[] => dirtyRows.map((r) => {
        const row: SaveRow = { student_id: r.student_id, version: r.grade.version };
        if (isPass) row.assessment = edits[r.student_id]?.assessment ?? null;
        else COLS.forEach((c) => { if (isDirtyCell(r, c)) { const p = parseScore(edits[r.student_id]![c]); row[c] = p === 'bad' ? null : p; } });
        return row;
    });
    const trySave = () => {
        if (!sheet || !canEdit || saving || !dirtyCount) return;
        if (!isPass) {
            const bad = sheet.rows.find((r) => COLS.some((c) => edits[r.student_id]?.[c] !== undefined && parseScore(edits[r.student_id]![c]) === 'bad'));
            if (bad) { toast('err', 'Có điểm không hợp lệ', `Kiểm tra điểm của ${bad.full_name}: chỉ nhập số từ 0 đến 10.`); setFilter('dirty'); return; }
        }
        if (needsReason) { setReason(''); setAskReason(true); return; }
        doSave('');
    };
    const doSave = async (why: string) => {
        if (!sel) return;
        setSaving(true);
        try {
            const res = await gradeApi.save({ ...sel, reason: why || undefined, rows: collect() });
            setAskReason(false);
            if (res.conflicts.length) toast('warn', `${res.conflicts.length} học sinh bị người khác sửa trước`, res.conflicts.map((c) => c.full_name).join(', ') + '. Bảng đã được tải lại, hãy nhập lại nếu cần.');
            if (res.saved) toast('ok', 'Đã lưu điểm', `${res.saved} học sinh · ${res.changes} thay đổi được ghi nhật ký.`);
            await load(sel);
        } catch (e) {
            const d = errData(e);
            if (d.need_reason) { setReason(''); setAskReason(true); }
            else { setAskReason(false); toast('err', errStatus(e) === 423 ? 'Kỳ nhập điểm đã khóa' : 'Không lưu được', errMsg(e)); if (errStatus(e) === 423) load(sel); }
        } finally { setSaving(false); }
    };
    useEffect(() => {
        const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); trySave(); } };
        window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
    });

    const exportCsv = () => {
        if (!sheet) return;
        const head = ['STT', 'Mã HS', 'Họ tên', ...(isPass ? ['Nhận xét'] : [...cols.map((c) => COL_LABEL[c]), 'TB môn'])];
        const body = sheet.rows.map((r) => {
            if (isPass) return [r.no, r.code, r.full_name, effAssess(r) ?? ''];
            const { v } = rowVals(r);
            return [r.no, r.code, r.full_name, ...cols.map((c) => v[c] ?? ''), liveTbm(v) ?? ''];
        });
        downloadCsv(`diem_${sheet.class.name}_${sheet.subject.name}_HK${sheet.semester}.csv`, [head, ...body]);
    };

    /* ---- Giao diện ---- */
    const options = meta.assignments;
    const curKey = sel ? `${sel.class_id}:${sel.subject_id}` : '';
    const inList = options.some((a) => `${a.class_id}:${a.subject_id}` === curKey);

    return (
        <div className="gr" style={{ gap: 14 }}>
            <div className="gr-card gr-pad gr-bar gr-noprint">
                <div className="gr-seg" role="tablist" aria-label="Học kỳ">
                    {[1, 2].map((s) => (
                        <button key={s} className={cx(sel?.semester === s && 'on')} disabled={!sel} onClick={() => sel && onSel({ ...sel, semester: s })}>Học kỳ {s}</button>
                    ))}
                </div>
                <select className="gr-select" value={curKey} onChange={(e) => { const [c, s] = e.target.value.split(':').map(Number); onSel({ class_id: c, subject_id: s, semester: sel?.semester ?? meta.current_semester }); }} aria-label="Chọn lớp và môn">
                    {!sel && <option value="">— Chọn lớp / môn —</option>}
                    {!inList && sel && sheet && <option value={curKey}>{sheet.class.name} — {sheet.subject.name} (chỉ xem)</option>}
                    {options.map((a) => <option key={a.cs_id} value={`${a.class_id}:${a.subject_id}`}>{a.class_name} — {a.subject_name}</option>)}
                </select>
                <div className="gr-grow" />
                {sheet && <>
                    <div className="gr-search"><Ic n="search" s={16} /><input className="gr-input" placeholder="Tìm học sinh…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm học sinh" /></div>
                    <select className="gr-select" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Bộ lọc">
                        <option value="all">Tất cả học sinh</option><option value="missing">Chưa đủ điểm</option>
                        {!isPass && <option value="low">TB dưới 5.0</option>}<option value="dirty">Đang chỉnh sửa</option>
                    </select>
                </>}
            </div>

            {!sel && <div className="gr-card"><Empty icon="edit" title="Chọn lớp và môn để nhập điểm" text="Bạn chỉ thấy các lớp và môn mình được phân công giảng dạy." /></div>}
            {loading && !sheet && <Skeleton h={90} n={3} />}
            {err && <div className="gr-card"><Empty icon="alert" title="Không tải được bảng điểm" text={err} action={sel && <button className="gr-btn primary" onClick={() => load(sel)}><Ic n="refresh" s={16} />Thử lại</button>} /></div>}

            {sheet && sel && stats && <>
                {/* Trạng thái khóa / mở */}
                {sheet.can_edit ? (
                    <div className="gr-lock open gr-noprint"><div className="gr-lock-ic"><Ic n="unlock" s={22} /></div>
                        <div><b>Đang mở nhập điểm</b><span>{sheet.lock.message}{sheet.lock.closes_at ? ` Tự đóng lúc ${dt(sheet.lock.closes_at)}.` : ''}</span></div></div>
                ) : sheet.teaches && !sheet.lock.open ? (
                    <div className="gr-lock closed gr-noprint"><div className="gr-lock-ic"><Ic n="lock" s={22} /></div>
                        <div><b>Đang khóa — chỉ được xem</b><span>{sheet.lock.message}{sheet.lock.note ? ` Ghi chú: ${sheet.lock.note}` : ''}</span></div>
                        <button className="gr-btn sm" style={{ marginLeft: 'auto' }} onClick={() => onUnlock(sel)}><Ic n="key" s={15} />Xin mở khóa</button></div>
                ) : (
                    <div className="gr-lock view gr-noprint"><div className="gr-lock-ic"><Ic n="shield" s={22} /></div>
                        <div><b>Chế độ chỉ xem</b><span>{meta.read_only ? 'Bạn đang xem thay giáo viên khác.' : 'Bạn không dạy môn này ở lớp này nên không thể sửa điểm (lớp chủ nhiệm: chỉ xem).'}</span></div></div>
                )}

                <div className="gr-print">
                    <div className="gr-stats gr-noprint">
                        <div className="gr-card gr-stat" style={{ ['--c' as string]: '#1769e0' }}><small>Tiến độ</small><strong>{stats.done}/{stats.total}</strong><em>{stats.total ? Math.round((stats.done * 100) / stats.total) : 0}% học sinh đã có điểm</em></div>
                        {isPass ? <>
                            <div className="gr-card gr-stat" style={{ ['--c' as string]: '#0e9f6e' }}><small>Đạt</small><strong>{stats.pass}</strong><em>học sinh</em></div>
                            <div className="gr-card gr-stat" style={{ ['--c' as string]: '#e0394a' }}><small>Chưa đạt</small><strong>{stats.fail}</strong><em>học sinh</em></div>
                        </> : <>
                            <div className="gr-card gr-stat" style={{ ['--c' as string]: '#0fb5d6' }}><small>TB cả lớp</small><strong>{fmt2(stats.avg)}</strong><em>trung bình các TB môn</em></div>
                            <div className="gr-card gr-stat" style={{ ['--c' as string]: '#0e9f6e' }}><small>Cao nhất</small><strong>{fmt1(stats.max)}</strong><em>TB môn</em></div>
                            <div className="gr-card gr-stat" style={{ ['--c' as string]: '#e0394a' }}><small>Thấp nhất</small><strong>{fmt1(stats.min)}</strong><em>TB môn</em></div>
                            <div className="gr-card gr-stat" style={{ ['--c' as string]: '#6d5bf6', gridColumn: 'span 2' }}><small>Phân bố học lực</small><Dist dist={stats.dist} total={stats.done} />
                                <em>{(['excellent', 'good', 'average', 'weak', 'poor'] as const).map((k) => `${BAND_LABEL[k]} ${stats.dist[k]}`).join(' · ')}</em></div>
                        </>}
                    </div>

                    <h2 style={{ display: 'none' }} className="gr-print-title">Bảng điểm {sheet.subject.name} — Lớp {sheet.class.name} — Học kỳ {sheet.semester}</h2>
                    <div className="gr-card gr-sheet" style={{ marginTop: 14 }}>
                        <table className="gr-table">
                            <thead><tr>
                                <th className="stick" style={{ width: 46 }}>STT</th><th className="stick2 l" style={{ minWidth: 200 }}>Họ và tên</th>
                                {isPass ? <th>Nhận xét (Đạt / Chưa đạt)</th> : <>
                                    {cols.map((c) => <th key={c} title={c.startsWith('tx') ? 'Đánh giá thường xuyên' : ''}>{COL_LABEL[c]}{c.startsWith('tx') && Number(c[2]) > sheet.subject.required_tx && <small style={{ display: 'block', fontWeight: 600, textTransform: 'none' }}>tùy chọn</small>}</th>)}
                                    <th>TB môn</th><th>Xếp loại</th></>}
                            </tr></thead>
                            <tbody>
                            {rows.length === 0 && <tr><td colSpan={9}><Empty icon="search" title="Không có học sinh phù hợp" /></td></tr>}
                            {rows.map((r, ri) => {
                                const { v, bad } = rowVals(r); const t = liveTbm(v);
                                return (
                                    <tr key={r.student_id}>
                                        <td className="stick gr-muted">{r.no}</td>
                                        <td className="stick2 l"><button className="gr-name" onClick={() => onOpenStudent(r.student_id)}>{r.full_name}</button><div className="gr-sm gr-muted">{r.code}</div></td>
                                        {isPass ? (
                                            <td><div className="gr-passbtn">{['Đạt', 'Chưa đạt'].map((o) => {
                                                const on = effAssess(r) === o;
                                                return <button key={o} className={cx(on && 'on', on && (o === 'Đạt' ? 'ok' : 'bad'))} disabled={!canEdit} onClick={() => setAssess(r.student_id, on ? null : o)}>{o}</button>;
                                            })}</div></td>
                                        ) : <>
                                            {cols.map((c, ci) => {
                                                const e = edits[r.student_id]?.[c]; const raw = e !== undefined ? e : (orig(r, c) === null ? '' : String(orig(r, c)));
                                                const p = parseScore(raw);
                                                return (
                                                    <td key={c}><input ref={(el) => { refs.current[`${ri}:${ci}`] = el; }} className={cx('gr-sc', isDirtyCell(r, c) && 'dirty', p === 'bad' && 'bad', typeof p === 'number' && p < 5 && 'low', typeof p === 'number' && p >= 8 && 'hi', c.startsWith('tx') && Number(c[2]) > sheet.subject.required_tx && 'opt')}
                                                                       inputMode="decimal" autoComplete="off" value={raw} disabled={!canEdit} aria-label={`${COL_LABEL[c]} của ${r.full_name}`}
                                                                       onFocus={(ev) => ev.currentTarget.select()} onChange={(ev) => setCell(r.student_id, c, ev.target.value)}
                                                                       onKeyDown={(ev) => onKey(ev, ri, ci)} onPaste={(ev) => onPaste(ev, ri, ci)} /></td>
                                                );
                                            })}
                                            <td><span className={cx('gr-tbm', `gr-b-${bad ? 'none' : bandOf(t)}`)}>{bad ? '!' : fmt1(t)}</span></td>
                                            <td><span className={cx('gr-chip', t === null ? 'mute' : t >= 8 ? 'ok' : t >= 5 ? 'info' : 'bad')}>{BAND_LABEL[bandOf(t)]}</span></td>
                                        </>}
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="gr-card gr-pad gr-bar gr-noprint" style={{ fontSize: 12.5, color: 'var(--ink2)' }}>
                    <Ic n="info" s={16} /><span>{meta.formula}</span><div className="gr-grow" />
                    {canEdit && !isPass && txShown < 4 && <button className="gr-btn sm" onClick={() => setExtraTx((x) => x + 1)}>+ Thêm cột ĐĐGtx</button>}
                    <button className="gr-btn sm" onClick={() => onHistory(sel)}><Ic n="history" s={15} />Lịch sử sửa</button>
                    <button className="gr-btn sm" onClick={exportCsv}><Ic n="download" s={15} />Xuất CSV</button>
                    <button className="gr-btn sm" onClick={() => window.print()}><Ic n="print" s={15} />In</button>
                    <button className="gr-btn sm" onClick={() => load(sel)}><Ic n="refresh" s={15} />Tải lại</button>
                </div>

                {canEdit && dirtyCount > 0 && (
                    <div className="gr-savebar gr-noprint">
                        <span className="gr-chip warn"><Ic n="edit" s={13} />{dirtyCount} học sinh chưa lưu</span>
                        <span className="gr-sm gr-muted">Mẹo: <span className="gr-kbd">Enter</span> xuống dòng · <span className="gr-kbd">Ctrl</span>+<span className="gr-kbd">S</span> lưu · dán nhiều ô từ Excel</span>
                        <div className="gr-grow" />
                        <button className="gr-btn" disabled={saving} onClick={() => setEdits({})}><Ic n="undo" s={16} />Hoàn tác</button>
                        <button className="gr-btn primary" disabled={saving} onClick={trySave}><Ic n="save" s={16} />{saving ? 'Đang lưu…' : 'Lưu điểm'}</button>
                    </div>
                )}
            </>}

            {askReason && (
                <Modal title="Lý do điều chỉnh điểm" icon="edit" onClose={() => setAskReason(false)}
                       footer={<><button className="gr-btn" onClick={() => setAskReason(false)}>Quay lại</button>
                           <button className="gr-btn primary" disabled={saving || reason.trim().length < 5} onClick={() => doSave(reason.trim())}><Ic n="save" s={16} />{saving ? 'Đang lưu…' : 'Xác nhận lưu'}</button></>}>
                    <div className="gr-lock view" style={{ padding: 12 }}><Ic n="shield" /><span>Bạn đang sửa điểm đã được nhập trước đó. Mọi thay đổi được ghi vào nhật ký để nhà trường kiểm tra.</span></div>
                    <div className="gr-field"><label>Lý do (bắt buộc)</label>
                        <textarea className="gr-text" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Nhập nhầm điểm bài kiểm tra 15 phút…" autoFocus /></div>
                    <div className="gr-bar">{REASONS.map((x) => <button key={x} className="gr-chip info" style={{ border: 0, cursor: 'pointer' }} onClick={() => setReason(x)}>{x}</button>)}</div>
                </Modal>
            )}
        </div>
    );
}