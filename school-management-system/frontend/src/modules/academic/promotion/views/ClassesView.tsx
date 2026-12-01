'use client';

import { useMemo, useState } from 'react';
import s from '../promotion.module.css';
import { api, errorMessage } from '../api';
import { num, pct } from '../format';
import { useLoad } from '../hooks';
import { autoTone, conductTone, DecideModal, finalTone, rankTone, StackBar } from '../parts';
import type { Meta, StudentRow } from '../types';
import { Card, Empty, ErrorBox, Ico, Modal, Pill, Skeleton, useFb } from '../ui';

interface Props { meta: Meta; yearId: number; classId: number | null; setClassId: (id: number | null) => void; refreshKey: number; onChanged: () => void; openStudent: (id: number) => void; }

export default function ClassesView(p: Props) {
    return p.classId ? <ClassDetailView {...p} classId={p.classId} /> : <ClassList {...p} />;
}

function ClassList({ yearId, setClassId, refreshKey, meta }: Props) {
    const { data, err, reload } = useLoad(() => api.overview(yearId), [yearId, refreshKey]);
    const [grade, setGrade] = useState(0);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={6} />;
    const rows = data.classes.filter((c) => c.total > 0 && (!grade || c.grade === grade));
    void meta;
    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <div className={s.seg}>{[0, 10, 11, 12].map((g) => <button key={g} className={grade === g ? s.segOn : ''} onClick={() => setGrade(g)}>{g ? `Khối ${g}` : 'Tất cả'}</button>)}</div>
                <span className={s.spacer} />
                <button className={s.btnGhost} onClick={() => void api.exportCsv(yearId).catch(() => undefined)}><Ico name="download" size={17} />Xuất toàn trường (CSV)</button>
            </div>
            {rows.length === 0 ? <Card><Empty text="Chưa có lớp nào có học sinh trong năm học này." /></Card> : (
                <div className={s.classGrid}>
                    {rows.map((c) => (
                        <button key={c.id} className={s.classCard} onClick={() => setClassId(c.id)}>
                            <h4>{c.name}{c.locked ? <Pill tone="violet">Đã khóa</Pill> : <small>{c.total} HS</small>}</h4>
                            <small>GVCN: {c.homeroom ?? 'Chưa phân công'}</small>
                            <StackBar pass={c.pass} review={c.review} retain={c.retain} unknown={c.unknown} />
                            <div className={s.row}><Pill tone="good">{c.pass}</Pill><Pill tone="warn">{c.review}</Pill><Pill tone="bad">{c.retain}</Pill><small style={{ marginLeft: 'auto' }}>TB lớp {num(c.gpa_avg)}</small></div>
                            <div><div className={s.progress}><i style={{ width: `${pct(c.decided, c.total)}%` }} /></div><small>Đã quyết định {c.decided}/{c.total}</small></div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

type Filter = 'all' | 'pass' | 'review' | 'retain' | 'todo';

function ClassDetailView({ yearId, classId, setClassId, refreshKey, onChanged, openStudent, meta }: Props & { classId: number }) {
    const fb = useFb();
    const { data, err, reload } = useLoad(() => api.classDetail(classId, yearId), [classId, yearId, refreshKey]);
    const [filter, setFilter] = useState<Filter>('all');
    const [q, setQ] = useState('');
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [dec, setDec] = useState<StudentRow[] | null>(null);
    const [lockOpen, setLockOpen] = useState<'lock' | 'unlock' | null>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const can = meta.me.can_manage;

    const list = useMemo(() => (data?.students ?? []).filter((x) => {
        if (filter === 'todo' ? x.final !== null : filter !== 'all' && x.auto !== filter) return false;
        return !q.trim() || `${x.full_name} ${x.code}`.toLowerCase().includes(q.trim().toLowerCase());
    }), [data, filter, q]);

    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={8} />;
    const locked = !!data.locked;
    const c = data.counts;
    const toggle = (id: number) => setSel((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const selectable = list.filter((x) => x.auto !== 'unknown');
    const allOn = selectable.length > 0 && selectable.every((x) => sel.has(x.student_id));
    const changed = () => { setDec(null); setSel(new Set()); reload(); onChanged(); };

    const applyAuto = async () => {
        const todo = data.students.filter((x) => x.final === null && x.suggest).length;
        if (!todo) { fb.info('Không còn học sinh nào chưa quyết định'); return; }
        if (!(await fb.confirm({ title: 'Áp dụng gợi ý hệ thống?', message: `Sẽ ghi quyết định cho ${todo} học sinh chưa có quyết định: đủ điều kiện → lên lớp, học lực Yếu → thi lại, ở lại lớp → ở lại.`, confirmLabel: 'Áp dụng' }))) return;
        setBusy(true);
        try { const r = await api.applyAuto(yearId, classId); fb.success('Đã áp dụng gợi ý', `${r.applied} học sinh`); changed(); }
        catch (e) { fb.error('Không áp dụng được', errorMessage(e)); } finally { setBusy(false); }
    };
    const doLock = async () => {
        if (lockOpen === 'unlock' && !note.trim()) { fb.error('Cần nhập lý do mở khóa'); return; }
        setBusy(true);
        try {
            if (lockOpen === 'lock') await api.lock(yearId, classId, note.trim()); else await api.unlock(yearId, classId, note.trim());
            fb.success(lockOpen === 'lock' ? 'Đã khóa sổ lớp' : 'Đã mở khóa lớp'); setLockOpen(null); setNote(''); changed();
        } catch (e) { fb.error('Không thực hiện được', errorMessage(e)); } finally { setBusy(false); }
    };

    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <button className={s.btnGhost} onClick={() => setClassId(null)}><Ico name="chevL" size={17} />Tất cả các lớp</button>
                <div><h2 style={{ margin: 0, fontSize: 26 }}>Lớp {data.class.name}</h2><span className={s.muted}>GVCN: {data.class.homeroom ?? 'Chưa phân công'} · {c.total} học sinh · đã quyết định {c.decided}/{c.total}</span></div>
                <span className={s.spacer} />
                <button className={s.btnGhost} onClick={() => void api.exportCsv(yearId, classId).catch(() => undefined)}><Ico name="download" size={17} />Xuất CSV</button>
                {can && !locked && <button className={s.btnSoft} disabled={busy} onClick={applyAuto}><Ico name="success" size={17} />Áp dụng gợi ý</button>}
                {can && !locked && <button className={s.btnPrimary} onClick={() => { setNote(''); setLockOpen('lock'); }}><Ico name="lock" size={17} />Khóa sổ lớp</button>}
                {can && locked && <button className={s.btnGhost} onClick={() => { setNote(''); setLockOpen('unlock'); }}><Ico name="unlock" size={17} />Mở khóa</button>}
            </div>

            {locked && data.locked && <div className={s.lockBanner}><Ico name="lock" size={22} /><span>Lớp đã khóa sổ xét lên lớp<small>{data.locked.by} · {data.locked.at}{data.locked.note ? ` · ${data.locked.note}` : ''}</small></span></div>}

            <div className={s.toolbar}>
                <div className={s.seg}>
                    {([['all', `Tất cả ${c.total}`], ['pass', `Đủ điều kiện ${c.pass}`], ['review', `Cần xem xét ${c.review}`], ['retain', `Ở lại ${c.retain}`], ['todo', `Chưa quyết định ${c.total - c.decided}`]] as [Filter, string][]).map(([k, l]) => (
                        <button key={k} className={filter === k ? s.segOn : ''} onClick={() => setFilter(k)}>{l}</button>
                    ))}
                </div>
                <span className={s.spacer} />
                <input className={s.select} placeholder="Tìm học sinh trong lớp…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
            </div>

            <Card>
                <div className={s.tableWrap}><table className={s.table}><thead><tr>
                    <th style={{ width: 36 }}>{can && !locked && <input className={s.chk} type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(selectable.map((x) => x.student_id)))} aria-label="Chọn tất cả" />}</th>
                    <th>#</th><th>Học sinh</th><th className={s.r}>Điểm TB</th><th>Học lực</th><th>Hạnh kiểm</th><th className={s.r}>Môn &lt;5</th><th>Gợi ý hệ thống</th><th>Quyết định</th><th /></tr></thead><tbody>
                {list.map((x, i) => (
                    <tr key={x.student_id} className={x.locked ? s.rowLocked : ''}>
                        <td>{can && !locked && x.auto !== 'unknown' && <input className={s.chk} type="checkbox" checked={sel.has(x.student_id)} onChange={() => toggle(x.student_id)} aria-label={`Chọn ${x.full_name}`} />}</td>
                        <td>{i + 1}</td>
                        <td><button className={s.rowBtn} onClick={() => openStudent(x.student_id)}>{x.full_name}</button><small className={s.sub}>{x.code}{x.class_rank ? ` · hạng ${x.class_rank}/${x.class_size}` : ''}</small></td>
                        <td className={s.r}><b>{num(x.gpa)}</b></td>
                        <td>{x.rank ? <Pill tone={rankTone(x.rank)}>{x.rank}</Pill> : '—'}</td>
                        <td>{x.conduct ? <Pill tone={conductTone(x.conduct)}>{x.conduct}</Pill> : '—'}</td>
                        <td className={s.r}>{x.below5 > 0 ? <Pill tone="bad">{x.below5}</Pill> : 0}</td>
                        <td><Pill tone={autoTone(x.auto)}>{x.auto_label}</Pill></td>
                        <td>{x.final ? <Pill tone={finalTone(x.final)}>{x.final_label}</Pill> : <Pill tone="mute">Chưa quyết định</Pill>}{x.reason && <small className={s.sub} title={x.reason}>{x.reason.length > 34 ? x.reason.slice(0, 34) + '…' : x.reason}</small>}</td>
                        <td className={s.r}>{can && !locked && x.auto !== 'unknown' && <button className={s.rowBtn} onClick={() => setDec([x])}>Quyết định</button>}</td>
                    </tr>
                ))}
                {list.length === 0 && <tr><td colSpan={10}><Empty text="Không có học sinh nào phù hợp bộ lọc." /></td></tr>}
                </tbody></table></div>
            </Card>

            {sel.size > 0 && can && !locked && (
                <div className={s.bulk}>
                    <b>Đã chọn {sel.size} học sinh</b>
                    <button className={s.btnGhost} onClick={() => setSel(new Set())}>Bỏ chọn</button>
                    <button className={s.btnPrimary} onClick={() => setDec(data.students.filter((x) => sel.has(x.student_id)))}><Ico name="flag" size={17} />Ra quyết định hàng loạt</button>
                </div>
            )}

            {dec && <DecideModal yearId={yearId} classId={classId} grade={data.class.grade} students={dec} onClose={() => setDec(null)} onDone={changed} />}
            {lockOpen && (
                <Modal title={lockOpen === 'lock' ? 'Khóa sổ xét lên lớp' : 'Mở khóa lớp'} onClose={() => setLockOpen(null)} small>
                    <p className={s.muted} style={{ marginTop: 0 }}>{lockOpen === 'lock' ? 'Sau khi khóa, không thể sửa quyết định và điểm thi lại của lớp này. Mọi học sinh phải có quyết định và không còn môn thi lại chờ điểm.' : 'Mở khóa cho phép sửa lại quyết định. Thao tác được ghi vào nhật ký.'}</p>
                    <div className={s.form}><label className={s.wide}>{lockOpen === 'lock' ? 'Ghi chú (không bắt buộc)' : 'Lý do mở khóa (bắt buộc)'}<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label></div>
                    <div className={s.actions}><button className={s.btnGhost} onClick={() => setLockOpen(null)}>Hủy</button><button className={s.btnPrimary} disabled={busy} onClick={doLock}>{lockOpen === 'lock' ? 'Khóa sổ' : 'Mở khóa'}</button></div>
                </Modal>
            )}
        </div>
    );
}