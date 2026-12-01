'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Modal, Skeleton, useToast } from '../settings/ui';
import { Bars, Donut, Kpi, Meter } from './charts';
import { errMsg, fmtD, nf, reportApi, useData } from './api';
import { TabProps } from './Overview';

export default function Students({ f, tick }: TabProps) {
    const toast = useToast();
    const { data: d, loading, err } = useData(() => reportApi.students(f), [f.year, f.grade, tick]);
    const [cls, setCls] = useState<any>(null);
    const [detail, setDetail] = useState<any>(null);
    const [q, setQ] = useState('');

    const open = async (c: any) => {
        setCls(c); setDetail(null); setQ('');
        try { setDetail(await reportApi.classDetail(c.id, f)); } catch (e) { toast('err', 'Không tải được lớp', errMsg(e)); setCls(null); }
    };

    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const k = d.kpi;
    const students = (detail?.students || []).filter((s: any) => !q || (s.name + s.code).toLowerCase().includes(q.toLowerCase()));

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Tổng học sinh" value={nf(k.total)} sub={`${k.classes} lớp`} />
                <Kpi label="Sĩ số trung bình" value={nf(k.avg_size, 1)} sub="học sinh / lớp" color="var(--st-accent)" />
                <Kpi label="Nam" value={nf(k.male)} sub={`${k.total ? Math.round((k.male / k.total) * 100) : 0}% tổng số`} color="#0b63ce" />
                <Kpi label="Nữ" value={nf(k.female)} sub={`${k.total ? Math.round((k.female / k.total) * 100) : 0}% tổng số`} color="#ec4899" />
                <Kpi label="Chỗ còn trống" value={nf(Math.max(0, k.capacity - k.total))} sub={`Sức chứa ${nf(k.capacity)}`} color="var(--st-ok)" />
            </div>

            <div className="rp-grid3">
                <Card icon="user" title="Giới tính"><Donut data={d.gender} /></Card>
                <Card icon="calendar" title="Năm sinh" desc="Phân bố học sinh theo năm sinh"><Bars data={d.birth_year} height={190} /></Card>
                <Card icon="school" title="Khóa nhập học"><Bars data={d.admission} height={190} color="var(--st-accent)" /></Card>
            </div>

            <Card icon="school" title="Sĩ số các lớp" desc="Bấm vào một lớp để xem danh sách học sinh, điểm, chuyên cần, hạnh kiểm" flush>
                {d.classes.length === 0 ? <Empty text="Không có lớp nào" /> : (
                    <div className="st-tw"><table className="st-table">
                        <thead><tr><th>Lớp</th><th>Khối</th><th>GVCN</th><th>Sĩ số</th><th>Nam</th><th>Nữ</th><th style={{ minWidth: 160 }}>Lấp đầy</th></tr></thead>
                        <tbody>{d.classes.map((c: any) => (
                            <tr key={c.id} className="rp-click" onClick={() => open(c)}>
                                <td><b>{c.name}</b></td><td>{c.grade}</td><td>{c.homeroom || <span className="rp-note">Chưa có</span>}</td>
                                <td><b>{c.total}</b> / {c.capacity}</td><td>{c.male}</td><td>{c.female}</td>
                                <td><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Meter value={c.fill} warnBelow={60} /><span>{c.fill}%</span></div></td>
                            </tr>))}</tbody></table></div>
                )}
            </Card>

            {cls && (
                <Modal right title={`Lớp ${cls.name}`} onClose={() => setCls(null)}
                       footer={<><Btn icon="download" onClick={() => reportApi.download('students', { ...f, class_id: cls.id }).catch((e) => toast('err', 'Không xuất được', errMsg(e)))}>Xuất danh sách (CSV)</Btn></>}>
                    {!detail ? <Skeleton rows={3} /> : (
                        <>
                            <div className="st-search" style={{ display: 'block', position: 'relative', margin: 0 }}>
                                <input className="st-in" placeholder="Tìm tên hoặc mã học sinh…" value={q} onChange={(e) => setQ(e.target.value)} />
                            </div>
                            <div className="rp-note">{students.length} học sinh · điểm TB học kỳ {detail.semester}</div>
                            <div className="st-tw"><table className="st-table">
                                <thead><tr><th>Học sinh</th><th>ĐTB</th><th>Vắng P/KP</th><th>Hạnh kiểm</th></tr></thead>
                                <tbody>{students.map((s: any) => (
                                    <tr key={s.id}>
                                        <td><b>{s.name}</b><div className="rp-note">{s.code} · {s.gender} · {fmtD(s.birth_date)}</div></td>
                                        <td>{s.avg != null ? <Badge kind={s.avg >= 8 ? 'ok' : s.avg >= 5 ? 'info' : 'bad'}>{s.avg}</Badge> : '—'}</td>
                                        <td>{s.excused}/{s.unexcused}{s.late ? <span className="rp-note"> · muộn {s.late}</span> : null}</td>
                                        <td>{s.conduct ? <Badge kind={s.conduct === 'Tốt' ? 'ok' : s.conduct === 'Chưa đạt' ? 'bad' : 'info'}>{s.conduct}</Badge> : '—'}</td>
                                    </tr>))}</tbody></table></div>
                        </>
                    )}
                </Modal>
            )}
        </>
    );
}