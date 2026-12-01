'use client';

import { useEffect, useState } from 'react';
import s from '../ex.module.css';
import { errorMessage, exApi } from '../api';
import { NeedPeriod } from '../components/bits';
import PrintSheet from '../components/PrintSheet';
import { useEx } from '../ctx';
import { ACTION_LABEL, fmtDT } from '../format';
import type { Board, LogRow, PrintData, TeacherLoad } from '../types';
import { Card, Chip, Empty, ErrorBox, Field, Icon, Skeleton, useAsync, useToast } from '../ui';

const KINDS = [
    { key: 'schedule', title: 'Lịch thi', icon: 'calendar', hint: 'Lịch thi từng khối để niêm yết, mỗi khối một trang.', csv: 'schedule' },
    { key: 'rooms', title: 'Danh sách phòng thi', icon: 'door', hint: 'Mỗi phòng một trang, có cột ký tên và chữ ký giám thị.', csv: 'rooms' },
    { key: 'tickets', title: 'Phiếu báo danh', icon: 'users', hint: 'Phiếu cho từng thí sinh kèm lịch thi của khối.', csv: 'candidates' },
    { key: 'duty', title: 'Lịch coi thi giáo viên', icon: 'shield', hint: 'Mỗi giáo viên một trang với các buổi được phân công.', csv: 'duty' },
] as const;

export default function PrintTab() {
    const ex = useEx(); const toast = useToast(); const logs = useAsync<LogRow[]>(); const board = useAsync<Board>(); const load = useAsync<TeacherLoad[]>();
    const [sheet, setSheet] = useState<PrintData | null>(null); const [busy, setBusy] = useState(''); const [grade, setGrade] = useState(''); const [cls, setCls] = useState(''); const [room, setRoom] = useState(''); const [teacher, setTeacher] = useState('');
    const p = ex.period;
    useEffect(() => { if (p) { board.run(() => exApi.board(p.id)); load.run(() => exApi.load(p.id)); logs.run(() => exApi.logs(p.id)); } }, [p?.id, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!p) return <NeedPeriod goTab={ex.goTab} />;
    const open = async (kind: string) => {
        setBusy(kind);
        try { setSheet(await exApi.print(p.id, kind, { grade, class_id: kind === 'tickets' ? cls : '', room_id: kind === 'rooms' || kind === 'tickets' ? room : '', teacher_id: kind === 'duty' ? teacher : '' })); }
        catch (e) { toast('err', errorMessage(e)); } finally { setBusy(''); }
    };
    const classes = (board.data?.classes ?? []).filter((c) => !grade || c.grade === Number(grade));
    const rooms = (board.data?.rooms ?? []).filter((r) => !grade || r.grade === Number(grade));

    return (
        <div className={s.stack}>
            <Card title="Bộ lọc bản in" sub="Để trống để in toàn bộ">
                <div className={s.formGrid4}>
                    <Field label="Khối"><select className={s.input} value={grade} onChange={(e) => { setGrade(e.target.value); setCls(''); setRoom(''); }}><option value="">Tất cả khối</option>{ex.lk.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select></Field>
                    <Field label="Lớp (phiếu báo danh)"><select className={s.input} value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Tất cả lớp</option>{classes.map((c) => <option key={c.id} value={c.id}>Lớp {c.name}</option>)}</select></Field>
                    <Field label="Phòng thi"><select className={s.input} value={room} onChange={(e) => setRoom(e.target.value)}><option value="">Tất cả phòng</option>{rooms.map((r) => <option key={r.id} value={r.id}>Phòng {r.code}</option>)}</select></Field>
                    <Field label="Giáo viên (lịch coi thi)"><select className={s.input} value={teacher} onChange={(e) => setTeacher(e.target.value)}><option value="">Tất cả giáo viên</option>{(load.data ?? []).filter((t) => t.sessions > 0).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select></Field>
                </div>
            </Card>
            <div className={s.printGrid}>
                {KINDS.map((k) => (
                    <article key={k.key} className={s.printCard}>
                        <span className={s.printIcon}><Icon name={k.icon} size={22} /></span>
                        <h3>{k.title}</h3><p>{k.hint}</p>
                        <div className={s.btnRow}>
                            <button className={`${s.btn} ${s.primary}`} disabled={busy === k.key} onClick={() => open(k.key)}><Icon name="eye" size={16} />{busy === k.key ? 'Đang tải…' : 'Xem trước & in'}</button>
                            <button className={s.btn} onClick={() => exApi.exportCsv(p.id, k.csv).catch((e) => toast('err', errorMessage(e)))}><Icon name="download" size={16} />CSV</button>
                        </div>
                    </article>
                ))}
            </div>
            <Card title="Nhật ký thao tác" sub={`Mọi thay đổi của kỳ thi “${p.name}”`} right={<button className={s.iconBtn} onClick={() => logs.run(() => exApi.logs(p.id))} aria-label="Tải lại nhật ký"><Icon name="refresh" size={16} /></button>} flush>
                {logs.error && !logs.data ? <ErrorBox message={logs.error} /> : !logs.data ? <Skeleton h={160} /> : logs.data.length === 0 ? <Empty icon="list" title="Chưa có thao tác nào được ghi nhận" /> : (
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Thao tác</th><th>Nội dung</th></tr></thead><tbody>
                    {logs.data.map((l) => <tr key={l.id}><td>{fmtDT(l.created_at)}</td><td>{l.actor}</td><td><Chip tone="info">{ACTION_LABEL[l.action] ?? l.action}</Chip></td><td>{l.summary}</td></tr>)}
                    </tbody></table></div>
                )}
            </Card>
            {sheet && <PrintSheet data={sheet} school={ex.lk.school_name} onClose={() => setSheet(null)} />}
        </div>
    );
}