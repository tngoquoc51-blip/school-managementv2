'use client';

import { useCallback, useEffect, useState } from 'react';
import { Modal } from '../components/ui/Modal';
import { Icon } from '../components/ui/Icons';
import { useToast } from '../components/ui/Toast';
import { fmtDateTime } from '../components/classes/shared';
import { gradeUnlockService, type AdminUnlockList, type AdminUnlockRequest, type UnlockStatus } from '../services/gradeUnlockService';

const TABS: { k: UnlockStatus | 'all'; l: string }[] = [
    { k: 'pending', l: 'Chờ duyệt' }, { k: 'approved', l: 'Đã mở khóa' }, { k: 'rejected', l: 'Từ chối' }, { k: 'all', l: 'Tất cả' },
];
const BADGE: Record<UnlockStatus, [string, string]> = { pending: ['warn', 'Chờ duyệt'], approved: ['ok', 'Đã mở khóa'], rejected: ['dng', 'Từ chối'], cancelled: ['mut', 'GV đã hủy'] };
const HOURS = [{ v: 4, l: '4 giờ' }, { v: 24, l: '1 ngày' }, { v: 48, l: '2 ngày (khuyến nghị)' }, { v: 72, l: '3 ngày' }, { v: 168, l: '7 ngày' }];

/** Giáo vụ / BGH duyệt yêu cầu mở khóa nhập điểm do giáo viên gửi. Duyệt = tạo "ngoại lệ" cho đúng lớp-môn trong N giờ. */
export default function GradeReviewPage() {
    const toast = useToast();
    const [tab, setTab] = useState<UnlockStatus | 'all'>('pending');
    const [data, setData] = useState<AdminUnlockList | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [target, setTarget] = useState<{ req: AdminUnlockRequest; mode: 'approve' | 'reject' } | null>(null);
    const [hours, setHours] = useState(48);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        setLoading(true); setError('');
        gradeUnlockService.list(tab).then(setData).catch((e) => setError(e?.response?.data?.message || 'Không tải được danh sách yêu cầu.')).finally(() => setLoading(false));
    }, [tab]);
    useEffect(() => { load(); }, [load]);

    const open = (req: AdminUnlockRequest, mode: 'approve' | 'reject') => { setTarget({ req, mode }); setHours(48); setNote(''); };
    const submit = async () => {
        if (!target) return;
        setBusy(true);
        try {
            const r = await gradeUnlockService.decide(target.req.id, target.mode, hours, note);
            toast.success(target.mode === 'approve' ? 'Đã duyệt và mở khóa' : 'Đã từ chối yêu cầu',
                target.mode === 'approve' ? `${target.req.class_name} — ${target.req.subject_name} mở đến ${fmtDateTime(r.expires_at)}.` : undefined);
            setTarget(null); load();
        } catch (e: any) { toast.error('Không xử lý được', e?.response?.data?.message || 'Đã xảy ra lỗi.'); } finally { setBusy(false); }
    };

    const c = data?.counts;
    return (
        <>
            <section className="a-hero">
                <div className="a-crumb">Học vụ <span>›</span> <a href="/admin/grades">Quản lý điểm</a> <span>›</span> Duyệt yêu cầu mở khóa</div>
                <h1>Duyệt yêu cầu mở khóa nhập điểm</h1>
                <p>Giáo viên gửi yêu cầu khi cần nhập bổ sung hoặc đính chính điểm lúc kỳ đang khóa. Duyệt sẽ mở riêng đúng lớp-môn đó trong thời gian bạn chọn rồi tự khóa lại.</p>
            </section>

            <div className="a-stats" style={{ marginBottom: 18 }}>
                <div className="a-card a-stat" style={{ ['--sc' as any]: 'var(--warn)' }}><div className="ic" style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}><Icon name="alert" size={22} /></div><div><b>{c?.pending ?? 0}</b><small>Đang chờ duyệt</small></div></div>
                <div className="a-card a-stat" style={{ ['--sc' as any]: 'var(--ok)' }}><div className="ic" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}><Icon name="check" size={22} /></div><div><b>{c?.approved ?? 0}</b><small>Đã duyệt</small></div></div>
                <div className="a-card a-stat" style={{ ['--sc' as any]: 'var(--danger)' }}><div className="ic" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}><Icon name="x" size={22} /></div><div><b>{c?.rejected ?? 0}</b><small>Đã từ chối</small></div></div>
            </div>

            <div className="a-row a-wrap" style={{ gap: 8, marginBottom: 14 }}>
                {TABS.map((t) => <button key={t.k} className={`a-btn sm ${tab === t.k ? 'pri' : ''}`} onClick={() => setTab(t.k)}>{t.l}{t.k === 'pending' && c?.pending ? ` (${c.pending})` : ''}</button>)}
            </div>

            {error ? (
                <div className="a-card a-empty"><h3 style={{ color: 'var(--ink)' }}>Không tải được dữ liệu</h3><p>{error}</p><button className="a-btn pri" onClick={load}>Thử lại</button></div>
            ) : loading || !data ? (
                <div className="a-cards">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="a-skel" style={{ height: 90 }} />)}</div>
            ) : data.items.length === 0 ? (
                <div className="a-card a-empty"><h3 style={{ color: 'var(--ink)' }}>Không có yêu cầu nào</h3><p>{tab === 'pending' ? 'Hiện không có yêu cầu mở khóa nào đang chờ.' : 'Chưa có yêu cầu trong mục này.'}</p></div>
            ) : (
                <div className="a-card"><div className="a-table-wrap"><table className="a-table">
                    <thead><tr><th>Giáo viên</th><th>Lớp – môn</th><th>Lý do</th><th>Gửi lúc</th><th>Trạng thái</th><th /></tr></thead>
                    <tbody>{data.items.map((r) => (
                        <tr key={r.id}>
                            <td><b>{r.teacher_name}</b></td>
                            <td>{r.class_name} — {r.subject_name}<div className="a-muted" style={{ fontSize: 12 }}>Học kỳ {r.semester}</div></td>
                            <td style={{ maxWidth: 340 }}>{r.reason}</td>
                            <td className="a-muted">{fmtDateTime(r.created_at)}</td>
                            <td><span className={`a-badge ${BADGE[r.status][0]}`}>{BADGE[r.status][1]}</span>
                                {r.decided_by_name && <div className="a-muted" style={{ fontSize: 12, marginTop: 4 }}>{r.decided_by_name}{r.status === 'approved' && r.expires_at ? ` · mở đến ${fmtDateTime(r.expires_at)}` : ''}{r.decision_note ? ` · “${r.decision_note}”` : ''}</div>}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{r.status === 'pending' && <>
                                <button className="a-btn sm pri" onClick={() => open(r, 'approve')}><Icon name="check" size={14} /> Duyệt</button>{' '}
                                <button className="a-btn sm" onClick={() => open(r, 'reject')}>Từ chối</button></>}</td>
                        </tr>))}</tbody>
                </table></div></div>
            )}

            {target && (
                <Modal open onClose={() => setTarget(null)} title={target.mode === 'approve' ? 'Duyệt và mở khóa' : 'Từ chối yêu cầu'}
                       subtitle={`${target.req.teacher_name} · ${target.req.class_name} — ${target.req.subject_name} · Học kỳ ${target.req.semester}`}
                       footer={<><button className="a-btn" onClick={() => setTarget(null)}>Hủy</button>
                           <button className="a-btn pri" disabled={busy} onClick={submit}>{busy ? 'Đang xử lý…' : target.mode === 'approve' ? 'Xác nhận mở khóa' : 'Xác nhận từ chối'}</button></>}>
                    <div className="a-field"><label>Lý do giáo viên nêu</label><div className="a-card-b" style={{ background: 'var(--surface-2)', borderRadius: 10 }}>{target.req.reason}</div></div>
                    {target.mode === 'approve' && <div className="a-field" style={{ marginTop: 12 }}><label>Mở trong bao lâu</label>
                        <select className="a-select" value={hours} onChange={(e) => setHours(+e.target.value)}>{HOURS.map((h) => <option key={h.v} value={h.v}>{h.l}</option>)}</select></div>}
                    <div className="a-field" style={{ marginTop: 12 }}><label>Ghi chú gửi giáo viên (không bắt buộc)</label>
                        <input className="a-input" value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: Nhớ nộp biên bản điều chỉnh cho tổ chuyên môn" /></div>
                </Modal>
            )}
        </>
    );
}