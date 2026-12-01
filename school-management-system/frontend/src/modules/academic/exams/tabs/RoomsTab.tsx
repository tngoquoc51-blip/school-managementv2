'use client';

import { useEffect, useState } from 'react';
import s from '../ex.module.css';
import { exApi } from '../api';
import { AllocateDialog, RoomDialog } from '../components/Dialogs';
import { Confirm, GradeTag, NeedPeriod } from '../components/bits';
import { useEx } from '../ctx';
import { GRADE_COLORS, pctOf } from '../format';
import type { Board, Room, RoomBoardRow, Candidate, Paged } from '../types';
import { Bar, Card, Chip, Drawer, Empty, ErrorBox, Icon, Skeleton, Stat, useAsync, useToast } from '../ui';

type Dlg = null | { kind: 'alloc' | 'room' | 'delRoom' | 'clear'; room?: Room | null };

export default function RoomsTab() {
    const ex = useEx(); const toast = useToast(); const board = useAsync<Board>(); const rooms = useAsync<Room[]>();
    const [dlg, setDlg] = useState<Dlg>(null); const [open, setOpen] = useState<RoomBoardRow | null>(null); const [view, setView] = useState<'board' | 'catalog'>('board');
    const p = ex.period;
    useEffect(() => { if (p) { board.run(() => exApi.board(p.id)); rooms.run(() => exApi.rooms(p.id)); } }, [p?.id, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!p) return <NeedPeriod goTab={ex.goTab} />;
    const locked = p.status === 'closed'; const st = p.stats;
    const done = (msg: string) => { toast('ok', msg); setDlg(null); ex.reload(); };
    const rows = board.data?.rooms ?? []; const active = (rooms.data ?? []).filter((r) => r.active);
    const free = active.filter((r) => !r.use).length;

    return (
        <div className={s.stack}>
            {locked && <div className={s.warnLine}><Icon name="lock" size={16} />Kỳ thi đã kết thúc nên bị khóa.</div>}
            <div className={s.stats}>
                <Stat icon="users" tone="ok" label="Thí sinh đã xếp phòng" value={`${st.allocated}/${st.candidates}`} sub={st.candidates ? `${pctOf(st.allocated, st.candidates)}% danh sách` : 'Chưa lập danh sách'} />
                <Stat icon="door" tone="info" label="Phòng đang dùng cho kỳ này" value={st.rooms} sub={`${free} phòng còn trống trong danh mục`} />
                <Stat icon="shield" tone="warn" label="Giám thị đã phân công" value={`${st.sup_done}/${st.sup_need}`} sub="Theo từng buổi × phòng" onClick={() => ex.goTab('supervision')} />
            </div>
            <div className={s.rowBar}>
                <div className={s.seg}>
                    <button className={view === 'board' ? s.segOn : ''} onClick={() => setView('board')}>Phòng của kỳ thi</button>
                    <button className={view === 'catalog' ? s.segOn : ''} onClick={() => setView('catalog')}>Danh mục phòng ({rooms.data?.length ?? 0})</button>
                </div>
                <div className={s.toolRight}>
                    <button className={s.btn} onClick={() => exApi.exportCsv(p.id, 'rooms')}><Icon name="download" size={16} />Xuất CSV</button>
                    {!locked && st.candidates > 0 && <button className={`${s.btn} ${s.btnDangerBtn}`} onClick={() => setDlg({ kind: 'clear' })}><Icon name="trash" size={16} />Xóa danh sách</button>}
                    {!locked && <button className={s.btn} onClick={() => setDlg({ kind: 'room', room: null })}><Icon name="plus" size={16} />Thêm phòng</button>}
                    {!locked && <button className={`${s.btn} ${s.primary}`} onClick={() => setDlg({ kind: 'alloc' })}><Icon name="wand" size={16} />{st.candidates ? 'Xếp lại phòng thi' : 'Lập danh sách & xếp phòng'}</button>}
                </div>
            </div>

            {view === 'board' ? (
                board.error && !board.data ? <ErrorBox message={board.error} onRetry={() => board.run(() => exApi.board(p.id))} /> : !board.data ? <Skeleton h={260} /> : rows.length === 0 ? (
                    <Card><Empty icon="door" title="Chưa xếp phòng thi cho kỳ này" hint="Nhấn “Lập danh sách & xếp phòng” để hệ thống lấy học sinh thật, cấp số báo danh và chia phòng." /></Card>
                ) : (
                    <div className={s.roomGrid}>
                        {rows.map((r) => (
                            <button key={r.id} className={s.roomCard} style={{ ['--gc' as string]: GRADE_COLORS[r.grade] }} onClick={() => setOpen(r)}>
                                <div className={s.roomTop}><b>{r.code}</b><GradeTag grade={r.grade} /></div>
                                <small className={s.muted}>{r.name}{r.building ? ` · ${r.building}` : ''}</small>
                                <div className={s.hbar}><Bar value={pctOf(r.count, r.capacity)} tone={r.count > r.capacity ? 'danger' : 'info'} /><em>{r.count}/{r.capacity}</em></div>
                                <span className={s.roomSbd}>SBD {r.sbd_from} → {r.sbd_to}</span>
                                <span className={s.roomClasses}>{r.classes.slice(0, 6).map((c) => <i key={c.name}>{c.name}<u>{c.n}</u></i>)}{r.classes.length > 6 && <i>+{r.classes.length - 6}</i>}</span>
                                <span className={s.roomFoot}><Chip tone={r.sup_need && r.sup_done >= r.sup_need ? 'ok' : 'warn'}>GT {r.sup_done}/{r.sup_need}</Chip></span>
                            </button>
                        ))}
                    </div>
                )
            ) : (
                <Card flush>
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Mã phòng</th><th>Tên phòng</th><th>Nhà / tầng</th><th className={s.r}>Sức chứa</th><th>Kỳ thi này</th><th>Trạng thái</th><th /></tr></thead><tbody>
                    {(rooms.data ?? []).map((r) => (
                        <tr key={r.id}><td><b>{r.code}</b></td><td>{r.name}</td><td>{r.building ?? '—'}</td><td className={s.r}>{r.capacity}</td>
                            <td>{r.use ? <><GradeTag grade={r.use.grade} /> <span className={s.muted}>{r.use.count} thí sinh</span></> : <span className={s.muted}>Chưa dùng</span>}</td>
                            <td><Chip tone={r.active ? 'ok' : 'mute'}>{r.active ? 'Đang dùng' : 'Ngưng dùng'}</Chip></td>
                            <td className={s.actions}><button className={s.btnSm} onClick={() => setDlg({ kind: 'room', room: r })}>Sửa</button><button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => setDlg({ kind: 'delRoom', room: r })}>Xóa</button></td></tr>
                    ))}
                    </tbody></table></div>
                </Card>
            )}

            {open && <RoomDrawer pid={p.id} room={open} onClose={() => setOpen(null)} />}
            {dlg?.kind === 'alloc' && <AllocateDialog lk={ex.lk} period={p} onClose={() => setDlg(null)} onSaved={done} />}
            {dlg?.kind === 'room' && <RoomDialog room={dlg.room} onClose={() => setDlg(null)} onSaved={done} />}
            {dlg?.kind === 'delRoom' && dlg.room && <Confirm danger title="Xóa phòng thi" cta="Xóa phòng" text={<>Xóa phòng <b>{dlg.room.code}</b> khỏi danh mục? Phòng đang được dùng trong kỳ thi nào thì không xóa được (hãy chọn “Ngưng dùng”).</>} onClose={() => setDlg(null)} onYes={async () => { const r = await exApi.deleteRoom(dlg.room!.id); done(r.message); }} />}
            {dlg?.kind === 'clear' && <Confirm danger title="Xóa danh sách thí sinh" cta="Xóa danh sách" text={<>Xóa toàn bộ số báo danh, phòng thi và phân công giám thị của <b>{p.name}</b>? Bạn có thể lập lại bất kỳ lúc nào.</>} onClose={() => setDlg(null)} onYes={async () => { const r = await exApi.clearAlloc(p.id, []); done(r.message); }} />}
        </div>
    );
}

function RoomDrawer({ pid, room, onClose }: { pid: number; room: RoomBoardRow; onClose: () => void }) {
    const q = useAsync<Paged<Candidate>>();
    useEffect(() => { q.run(() => exApi.candidates(pid, { room_id: room.id }, 1, 100)); }, [pid, room.id]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <Drawer title={`Phòng ${room.code} · Khối ${room.grade}`} sub={`${room.name} · ${room.count}/${room.capacity} thí sinh · SBD ${room.sbd_from} → ${room.sbd_to}`} onClose={onClose}>
            {q.error ? <ErrorBox message={q.error} /> : !q.data ? <Skeleton h={220} /> : (
                <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Ghế</th><th>SBD</th><th>Họ và tên</th><th>Lớp</th></tr></thead><tbody>
                {q.data.items.map((c) => <tr key={c.id}><td>{c.seat_no}</td><td><b>{c.sbd}</b></td><td>{c.full_name}</td><td>{c.class_name}</td></tr>)}
                </tbody></table></div>
            )}
        </Drawer>
    );
}