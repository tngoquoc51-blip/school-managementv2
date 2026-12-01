'use client';

import { useEffect, useState } from 'react';
import { errMsg, gradeApi } from '../gradesService';
import type { Meta, Overview } from '../types';
import { Empty, Ic, Ring, Skeleton, ago, cx, dt, fmt2 } from '../ui';

export default function OverviewView({ meta, semester, onSemester, onOpen, onHomeroom, onRequests }: {
    meta: Meta; semester: number; onSemester: (s: number) => void;
    onOpen: (classId: number, subjectId: number, sem: number) => void; onHomeroom: (classId: number) => void; onRequests: () => void;
}) {
    const [d, setD] = useState<Overview | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => {
        let live = true; setD(null); setErr('');
        gradeApi.overview(semester).then((x) => live && setD(x)).catch((e) => live && setErr(errMsg(e)));
        return () => { live = false; };
    }, [semester]);

    const win = meta.windows.find((w) => w.semester === semester);
    if (err) return <div className="gr-card"><Empty icon="alert" title="Không tải được tổng quan" text={err} /></div>;
    if (!d) return <div className="gr" style={{ gap: 14 }}><Skeleton h={110} /><Skeleton h={180} n={2} /></div>;

    const t = d.totals;
    return (
        <div className="gr" style={{ gap: 16 }}>
            <div className="gr-two">
                <div className="gr-card gr-pad" style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Ring percent={t.percent} color={t.percent >= 100 ? '#0e9f6e' : '#1769e0'} />
                    <div style={{ flex: 1, minWidth: 200 }}>
                        <div className="gr-bar" style={{ marginBottom: 6 }}>
                            <h3 style={{ margin: 0, fontSize: 16 }}>Tiến độ nhập điểm học kỳ {semester}</h3>
                            <div className="gr-seg">{[1, 2].map((s) => <button key={s} className={cx(semester === s && 'on')} onClick={() => onSemester(s)}>HK{s}</button>)}</div>
                        </div>
                        <p className="gr-muted" style={{ margin: '0 0 10px' }}>{t.done}/{t.total} lượt điểm đã hoàn tất trên {t.classes} lớp-môn bạn phụ trách.</p>
                        <div className="gr-bar">
                            <span className="gr-chip ok"><Ic n="unlock" s={13} />{t.open} đang mở</span>
                            <span className="gr-chip bad"><Ic n="lock" s={13} />{t.locked} đang khóa</span>
                            {t.pending_requests > 0 && <button className="gr-chip warn" style={{ border: 0, cursor: 'pointer' }} onClick={onRequests}><Ic n="key" s={13} />{t.pending_requests} yêu cầu chờ duyệt</button>}
                        </div>
                    </div>
                </div>
                <div className={cx('gr-lock', win?.open ? 'open' : 'closed')} style={{ alignSelf: 'stretch' }}>
                    <div className="gr-lock-ic"><Ic n={win?.open ? 'unlock' : 'lock'} s={22} /></div>
                    <div><b>{win?.open ? `Học kỳ ${semester}: nhà trường đang mở nhập điểm` : `Học kỳ ${semester}: đang khóa nhập điểm`}</b>
                        <span>{win?.open ? (win.closes_at ? `Tự đóng lúc ${dt(win.closes_at)}.` : 'Chưa đặt hạn đóng.') : 'Chỉ Giáo vụ/Quản trị mới mở được. Bạn có thể xin mở riêng từng lớp-môn.'}{win?.note ? ` — ${win.note}` : ''}</span></div>
                </div>
            </div>

            <div>
                <h3 className="gr-h2"><Ic n="book" />Lớp - môn tôi dạy</h3>
                {d.items.length === 0 ? <div className="gr-card"><Empty title="Chưa có phân công giảng dạy" text="Liên hệ Giáo vụ nếu bạn cho rằng đây là nhầm lẫn." /></div> :
                    <div className="gr-grid">{d.items.map((a) => (
                        <button key={a.cs_id} className="gr-card gr-cls" onClick={() => onOpen(a.class_id, a.subject_id, semester)}>
                            <div className="gr-cls-top">
                                <div className="gr-cls-av">{a.class_name}</div>
                                <div style={{ minWidth: 0 }}><h3>{a.subject_name}</h3><p>Khối {a.grade} · {a.total} học sinh</p></div>
                                <span className={cx('gr-chip', 'gr-grow', a.lock.open ? 'ok' : 'bad')} style={{ marginLeft: 'auto', flex: 'none' }}><Ic n={a.lock.open ? 'unlock' : 'lock'} s={12} />{a.lock.open ? 'Mở' : 'Khóa'}</span>
                            </div>
                            <div className={cx('gr-progress', a.percent >= 100 && 'ok')}><i style={{ width: `${a.percent}%` }} /></div>
                            <div className="gr-row"><span>Đã có điểm: <b>{a.done}/{a.total}</b> ({a.percent}%)</span><span>TB lớp: <b>{fmt2(a.avg)}</b></span></div>
                            <div className="gr-row"><span className={a.below ? 'gr-chip bad' : 'gr-muted'}>{a.below ? `${a.below} HS dưới 5.0` : 'Không có HS dưới 5.0'}</span><span className="gr-muted gr-sm">Sửa {ago(a.last_at)}</span></div>
                        </button>))}</div>}
            </div>

            {d.homeroom.length > 0 && <div>
                <h3 className="gr-h2"><Ic n="home" />Lớp chủ nhiệm</h3>
                <div className="gr-grid">{d.homeroom.map((h) => (
                    <button key={h.class_id} className="gr-card gr-cls" onClick={() => onHomeroom(h.class_id)}>
                        <div className="gr-cls-top"><div className="gr-cls-av" style={{ background: 'linear-gradient(135deg,#6d5bf6,#a78bfa)' }}>{h.class_name}</div>
                            <div><h3>Lớp {h.class_name}</h3><p>{h.students} học sinh · {h.subjects} môn</p></div></div>
                        <div className="gr-progress"><i style={{ width: `${h.percent}%` }} /></div>
                        <div className="gr-row"><span>Hoàn tất điểm cả lớp: <b>{h.percent}%</b></span><span>TB lớp: <b>{fmt2(h.avg)}</b></span></div>
                    </button>))}</div>
            </div>}

            <div className="gr-card gr-pad">
                <h3 className="gr-h2"><Ic n="history" />Thay đổi gần đây của tôi</h3>
                {d.recent.length === 0 ? <p className="gr-muted" style={{ margin: 0 }}>Chưa có thay đổi nào được ghi.</p> :
                    <div style={{ display: 'flex', flexDirection: 'column' }}>{d.recent.map((r) => (
                        <div key={r.id} className="gr-row" style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
                            <span><b>{r.full_name}</b> · {r.class_name} · {r.subject_name} · {r.column_label}</span>
                            <span><span className="gr-chip mute">{r.old_value ?? '–'}</span> → <span className="gr-chip info">{r.new_value ?? '–'}</span> <span className="gr-muted gr-sm">{ago(r.created_at)}</span></span>
                        </div>))}</div>}
            </div>
        </div>
    );
}