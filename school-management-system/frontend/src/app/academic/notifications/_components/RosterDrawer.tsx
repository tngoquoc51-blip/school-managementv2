'use client';

import { A } from '../_lib/api';
import { fDate, fDateTime, fInt, fPct, rate } from '../_lib/format';
import { useReport } from '../_lib/useReport';
import { useHub } from './context';
import { DataTable } from './DataTable';
import { Avatar, Badge, Card, Drawer, ErrorBox, Icon, Skeleton, Stat } from './ui';

/** Danh sách học sinh của một lớp (kèm trạng thái đọc một thông báo nếu mở từ "Theo dõi đọc"). */
export function RosterDrawer({ classId, noticeId, onClose }: { classId: number | null; noticeId?: number; onClose: () => void }) {
    return <Drawer open={classId != null} onClose={onClose} wide z={90}>{classId != null && <Body classId={classId} noticeId={noticeId} onClose={onClose} />}</Drawer>;
}

function Body({ classId, noticeId, onClose }: { classId: number; noticeId?: number; onClose: () => void }) {
    const { compose, quick } = useHub();
    const { data: d, loading, error, reload } = useReport(() => A.roster(classId, noticeId), [classId, noticeId]);
    if (loading && !d) return <div className="an-dr-body"><div className="an-dr-top"><b>Đang tải lớp…</b><button className="an-x" onClick={onClose}><Icon n="x" /></button></div><Skeleton rows={3} h={80} /></div>;
    if (error || !d) return <div className="an-dr-body"><div className="an-dr-top"><b>Lớp học</b><button className="an-x" onClick={onClose}><Icon n="x" /></button></div><ErrorBox message={error || 'Không có dữ liệu'} onRetry={reload} /></div>;
    const c = d.class, s = d.students as any[];
    const sr = s.filter((x) => x.student_read).length, pr = s.filter((x) => x.parent_read).length;
    return (
        <div className="an-dr-body">
            <header className="an-dr-head">
                <button className="an-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button>
                <span className="an-class-badge">{c.name}</span>
                <div className="an-dr-id"><h2>Lớp {c.name} <small>· Khối {c.grade}</small></h2>
                    <p><span>Phòng {c.room || '—'}</span><i>·</i><span>{s.length} học sinh</span><i>·</i><span>GVCN: {c.homeroom || 'Chưa phân công'}</span>{c.homeroom_phone ? <><i>·</i><span>{c.homeroom_phone}</span></> : null}</p></div>
            </header>
            <div className="an-dr-scroll">
                {noticeId ? (
                    <div className="an-stats">
                        <Stat icon="student" label="Học sinh đã đọc" value={`${sr}/${s.length}`} sub={fPct(rate(sr, s.length))} tone="ok" />
                        <Stat icon="users" label="Phụ huynh đã đọc" value={`${pr}/${s.length}`} sub={fPct(rate(pr, s.length))} tone="violet" />
                        <Stat icon="alert" label="Chưa đọc cả hai" value={fInt(s.filter((x) => !x.student_read && !x.parent_read).length)} tone="warn" />
                    </div>
                ) : (
                    <div className="an-stats"><Stat icon="student" label="Sĩ số" value={fInt(s.length)} sub={`${s.filter((x) => x.gender === 'Nam').length} nam · ${s.filter((x) => x.gender === 'Nữ').length} nữ`} tone="sky" /></div>
                )}
                <Card title="Học sinh trong lớp" icon="student" flush>
                    <DataTable dense pageSize={15} rows={s} search={(r: any) => `${r.name} ${r.code}`} searchPlaceholder="Tìm học sinh…" cols={[
                        { key: 'name', label: 'Học sinh', sort: (r: any) => r.name, render: (r: any) => <span className="an-person"><Avatar name={r.name} size={30} /><span><b>{r.name}</b><small>{r.code} · {fDate(r.birth_date)}</small></span></span> },
                        { key: 'gender', label: 'Giới tính', align: 'center' },
                        ...(noticeId ? [
                            { key: 'sr', label: 'Học sinh', align: 'center' as const, sort: (r: any) => (r.student_read ? 1 : 0), render: (r: any) => r.student_read ? <Badge tone="ok" dot>{fDateTime(r.student_read_at)}</Badge> : <Badge tone="mute">Chưa đọc</Badge> },
                            { key: 'pr', label: 'Phụ huynh', align: 'center' as const, sort: (r: any) => (r.parent_read ? 1 : 0), render: (r: any) => r.parent_read ? <Badge tone="ok" dot>{fDateTime(r.parent_read_at)}</Badge> : <Badge tone="mute">Chưa đọc</Badge> },
                        ] : []),
                    ]} />
                </Card>
            </div>
            <footer className="an-dr-foot">
                <button className="an-btn" onClick={() => { onClose(); compose({ to_students: true, to_parents: true, class_ids: [classId] }); }}><Icon n="send" s={15} />Gửi thông báo cho lớp {c.name}</button>
                <button className="an-btn ghost" onClick={() => { onClose(); quick({ audience: 'homeroom', title: `Nhắn GVCN lớp ${c.name}`, body: `Gửi thầy/cô ${c.homeroom || ''} (GVCN lớp ${c.name}): ` }); }}><Icon n="bell" s={15} />Nhắn GVCN</button>
            </footer>
        </div>
    );
}