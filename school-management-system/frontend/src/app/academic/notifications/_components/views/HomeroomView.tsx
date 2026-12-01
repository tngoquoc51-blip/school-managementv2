'use client';

import { useMemo, useState } from 'react';
import { A } from '../../_lib/api';
import { ago, fInt } from '../../_lib/format';
import type { HomeroomRow } from '../../_lib/types';
import { useReport } from '../../_lib/useReport';
import { HBars } from '../charts';
import { useHub } from '../context';
import { DataTable } from '../DataTable';
import { Avatar, Badge, Card, ErrorBox, Icon, Seg, Skeleton, Stat } from '../ui';

/** 18 giáo viên chủ nhiệm: lớp phụ trách, sĩ số, tình trạng đọc thông báo; gửi thông báo cho từng lớp hoặc nhắn GVCN. */
export function HomeroomView() {
    const { version, openRoster, compose, quick } = useHub();
    const [grade, setGrade] = useState('all');
    const { data, loading, error, reload } = useReport(() => A.homeroom(), [version]);
    const rows = useMemo(() => (data?.rows || []).filter((r) => grade === 'all' || String(r.grade) === grade), [data, grade]);
    if (loading && !data) return <Skeleton rows={4} h={100} />;
    if (error || !data) return <ErrorBox message={error || 'Không có dữ liệu'} onRetry={reload} />;
    const s = data.summary;
    const pending = data.rows.filter((r) => r.pending > 0);

    return (
        <div className="an-stack-y">
            <div className="an-stats">
                <Stat icon="users" label="GVCN năm học này" value={fInt(s.homeroom)} sub={`${fInt(s.students)} học sinh · ${s.teachers_total} giáo viên`} tone="sky" />
                <Stat icon="bell" label="GVCN còn thông báo chưa đọc" value={fInt(s.with_pending)} sub={`trên ${s.notices_considered} thông báo gửi giáo viên (30 ngày)`} tone={s.with_pending ? 'warn' : 'ok'} />
                <Stat icon="check" label="GVCN đã đọc hết" value={fInt(s.homeroom - s.with_pending)} tone="ok" />
                <Stat icon="alert" label="Chưa có tài khoản GVCN" value={fInt(s.no_account)} sub="không nhận được thông báo trên cổng" tone={s.no_account ? 'bad' : 'mute'} />
            </div>

            <div className="an-grid2">
                <Card title="Thông báo chưa đọc theo GVCN" icon="bell" sub="GVCN còn nhiều thông báo cần đọc nhất">
                    {pending.length === 0 ? <p className="an-muted">Tất cả GVCN đã đọc hết thông báo. 🎉</p> : <HBars data={[...pending].sort((a, b) => b.pending - a.pending).slice(0, 8).map((r) => ({ label: `${r.name} (${r.class_name})`, value: r.pending, color: '#f59e0b', hint: r.pending_titles.join(' • ') }))} color="#f59e0b" onClick={(i) => openRoster([...pending].sort((a, b) => b.pending - a.pending)[i].class_id)} />}
                </Card>
                <Card title="Thao tác nhanh với GVCN" icon="send">
                    <div className="an-quick col">
                        <button onClick={() => quick({ audience: 'homeroom', title: 'Thông báo gửi các GVCN', body: 'Kính gửi quý thầy cô giáo viên chủ nhiệm: ' })}><span style={{ background: '#7c3aed' }}><Icon n="send" s={18} /></span><b>Nhắn tất cả {s.homeroom} GVCN</b><small>Tin nhanh vào hộp thư GVCN</small></button>
                        <button disabled={!pending.length} onClick={() => quick({ audience: 'homeroom', title: 'Nhắc đọc thông báo của nhà trường', body: `Hiện có ${s.with_pending} GVCN còn thông báo chưa đọc. Đề nghị quý thầy cô mở mục Thông báo trên cổng để cập nhật.` })}><span style={{ background: '#d97706' }}><Icon n="bell" s={18} /></span><b>Nhắc GVCN chưa đọc</b><small>Soạn sẵn lời nhắc</small></button>
                        <button onClick={() => compose({ to_teachers: true, category: 'meeting', title: 'Họp giáo viên chủ nhiệm' })}><span style={{ background: '#0284c7' }}><Icon n="edit" s={18} /></span><b>Thông báo chính thức cho giáo viên</b><small>Có theo dõi đọc, xác nhận</small></button>
                    </div>
                </Card>
            </div>

            <Card title="Danh sách GVCN & lớp" icon="users" flush sub="Bấm một dòng để xem học sinh của lớp"
                  actions={<Seg small value={grade} onChange={setGrade} options={[{ v: 'all', label: 'Tất cả' }, { v: '10', label: 'Khối 10' }, { v: '11', label: 'Khối 11' }, { v: '12', label: 'Khối 12' }]} />}>
                <DataTable<HomeroomRow & { id: number }> pageSize={10} rows={rows.map((r) => ({ ...r, id: r.class_id }))} onRow={(r) => openRoster(r.class_id)} search={(r) => `${r.name} ${r.code} ${r.class_name}`} searchPlaceholder="Tìm GVCN, lớp…" cols={[
                    { key: 'class_name', label: 'Lớp', sort: (r) => r.class_name, render: (r) => <b className="an-cls">{r.class_name}</b> },
                    { key: 'name', label: 'Giáo viên chủ nhiệm', sort: (r) => r.name, render: (r) => <span className="an-person"><Avatar name={r.name} size={32} /><span><b>{r.name}</b><small>{r.code}{r.phone ? ` · ${r.phone}` : ''}</small></span></span> },
                    { key: 'students', label: 'Sĩ số', align: 'center', sort: (r) => r.students },
                    { key: 'pending', label: 'Thông báo chưa đọc', align: 'center', sort: (r) => r.pending, render: (r) => r.pending ? <Badge tone="warn" dot>{r.pending} chưa đọc</Badge> : <Badge tone="ok" dot>Đã đọc hết</Badge> },
                    { key: 'last_read_at', label: 'Đọc gần nhất', sort: (r) => r.last_read_at, render: (r) => r.last_read_at ? ago(r.last_read_at) : '—' },
                    { key: 'acc', label: 'Tài khoản', align: 'center', render: (r) => r.has_account ? <Badge tone="sky">{r.last_login_at ? `Đăng nhập ${ago(r.last_login_at)}` : 'Chưa đăng nhập'}</Badge> : <Badge tone="bad">Chưa có</Badge> },
                    { key: 'act', label: '', align: 'right', render: (r) => <span className="an-row-act inline"><button title="Gửi thông báo cho học sinh & phụ huynh lớp này" onClick={(e) => { e.stopPropagation(); compose({ to_students: true, to_parents: true, class_ids: [r.class_id] }); }}><Icon n="send" s={16} /></button><button title="Nhắn GVCN này" onClick={(e) => { e.stopPropagation(); quick({ audience: 'homeroom', title: `Gửi GVCN lớp ${r.class_name}`, body: `Kính gửi ${r.name} (GVCN lớp ${r.class_name}): ` }); }}><Icon n="bell" s={16} /></button></span> },
                ]} />
            </Card>
        </div>
    );
}