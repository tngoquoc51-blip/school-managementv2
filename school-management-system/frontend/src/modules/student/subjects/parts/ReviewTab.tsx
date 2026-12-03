// Đặt tại: frontend/src/modules/student/subjects/parts/ReviewTab.tsx
'use client';
import { useState } from 'react';
import { sb } from '../api';
import { REVIEW_STATUS, dmyHm, fmt } from '../format';
import { Card, Modal } from '../ui';

const COLS: [string, string][] = [['tx1', 'Thường xuyên 1'], ['tx2', 'Thường xuyên 2'], ['tx3', 'Thường xuyên 3'], ['tx4', 'Thường xuyên 4'], ['gk', 'Giữa kỳ'], ['ck', 'Cuối kỳ']];

export default function ReviewTab({ d, notify, reload }: { d: any; notify: (t: 'ok' | 'err' | 'info', s: string) => void; reload: () => void }) {
    const [semV, setSemV] = useState<number>(2);
    const [col, setCol] = useState('');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const s = d.semesters[semV - 1];
    const options = COLS.filter(([k]) => (k.startsWith('tx') ? s.tx[Number(k[2]) - 1] !== null && s.tx[Number(k[2]) - 1] !== undefined : s[k] !== null));
    const pending = d.reviews.some((r: any) => r.status === 'pending' && r.semester === semV && r.column_name === col);

    const submit = async () => {
        setBusy(true);
        try { const r = await sb.createReview({ grade_id: s.grade_id, column: col, reason: reason.trim() }); notify('ok', r.message); setConfirm(false); setReason(''); setCol(''); reload(); }
        catch (e: any) { notify('err', e.message); setConfirm(false); } finally { setBusy(false); }
    };
    const cancel = async (id: number) => {
        setBusy(true);
        try { const r = await sb.cancelReview(id); notify('ok', r.message); reload(); } catch (e: any) { notify('err', e.message); } finally { setBusy(false); }
    };
    if (d.subject.kind === 'pass') return <Card title="Yêu cầu xem lại điểm"><div className="sb-empty">Môn đánh giá Đạt / Chưa đạt không có điểm số để xem lại.</div></Card>;

    return (
        <>
            <Card title="Gửi yêu cầu xem lại điểm" right={<div className="sb-seg">{[1, 2].map((x) => <button key={x} className={semV === x ? 'on' : ''} onClick={() => { setSemV(x); setCol(''); }}>Học kỳ {x}</button>)}</div>}>
                {!d.features.reviews && <div className="sb-note">Chức năng này cần tạo bảng dữ liệu. Nhờ quản trị viên chạy file <b>student_subjects.sql</b>.</div>}
                <p className="sb-meta" style={{ margin: '0 0 12px' }}>Nếu em thấy điểm bị nhập sai hoặc nhầm lẫn, hãy gửi yêu cầu kèm lý do rõ ràng tới giáo viên bộ môn <b>{d.teacher.name ?? ''}</b>. Em đang gửi cho môn <b>{d.subject.name}</b>.</p>
                {s.grade_id === null ? <div className="sb-empty">Học kỳ này chưa có điểm.</div> : (
                    <div className="sb-field">
                        <label>Chọn cột điểm cần xem lại</label>
                        <div className="sb-chips">{options.map(([k, l]) => {
                            const v = k.startsWith('tx') ? s.tx[Number(k[2]) - 1] : s[k];
                            return <button key={k} type="button" className={`sb-chip ${col === k ? 'on' : ''}`} onClick={() => setCol(k)}>{l}: {fmt(v)}</button>;
                        })}</div>
                        <label htmlFor="sbreason" style={{ marginTop: 8 }}>Lý do (ít nhất 10 ký tự)</label>
                        <textarea id="sbreason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Em nhớ bài kiểm tra được 8.5 nhưng điểm trên hệ thống là 5.8" />
                        {pending && <div className="sb-note">Bạn đã gửi yêu cầu cho cột này và đang chờ giáo viên xử lý.</div>}
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="sb-meta">{reason.length}/500</span>
                            <button className="sb-btn pri" disabled={busy || !d.features.reviews || !col || reason.trim().length < 10 || pending} onClick={() => setConfirm(true)}>Gửi yêu cầu</button></div>
                    </div>
                )}
            </Card>

            <Card title="Yêu cầu đã gửi">
                {d.reviews.length === 0 ? <div className="sb-empty">Bạn chưa gửi yêu cầu nào cho môn này.</div> : (
                    <div className="sb-rows">{d.reviews.map((r: any) => (
                        <div key={r.id} className="sb-row" style={{ alignItems: 'flex-start' }}>
                            <div><b>{r.column_label} (HK{r.semester}) · điểm hiện tại {r.current_value}</b><span className="s">{r.reason}</span>
                                <span className="s">Gửi lúc {dmyHm(r.created_at)}{r.responded_at ? ` · xử lý lúc ${dmyHm(r.responded_at)}` : ''}</span>
                                {r.response && <span className="s" style={{ color: '#0c4a6e' }}>Phản hồi{r.responded_by ? ` (${r.responded_by})` : ''}: {r.response}</span>}</div>
                            <div style={{ textAlign: 'right', display: 'grid', gap: 6 }}>
                                <span className={`sb-badge ${REVIEW_STATUS[r.status]?.t ?? 'none'}`}>{REVIEW_STATUS[r.status]?.l ?? r.status}</span>
                                {r.status === 'pending' && <button className="sb-btn sm bad" disabled={busy} onClick={() => cancel(r.id)}>Hủy yêu cầu</button>}
                            </div>
                        </div>))}</div>
                )}
            </Card>

            {confirm && (
                <Modal title="Xác nhận gửi yêu cầu" onClose={() => setConfirm(false)}
                       foot={<><button className="sb-btn" onClick={() => setConfirm(false)}>Quay lại</button><button className="sb-btn pri" disabled={busy} onClick={submit}>{busy ? 'Đang gửi…' : 'Gửi yêu cầu'}</button></>}>
                    <p>Gửi yêu cầu xem lại <b>{COLS.find(([k]) => k === col)?.[1]}</b> môn <b>{d.subject.name}</b> (học kỳ {semV}) tới giáo viên <b>{d.teacher.name}</b>?</p>
                    <div className="sb-note">{reason}</div>
                </Modal>
            )}
        </>
    );
}