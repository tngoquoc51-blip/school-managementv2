'use client';

import { useEffect, useState } from 'react';
import s from '../ex.module.css';
import { exApi } from '../api';
import { MoveDialog } from '../components/Dialogs';
import { GradeTag, NeedPeriod } from '../components/bits';
import { useEx } from '../ctx';
import { dmy } from '../format';
import type { Board, Candidate, Paged } from '../types';
import { Card, Empty, ErrorBox, Icon, Pager, Skeleton, useAsync, useToast } from '../ui';

const PER = 25;

export default function CandidatesTab() {
    const ex = useEx(); const toast = useToast(); const list = useAsync<Paged<Candidate>>(); const board = useAsync<Board>();
    const [q, setQ] = useState(''); const [grade, setGrade] = useState(''); const [cls, setCls] = useState(''); const [room, setRoom] = useState(''); const [page, setPage] = useState(1); const [move, setMove] = useState<Candidate | null>(null);
    const p = ex.period;
    useEffect(() => { if (p) board.run(() => exApi.board(p.id)); }, [p?.id, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { setPage(1); }, [q, grade, cls, room, p?.id]);
    useEffect(() => {
        if (!p) return;
        const t = setTimeout(() => list.run(() => exApi.candidates(p.id, { q, grade, class_id: cls, room_id: room }, page, PER)), q ? 250 : 0);
        return () => clearTimeout(t);
    }, [p?.id, q, grade, cls, room, page, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!p) return <NeedPeriod goTab={ex.goTab} />;
    const classes = (board.data?.classes ?? []).filter((c) => !grade || c.grade === Number(grade));
    const rooms = (board.data?.rooms ?? []).filter((r) => !grade || r.grade === Number(grade));

    return (
        <div className={s.stack}>
            <div className={s.rowBar}>
                <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Tìm theo tên, mã học sinh hoặc số báo danh…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <select className={s.input} value={grade} onChange={(e) => { setGrade(e.target.value); setCls(''); setRoom(''); }} aria-label="Khối"><option value="">Mọi khối</option>{ex.lk.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                <select className={s.input} value={cls} onChange={(e) => setCls(e.target.value)} aria-label="Lớp"><option value="">Mọi lớp</option>{classes.map((c) => <option key={c.id} value={c.id}>Lớp {c.name}</option>)}</select>
                <select className={s.input} value={room} onChange={(e) => setRoom(e.target.value)} aria-label="Phòng"><option value="">Mọi phòng</option>{rooms.map((r) => <option key={r.id} value={r.id}>Phòng {r.code}</option>)}</select>
                <button className={s.btn} onClick={() => exApi.exportCsv(p.id, 'candidates')}><Icon name="download" size={16} />Xuất CSV</button>
                <button className={s.btn} onClick={() => ex.goTab('print')}><Icon name="print" size={16} />In phiếu báo danh</button>
            </div>
            {list.error && !list.data ? <ErrorBox message={list.error} onRetry={() => list.run(() => exApi.candidates(p.id, { q, grade, class_id: cls, room_id: room }, page, PER))} /> : !list.data ? <Skeleton h={320} /> : list.data.total === 0 ? (
                <Card><Empty icon="users" title={p.stats.candidates ? 'Không có thí sinh khớp bộ lọc' : 'Chưa lập danh sách thí sinh'} hint={p.stats.candidates ? undefined : 'Vào tab Phòng thi và nhấn “Lập danh sách & xếp phòng”.'} />
                    {!p.stats.candidates && <div className={s.btnRow} style={{ justifyContent: 'center' }}><button className={`${s.btn} ${s.primary}`} onClick={() => ex.goTab('rooms')}>Đến tab Phòng thi</button></div>}</Card>
            ) : (
                <Card flush>
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>SBD</th><th>Họ và tên</th><th>Mã HS</th><th>Ngày sinh</th><th>Lớp</th><th>Phòng thi</th><th>Ghế</th><th /></tr></thead><tbody>
                    {list.data.items.map((c) => (
                        <tr key={c.id}><td><b>{c.sbd}</b></td><td>{c.full_name}<span className={s.sub}>{c.gender}</span></td><td>{c.student_code}</td><td>{dmy(c.birth_date)}</td>
                            <td>{c.class_name} <GradeTag grade={c.grade} /></td><td>{c.room_code ?? '—'}</td><td>{c.seat_no ?? '—'}</td>
                            <td className={s.actions}>{p.status !== 'closed' && <button className={s.btnSm} onClick={() => setMove(c)}>Chuyển phòng</button>}</td></tr>
                    ))}
                    </tbody></table></div>
                    <div style={{ padding: '0 18px 12px' }}><Pager page={page} per={PER} total={list.data.total} onPage={setPage} /></div>
                </Card>
            )}
            {move && board.data && <MoveDialog period={p} cand={move} board={board.data.rooms} onClose={() => setMove(null)} onSaved={(m) => { toast('ok', m); setMove(null); ex.reload(); }} />}
        </div>
    );
}