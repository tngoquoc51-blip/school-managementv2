'use client';
import { useEffect, useState } from 'react';
import { api, ATT, EV, fmtDate, fmtDT, LvError, QUICK_NO, QUICK_OK, range, STATUS, Toast } from '../_lib/lv';

export default function DetailDrawer({ id, onClose, onChanged, toast }: { id: number; onClose: () => void; onChanged: () => void; toast: Toast }) {
    const [d, setD] = useState<any>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const load = () => api(String(id)).then(setD).catch((e) => { toast(e.message, 'err', 'Không tải được đơn'); onClose(); });
    useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

    const run = async (fn: () => Promise<any>, ok: string) => {
        setBusy(true);
        try { await fn(); toast(ok, 'ok'); setNote(''); onChanged(); await load(); } catch (e) { toast((e as LvError).message, 'err', 'Không thực hiện được'); }
        setBusy(false);
    };
    if (!d) return <div className="lv-ov"><div className="lv-pn"><div className="lv-empty">Đang tải đơn…</div></div></div>;
    const pending = d.status === 'pending';
    const review = (decision: 'approve' | 'reject') => {
        if (decision === 'reject' && !note.trim()) { toast('Nhập lý do từ chối để gửi cho học sinh.', 'err', 'Thiếu lý do'); return; }
        run(() => api(`${id}/review`, { method: 'POST', body: { decision, note: note.trim() || null } }), decision === 'approve' ? 'Đã duyệt đơn xin nghỉ' : 'Đã từ chối đơn xin nghỉ');
    };
    return (
        <div className="lv-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <aside className="lv-pn">
                <h2>{d.full_name}</h2>
                <p className="lv-sub">{d.code} · đơn #{d.id} · gửi {fmtDT(d.created_at)}</p>
                <span className={`lv-pill ${STATUS[d.status].tone}`}>{STATUS[d.status].label}</span>
                {d.overdue && <div className="lv-note b">Đơn đã chờ {d.age_days} ngày chưa được xử lý.</div>}
                {d.overlap && <div className="lv-note w">Học sinh còn đơn khác (chờ duyệt hoặc đã duyệt) trùng khoảng ngày này.</div>}
                <dl className="lv-kv" style={{ marginTop: 14 }}>
                    <dt>Loại nghỉ</dt><dd>{d.type_label}</dd><dt>Thời gian</dt><dd>{range(d.from_date, d.to_date)} ({d.days} ngày)</dd>
                    <dt>Lý do</dt><dd style={{ fontWeight: 500 }}>{d.reason}</dd>
                    {d.reviewer_note && <><dt>Phản hồi</dt><dd style={{ fontWeight: 500 }}>{d.reviewer_note}</dd></>}
                    <dt>Năm học này</dt><dd>{d.year_stats.excused} buổi có phép · <span style={{ color: d.year_stats.unexcused > 5 ? '#dc2626' : undefined }}>{d.year_stats.unexcused} buổi không phép</span> · {d.year_stats.late} lần muộn</dd>
                </dl>

                {pending && (
                    <>
                        <h3 className="lv-h3">Xử lý đơn</h3>
                        <textarea className="lv-in" style={{ width: '100%', minHeight: 70 }} placeholder="Phản hồi cho học sinh (bắt buộc khi từ chối)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} />
                        <div className="lv-quick">{[...QUICK_OK, ...QUICK_NO].map((t) => <button key={t} type="button" onClick={() => setNote(t)}>{t}</button>)}</div>
                        <div className="lv-acts">
                            <button className="lv-btn ok" disabled={busy} onClick={() => review('approve')}>✓ Duyệt đơn</button>
                            <button className="lv-btn bad" disabled={busy} onClick={() => review('reject')}>✕ Từ chối</button>
                            <button className="lv-btn" disabled={busy} onClick={() => confirm('Hủy đơn này?') && run(() => api(`${id}/cancel`, { method: 'POST', body: { note: note.trim() || null } }), 'Đã hủy đơn')}>Hủy đơn</button>
                        </div>
                    </>
                )}
                {d.status === 'rejected' && <div className="lv-acts"><button className="lv-btn" disabled={busy} onClick={() => run(() => api(`${id}/reopen`, { method: 'POST' }), 'Đã mở lại đơn')}>Mở lại để duyệt</button></div>}

                <h3 className="lv-h3">Điểm danh trong thời gian nghỉ</h3>
                {d.records.length ? <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{d.records.map((r: any) => <span key={r.att_date} className={`lv-pill ${ATT[r.status].tone}`} title={ATT[r.status].label}>{fmtDate(r.att_date).slice(0, 5)} · {ATT[r.status].label}</span>)}</div> : <span style={{ color: '#64748b', fontSize: 13 }}>Chưa có dữ liệu điểm danh trong khoảng này.</span>}

                <h3 className="lv-h3">Các đơn nghỉ khác của học sinh</h3>
                {d.history.length ? <div className="lv-tl">{d.history.map((h: any) => <div key={h.id}><b>{range(h.from_date, h.to_date)}</b> <span className={`lv-pill ${STATUS[h.status].tone}`}>{STATUS[h.status].label}</span></div>)}</div> : <span style={{ color: '#64748b', fontSize: 13 }}>Chưa có đơn nào khác.</span>}

                <h3 className="lv-h3">Nhật ký xử lý</h3>
                {d.log.length ? <div className="lv-tl">{d.log.map((l: any, i: number) => <div key={i}><b>{EV[l.action] ?? l.action}</b>{l.note ? ` — ${l.note}` : ''}<small>{fmtDT(l.created_at)}{l.staff_name ? ` · ${l.staff_name}` : ''}</small></div>)}</div> : <span style={{ color: '#64748b', fontSize: 13 }}>Chưa có thao tác nào được ghi lại.</span>}
                <div className="lv-acts"><button className="lv-btn" onClick={onClose}>Đóng</button></div>
            </aside>
        </div>
    );
}