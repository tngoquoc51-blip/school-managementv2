'use client';

import { useCallback, useEffect, useState } from 'react';
import { errMsg, gradeApi } from '../gradesService';
import type { Meta, UnlockRequest } from '../types';
import { Empty, Ic, Modal, Skeleton, cx, dt, useToast } from '../ui';
import type { Sel } from './EntryView';

const ST: Record<string, [string, string]> = { pending: ['warn', 'Chờ duyệt'], approved: ['ok', 'Đã mở khóa'], rejected: ['bad', 'Từ chối'], cancelled: ['mute', 'Đã hủy'] };

export function UnlockModal({ meta, preset, onClose, onDone }: { meta: Meta; preset: Sel | null; onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const first = meta.assignments[0];
    const [key, setKey] = useState(preset ? `${preset.class_id}:${preset.subject_id}` : first ? `${first.class_id}:${first.subject_id}` : '');
    const [sem, setSem] = useState(preset?.semester ?? meta.current_semester);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const submit = async () => {
        const [c, s] = key.split(':').map(Number); setBusy(true);
        try { await gradeApi.createRequest({ class_id: c, subject_id: s, semester: sem, reason }); toast('ok', 'Đã gửi yêu cầu', 'Giáo vụ sẽ xem xét và mở khóa cho lớp/môn này.'); onDone(); }
        catch (e) { toast('err', 'Không gửi được', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title="Xin mở khóa nhập điểm" icon="key" onClose={onClose}
               footer={<><button className="gr-btn" onClick={onClose}>Hủy</button><button className="gr-btn primary" disabled={busy || reason.trim().length < 10} onClick={submit}><Ic n="send" s={16} />{busy ? 'Đang gửi…' : 'Gửi yêu cầu'}</button></>}>
            <div className="gr-field"><label>Lớp - môn</label>
                <select className="gr-select" style={{ width: '100%' }} value={key} onChange={(e) => setKey(e.target.value)}>
                    {meta.assignments.map((a) => <option key={a.cs_id} value={`${a.class_id}:${a.subject_id}`}>{a.class_name} — {a.subject_name}</option>)}</select></div>
            <div className="gr-field"><label>Học kỳ</label><div className="gr-seg">{[1, 2].map((s) => <button key={s} className={cx(sem === s && 'on')} onClick={() => setSem(s)}>Học kỳ {s}</button>)}</div></div>
            <div className="gr-field"><label>Lý do cần nhập/sửa điểm (tối thiểu 10 ký tự)</label>
                <textarea className="gr-text" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Cần bổ sung điểm kiểm tra 1 tiết của 3 học sinh vắng có phép, đã có biên bản của tổ chuyên môn." autoFocus /></div>
            <p className="gr-sm gr-muted" style={{ margin: 0 }}>Khi được duyệt, lớp/môn này sẽ được mở trong thời gian Giáo vụ quy định (mặc định 48 giờ), sau đó tự khóa lại.</p>
        </Modal>
    );
}

export default function RequestsView({ meta, onNew }: { meta: Meta; onNew: () => void }) {
    const toast = useToast();
    const [rows, setRows] = useState<UnlockRequest[] | null>(null);
    const [err, setErr] = useState('');
    const load = useCallback(() => { gradeApi.requests().then(setRows).catch((e) => setErr(errMsg(e))); }, []);
    useEffect(() => { load(); }, [load]);
    const cancel = async (id: number) => { try { await gradeApi.cancelRequest(id); toast('ok', 'Đã hủy yêu cầu'); load(); } catch (e) { toast('err', 'Không hủy được', errMsg(e)); } };

    return (
        <div className="gr" style={{ gap: 14 }}>
            <div className="gr-lock view"><div className="gr-lock-ic"><Ic n="shield" s={22} /></div>
                <div><b>Vì sao điểm bị khóa?</b><span>Để tránh sửa điểm ngoài ý muốn, hệ thống khóa nhập điểm theo từng học kỳ. Chỉ Giáo vụ/Quản trị mới mở được. Cần nhập bổ sung hoặc đính chính, hãy gửi yêu cầu kèm lý do.</span></div>
                <button className="gr-btn primary" style={{ marginLeft: 'auto' }} disabled={meta.read_only || !meta.assignments.length} onClick={onNew}><Ic n="key" s={16} />Gửi yêu cầu mới</button></div>
            {err && <div className="gr-card"><Empty icon="alert" title="Không tải được yêu cầu" text={err} /></div>}
            {!rows && !err && <Skeleton h={70} n={3} />}
            {rows && (rows.length === 0 ? <div className="gr-card"><Empty icon="key" title="Chưa có yêu cầu nào" text="Các yêu cầu mở khóa của bạn và kết quả duyệt sẽ hiện ở đây." /></div> :
                <div className="gr-card" style={{ overflow: 'hidden' }}>{rows.map((r) => (
                    <div key={r.id} style={{ padding: '14px 18px', borderBottom: '1px solid var(--line)', display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                        <div style={{ flex: 1, minWidth: 220 }}>
                            <div className="gr-bar"><b>{r.class_name} — {r.subject_name}</b><span className="gr-chip mute">HK{r.semester}</span><span className={cx('gr-chip', ST[r.status][0])}>{ST[r.status][1]}</span></div>
                            <div style={{ margin: '5px 0', fontSize: 13 }}>{r.reason}</div>
                            <div className="gr-sm gr-muted">Gửi {dt(r.created_at)}{r.decided_by_name ? ` · ${r.decided_by_name} xử lý ${dt(r.decided_at)}` : ''}{r.status === 'approved' && r.expires_at ? ` · mở đến ${dt(r.expires_at)}` : ''}{r.decision_note ? ` · “${r.decision_note}”` : ''}</div>
                        </div>
                        {r.status === 'pending' && <button className="gr-btn sm danger" onClick={() => cancel(r.id)}>Hủy yêu cầu</button>}
                    </div>))}</div>)}
        </div>
    );
}