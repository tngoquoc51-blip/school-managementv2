'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import a from '../attendance.module.css';
import { Avatar, Badge, Empty, Spinner } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { dm, rateTone, STATUS, STATUS_ORDER } from '../format';
import { Ico, StatCard, Tag } from '../ui';
import type { AttStatus, DayResponse, Overview, RosterRow, Summary } from '../types';

type Filter = 'all' | AttStatus | 'unmarked' | 'leave';

export default function TodayTab({ date, ov, reloadOv, onOpenStudent, onLock }: {
    date: string; ov: Overview | null; reloadOv: () => void;
    onOpenStudent: (id: number) => void; onLock: (mode: 'lock' | 'reopen') => void;
}) {
    const n = useNotify();
    const [day, setDay] = useState<DayResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [q, setQ] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [focus, setFocus] = useState(0);
    const [busyAll, setBusyAll] = useState(false);
    const timers = useRef<Record<number, number>>({});

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setDay(await attApi.day(date));
        } catch (e) {
            n.error(errText(e));
        } finally {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [date]);

    useEffect(() => { load(); }, [load]);

    const locked = !!day?.locked;
    const readOnly = locked || !!ov?.is_future;

    const summarize = (rows: RosterRow[]): Summary => {
        const s: Summary = { present: 0, late: 0, excused: 0, unexcused: 0, unmarked: 0 };
        rows.forEach((r) => { if (r.status) s[r.status]++; else s.unmarked++; });
        return s;
    };

    /** Đổi trạng thái 1 học sinh: cập nhật ngay trên màn hình rồi lưu lên máy chủ */
    const setStatus = async (row: RosterRow, status: AttStatus | null, note?: string | null) => {
        if (readOnly) return n.warn(locked ? 'Ngày này đã chốt sổ — hãy mở khóa để sửa.' : 'Không thể điểm danh cho ngày trong tương lai.');
        if (!day) return;
        const prev = day;
        const nextNote = note === undefined ? row.note : note;
        setDay({ ...day, data: day.data.map((r) => (r.id === row.id ? { ...r, status, note: nextNote } : r)) });
        try {
            await attApi.mark(date, [{ student_id: row.id, status, note: nextNote }]);
            reloadOv();
        } catch (e) {
            setDay(prev);
            n.error(errText(e));
        }
    };

    const saveNoteLater = (row: RosterRow, text: string) => {
        if (!day) return;
        setDay({ ...day, data: day.data.map((r) => (r.id === row.id ? { ...r, note: text } : r)) });
        window.clearTimeout(timers.current[row.id]);
        timers.current[row.id] = window.setTimeout(async () => {
            if (!row.status) return;
            try { await attApi.mark(date, [{ student_id: row.id, status: row.status, note: text || null }]); } catch (e) { n.error(errText(e)); }
        }, 700);
    };

    const markAll = async (status: AttStatus, onlyUn: boolean) => {
        if (readOnly) return;
        setBusyAll(true);
        try {
            const r = await attApi.markAll(date, status, onlyUn);
            n.success(r.message);
            await load();
            reloadOv();
        } catch (e) {
            n.error(errText(e));
        } finally {
            setBusyAll(false);
        }
    };

    const rows = useMemo(() => {
        const t = q.trim().toLowerCase();
        return (day?.data || []).filter((r) => {
            if (t && !(`${r.name} ${r.code}`.toLowerCase().includes(t))) return false;
            if (filter === 'all') return true;
            if (filter === 'unmarked') return !r.status;
            if (filter === 'leave') return !!r.leave;
            return r.status === filter;
        });
    }, [day, q, filter]);

    useEffect(() => { if (focus >= rows.length) setFocus(Math.max(0, rows.length - 1)); }, [rows.length, focus]);

    /* Phím tắt: ↑ ↓ chọn dòng · 1 có mặt · 2 muộn · 3 có phép · 4 không phép · 0 xóa */
    useEffect(() => {
        const h = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement;
            if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === 'ArrowDown') { e.preventDefault(); setFocus((i) => Math.min(rows.length - 1, i + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setFocus((i) => Math.max(0, i - 1)); }
            else if (['1', '2', '3', '4', '0'].includes(e.key) && rows[focus]) {
                const st = e.key === '0' ? null : STATUS_ORDER[Number(e.key) - 1];
                setStatus(rows[focus], st);
                if (e.key !== '0') setFocus((i) => Math.min(rows.length - 1, i + 1));
            }
        };
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rows, focus, day, readOnly]);

    useEffect(() => {
        document.querySelector(`[data-row="${focus}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [focus]);

    if (loading && !day) return <Spinner label="Đang tải danh sách lớp…" />;
    if (!day) return <Empty icon="alert" title="Không tải được dữ liệu" text="Vui lòng thử lại." action={<button className={a.btnPrimary} onClick={load}>Tải lại</button>} />;

    const sum = day.summary;
    const done = day.total - sum.unmarked;
    const pct = day.total ? Math.round((done * 100) / day.total) : 0;
    const skippers = day.data.filter((r) => r.skipped_periods.length);
    const notSchool = ov && !ov.is_school_day;

    return (
        <>
            {ov?.is_future && <div className={`${a.banner} ${a.bn_info}`}><Ico name="calendar" /><div><b>Ngày chưa diễn ra</b>Chỉ có thể xem, chưa thể điểm danh.</div></div>}
            {notSchool && !ov?.is_future && <div className={`${a.banner} ${a.bn_warn}`}><Ico name="sun" /><div><b>Hôm nay không có tiết theo thời khóa biểu</b>Bạn vẫn có thể điểm danh nếu lớp có hoạt động bù / ngoại khóa.</div></div>}
            {locked ? (
                <div className={`${a.banner} ${a.bn_ok}`}>
                    <Ico name="lock" size={22} />
                    <div><b>Ngày này đã chốt sổ</b>{ov?.lock?.note || 'Dữ liệu đã được khóa, giáo viên bộ môn và Ban giám hiệu có thể đối chiếu.'}</div>
                    <span className={a.spacer} />
                    <button type="button" className={`${a.btnGhost} ${a.btnSm}`} onClick={() => onLock('reopen')}><Ico name="unlock" size={15} /> Mở khóa</button>
                </div>
            ) : ov?.lock?.status === 'open' && (
                <div className={`${a.banner} ${a.bn_warn}`}><Ico name="unlock" size={22} /><div><b>Đã mở khóa để chỉnh sửa</b>Lý do: {ov.lock.reopen_reason}. Nhớ chốt sổ lại sau khi sửa xong.</div></div>
            )}

            <div className={a.stats}>
                <StatCard icon="users" tone="mut" value={day.total} label="Sĩ số" onClick={() => setFilter('all')} active={filter === 'all'} />
                <StatCard icon="check" tone="ok" value={sum.present} label="Có mặt" onClick={() => setFilter('present')} active={filter === 'present'} />
                <StatCard icon="clock" tone="warn" value={sum.late} label="Đi muộn" onClick={() => setFilter('late')} active={filter === 'late'} />
                <StatCard icon="leave" tone="info" value={sum.excused} label="Vắng có phép" onClick={() => setFilter('excused')} active={filter === 'excused'} />
                <StatCard icon="xmark" tone="bad" value={sum.unexcused} label="Vắng không phép" onClick={() => setFilter('unexcused')} active={filter === 'unexcused'} />
                <StatCard icon="inbox" tone="violet" value={sum.unmarked} label="Chưa điểm danh" onClick={() => setFilter('unmarked')} active={filter === 'unmarked'} />
            </div>

            <div className={a.grid2}>
                <section className={a.panel}>
                    <div className={a.panelHead}>
                        <div>
                            <h3>Danh sách điểm danh</h3>
                            <span className={a.sub}>Đã điểm danh {done}/{day.total} học sinh · {pct}%</span>
                        </div>
                        <div className={a.search}>
                            <Ico name="search" size={16} />
                            <input className={a.input} placeholder="Tìm tên hoặc mã học sinh…" value={q} onChange={(e) => setQ(e.target.value)} />
                        </div>
                    </div>
                    <div style={{ padding: '0 18px 12px' }}>
                        <div className={a.progress}>
                            <i className={a.pg_ok} style={{ width: `${day.total ? (sum.present * 100) / day.total : 0}%` }} />
                            <i className={a.pg_warn} style={{ width: `${day.total ? (sum.late * 100) / day.total : 0}%` }} />
                            <i className={a.pg_info} style={{ width: `${day.total ? (sum.excused * 100) / day.total : 0}%` }} />
                            <i className={a.pg_bad} style={{ width: `${day.total ? (sum.unexcused * 100) / day.total : 0}%` }} />
                        </div>
                    </div>
                    {!readOnly && (
                        <div className={a.quickBar}>
                            <button type="button" className={`${a.btnPrimary} ${a.btnSm}`} disabled={busyAll || sum.unmarked === 0} onClick={() => markAll('present', true)}>
                                <Ico name="checkAll" size={15} /> Cả lớp có mặt ({sum.unmarked} chưa điểm danh)
                            </button>
                            <button type="button" className={`${a.btnGhost} ${a.btnSm}`} disabled={busyAll} onClick={() => markAll('present', false)}>Đặt lại tất cả: có mặt</button>
                            <span className={a.spacer} />
                            <span className={a.dim} style={{ fontSize: 12 }}>
                                Phím tắt: <span className={a.kbd}>↑</span> <span className={a.kbd}>↓</span> chọn · <span className={a.kbd}>1</span> CM · <span className={a.kbd}>2</span> Muộn · <span className={a.kbd}>3</span> Phép · <span className={a.kbd}>4</span> Không phép · <span className={a.kbd}>0</span> Xóa
                            </span>
                        </div>
                    )}
                    <div className={a.list}>
                        {rows.length === 0 && <Empty title="Không có học sinh phù hợp" text="Thử đổi bộ lọc hoặc từ khóa tìm kiếm." />}
                        {rows.map((r, i) => (
                            <div key={r.id} data-row={i} className={`${a.rowS} ${i === focus ? a.rowFocus : ''}`} onMouseDown={() => setFocus(i)}>
                                <span className={a.stt}>{i + 1}</span>
                                <button type="button" className={a.who} onClick={() => onOpenStudent(r.id)} title="Xem hồ sơ chuyên cần">
                                    <Avatar name={r.name} gender={r.gender as any} size={36} />
                                    <span>
                                        <b>{r.name}</b>
                                        <small>{r.code}</small>
                                        <span className={a.rowTags}>
                                            {r.leave && <Tag tone={r.leave.status === 'approved' ? 'info' : 'warn'} icon="leave">{r.leave.status === 'approved' ? 'Có đơn nghỉ đã duyệt' : 'Đơn nghỉ chờ duyệt'}</Tag>}
                                            {r.skipped_periods.length > 0 && <Tag tone="bad" icon="alert">Vắng tiết {r.skipped_periods.join(', ')}</Tag>}
                                        </span>
                                    </span>
                                </button>
                                <div>
                                    <input className={a.noteIn} placeholder="Ghi chú (lý do, giờ đến…)" value={r.note || ''} disabled={readOnly || !r.status}
                                           onChange={(e) => saveNoteLater(r, e.target.value)} />
                                    {Object.keys(r.periods).length > 0 && (
                                        <div className={a.periods} style={{ marginTop: 6 }} title="Điểm danh từng tiết của giáo viên bộ môn">
                                            {Object.entries(r.periods).sort((x, y) => Number(x[0]) - Number(y[0])).map(([p, st]) => (
                                                <span key={p} className={`${a.pd} ${a['pd_' + st]}`} title={`Tiết ${p}: ${STATUS[st as AttStatus].label}`}>{p}</span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className={a.seg} role="group" aria-label={`Điểm danh ${r.name}`}>
                                    {STATUS_ORDER.map((k) => (
                                        <button key={k} type="button" disabled={readOnly} title={`${STATUS[k].label} (phím ${STATUS[k].key})`}
                                                className={`${a.segBtn} ${a['seg_' + k]} ${r.status === k ? a.segOn : ''}`}
                                                onClick={() => setStatus(r, r.status === k ? null : k)}>
                                            {STATUS[k].short}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <section className={a.panel}>
                        <div className={a.panelHead}><h3>Chốt sổ hôm nay</h3><Badge tone={locked ? 'ok' : sum.unmarked ? 'warn' : 'info'}>{locked ? 'Đã chốt' : sum.unmarked ? 'Chưa đủ' : 'Sẵn sàng'}</Badge></div>
                        <div className={a.panelBody} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div className={a.kv}><span>Tỷ lệ chuyên cần ngày</span><b><Badge tone={rateTone(ov?.rate ?? null)}>{ov?.rate ?? '—'}{ov?.rate != null && '%'}</Badge></b></div>
                            <div className={a.kv}><span>Đơn nghỉ chờ duyệt</span><b>{ov?.pending_leaves ?? 0}</b></div>
                            <div className={a.kv}><span>Hồ sơ theo dõi đang mở</span><b>{ov?.open_cases ?? 0}</b></div>
                            {!locked && (
                                <button type="button" className={`${a.btnPrimary} ${a.btnOk}`} disabled={ov?.is_future || sum.unmarked > 0} onClick={() => onLock('lock')}>
                                    <Ico name="lock" size={16} /> Chốt sổ ngày {dm(date)}
                                </button>
                            )}
                            {!locked && sum.unmarked > 0 && <span className={a.sub}>Cần điểm danh đủ {sum.unmarked} học sinh còn lại để chốt sổ.</span>}
                        </div>
                    </section>

                    <section className={a.panel}>
                        <div className={a.panelHead}><h3>Các tiết trong ngày</h3><span className={a.sub}>{ov?.lessons.length || 0} tiết</span></div>
                        {!ov?.lessons.length && <Empty icon="book" title="Không có tiết theo thời khóa biểu" />}
                        {ov?.lessons.map((l) => (
                            <div key={l.period} className={a.lesson}>
                                <span className={a.lessonNo}>{l.period}</span>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <b style={{ fontSize: 14 }}>{l.subject}</b>
                                    <span className={a.sub}>{l.teacher || 'Chưa phân công'}</span>
                                </div>
                                {l.submitted ? <Badge tone="ok" icon="check">Đã nộp</Badge> : l.marked ? <Badge tone="warn">Đang nhập</Badge> : <Badge tone="mut">Chưa</Badge>}
                            </div>
                        ))}
                    </section>

                    {skippers.length > 0 && (
                        <section className={a.panel}>
                            <div className={a.panelHead}><h3>Nghi vấn trốn tiết</h3><Badge tone="bad">{skippers.length}</Badge></div>
                            <div className={a.panelBody} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <span className={a.sub}>Có mặt đầu buổi nhưng bị giáo viên bộ môn ghi vắng ở các tiết sau:</span>
                                {skippers.map((r) => (
                                    <button key={r.id} type="button" className={a.btnSoft} style={{ justifyContent: 'space-between' }} onClick={() => onOpenStudent(r.id)}>
                                        <span>{r.name}</span><span>Tiết {r.skipped_periods.join(', ')}</span>
                                    </button>
                                ))}
                            </div>
                        </section>
                    )}
                </aside>
            </div>
        </>
    );
}