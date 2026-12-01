'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../ui/Icons';
import { ConfirmDialog } from '../ui/Modal';
import { useToast } from '../ui/Toast';
import { gradeService } from '../../services/gradeService';
import type { GradeWindow } from '../../types/grades';
import { fmtDateTime } from '../classes/shared';
import ExpiryPicker from '@/modules/academic/grades/ExpiryPicker';

interface Props {
    win: GradeWindow;
    yearId: number;
    onChanged: () => void;
    onManageExceptions: () => void;
}

function useCountdown(target: string | null) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!target) return;
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, [target]);
    if (!target) return null;
    const diff = new Date(target).getTime() - now;
    if (diff <= 0) return 'Sắp tự khóa';
    const h = Math.floor(diff / 3_600_000);
    const d = Math.floor(h / 24);
    const m = Math.floor((diff % 3_600_000) / 60_000);
    if (d > 0) return `Còn ${d} ngày ${h % 24} giờ`;
    if (h > 0) return `Còn ${h} giờ ${m} phút`;
    return `Còn ${m} phút`;
}

/** Bộ đếm ngược riêng: chỉ nó tự vẽ lại mỗi giây, không làm giật hộp thoại bên trong thẻ. */
function Countdown({ target }: { target: string }) {
    const text = useCountdown(target);
    return text ? <span className="a-badge warn">⏱ {text}</span> : null;
}


/**
 * Hộp thoại mở nhập điểm — render THẲNG ra document.body (portal), tự giữ state riêng.
 * Không nằm trong thẻ học kỳ nên không bị hiệu ứng hover/transform của thẻ và không bị vẽ lại theo trang => hết giật.
 */
function OpenDialog({ semester, busy, onClose, onSubmit }: { semester: number; busy: boolean; onClose: () => void; onSubmit: (closesAt: string, note: string) => void }) {
    const [closesAt, setClosesAt] = useState('');
    const [note, setNote] = useState('');
    const [ready, setReady] = useState(false);
    useEffect(() => {
        setReady(true);
        const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
        const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', h);
        return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', h); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    if (!ready) return null;
    const btn: any = { height: 42, padding: '0 20px', borderRadius: 12, border: '1.5px solid #dbe5f1', background: '#fff', color: '#0a2540', fontWeight: 700, fontSize: 14, cursor: 'pointer' };
    return createPortal(
        <div onMouseDown={(e) => e.target === e.currentTarget && onClose()} style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(8,24,48,.6)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '8vh 16px', overflowY: 'auto' }}>
            <div role="dialog" aria-modal="true" style={{ width: 'min(540px,100%)', background: '#fff', color: '#0a2540', borderRadius: 22, boxShadow: '0 40px 90px -30px rgba(8,24,48,.7)', fontFamily: 'inherit' }}>
                <div style={{ display: 'flex', gap: 12, padding: '20px 24px 14px', borderBottom: '1px solid #e4ebf4' }}>
                    <div style={{ flex: 1 }}>
                        <h3 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Mở nhập điểm học kỳ {semester}</h3>
                        <p style={{ margin: '4px 0 0', fontSize: 14, color: '#6a7d96' }}>Giáo viên sẽ nhập/sửa điểm được ngay sau khi mở</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Đóng" style={{ ...btn, height: 38, width: 38, padding: 0, fontSize: 18 }}>×</button>
                </div>
                <div style={{ display: 'grid', gap: 18, padding: '18px 24px' }}>
                    <ExpiryPicker label="Tự động khóa lúc" value={closesAt} onChange={setClosesAt} />
                    <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 800, color: '#6a7d96', textTransform: 'uppercase', letterSpacing: '.04em' }}>Ghi chú
                        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Mở nhập điểm giữa kỳ" style={{ height: 42, borderRadius: 10, border: '1.5px solid #dbe5f1', padding: '0 12px', fontSize: 14, fontWeight: 500, textTransform: 'none', letterSpacing: 0, color: '#0a2540', boxSizing: 'border-box', width: '100%' }} />
                    </label>
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', padding: '14px 24px', borderTop: '1px solid #e4ebf4', background: '#f5f8fc', borderRadius: '0 0 22px 22px' }}>
                    <button type="button" style={btn} onClick={onClose}>Hủy</button>
                    <button type="button" disabled={busy} onClick={() => onSubmit(closesAt, note.trim())} style={{ ...btn, background: 'linear-gradient(135deg,#0b6fc2,#0f4c81)', borderColor: '#0f4c81', color: '#fff', opacity: busy ? .7 : 1 }}>{busy ? 'Đang mở…' : 'Mở nhập điểm'}</button>
                </div>
            </div>
        </div>,
        document.body
    );
}

/** Thẻ công tắc khóa/mở nhập điểm cho 1 học kỳ — hành động trung tâm của cả module. */
export function SemesterWindowCard({ win, yearId, onChanged, onManageExceptions }: Props) {
    const toast = useToast();
    const isOpen = win.status === 'open';
    const [busy, setBusy] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState<'open' | 'close' | null>(null);
    const [note, setNote] = useState('');

    const exMultiClass = useMemo(() => new Set(win.exceptions.map((e) => e.class_id)).size, [win.exceptions]);

    const doOpen = async (closesAt: string, noteOpen: string) => {
        setBusy(true);
        try {
            await gradeService.open(yearId, win.semester, closesAt || null, noteOpen || null);
            toast.success(`Đã mở nhập điểm học kỳ ${win.semester}`, closesAt ? `Tự động khóa lúc ${new Date(closesAt).toLocaleString('vi-VN')}` : 'Giáo viên có thể nhập/sửa điểm ngay bây giờ.');
            setConfirmOpen(null); onChanged();
        } catch (e: any) { toast.error('Không thể mở kỳ nhập điểm', e?.response?.data?.message || 'Đã xảy ra lỗi.'); } finally { setBusy(false); }
    };

    const doClose = async () => {
        setBusy(true);
        try {
            await gradeService.close(yearId, win.semester, note || null);
            toast.success(`Đã khóa nhập điểm học kỳ ${win.semester}`, 'Giáo viên không thể tự ý nhập/sửa điểm nữa.');
            setConfirmOpen(null); setNote(''); onChanged();
        } catch (e: any) { toast.error('Không thể khóa kỳ nhập điểm', e?.response?.data?.message || 'Đã xảy ra lỗi.'); } finally { setBusy(false); }
    };

    return (
        <div className={`g-win ${isOpen ? 'g-win-open' : 'g-win-closed'}`}>
            <div className="g-win-band">
                <div className="g-win-band-ic"><Icon name={isOpen ? 'check' : 'door'} size={26} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <small>HỌC KỲ</small>
                    <h3>Học kỳ {win.semester}</h3>
                </div>
                <span className="g-win-pill">{isOpen ? 'MỞ' : 'KHÓA'}</span>
            </div>

            <div className="g-win-body">
                <div className="g-win-status-row">
                    <span className={`a-badge ${isOpen ? 'ok' : 'dng'}`}><i className="dot" />{isOpen ? 'Đang mở nhập điểm' : 'Đang khóa nhập điểm'}</span>
                    {isOpen && win.closes_at && <Countdown target={win.closes_at} />}
                </div>

                <div className="g-win-meta">
                    {isOpen ? (
                        <>
                            <div><span className="a-muted">Mở lúc</span><b>{fmtDateTime(win.opened_at)}</b></div>
                            <div><span className="a-muted">Tự khóa lúc</span><b>{win.closes_at ? fmtDateTime(win.closes_at) : 'Không đặt hạn'}</b></div>
                        </>
                    ) : (
                        <div className="g-win-meta-full"><span className="a-muted">Khóa lúc</span><b>{win.closed_at ? fmtDateTime(win.closed_at) : 'Chưa từng mở trong năm học này'}</b></div>
                    )}
                </div>
                {win.note && <p className="g-win-note">“{win.note}”</p>}

                <div className="a-row g-win-actions">
                    {isOpen ? (
                        <button className="a-btn dng" onClick={() => setConfirmOpen('close')}><Icon name="door" size={16} /> Khóa ngay</button>
                    ) : (
                        <button className="a-btn pri" onClick={() => setConfirmOpen('open')}><Icon name="check" size={16} /> Mở nhập điểm</button>
                    )}
                    <button className="a-btn" onClick={onManageExceptions}>
                        <Icon name="user" size={16} /> Ngoại lệ {exMultiClass > 0 && <span className="a-badge info" style={{ marginLeft: 4 }}>{exMultiClass} lớp</span>}
                    </button>
                </div>
            </div>

            <ConfirmDialog
                open={confirmOpen === 'close'} danger loading={busy} title={`Khóa nhập điểm học kỳ ${win.semester}?`} confirmText="Khóa ngay"
                message={<>Toàn bộ giáo viên sẽ <b>không thể nhập hoặc sửa điểm</b> cho học kỳ này nữa, trừ khi được cấp ngoại lệ riêng theo lớp/môn.</>}
                onConfirm={doClose} onClose={() => setConfirmOpen(null)}
            />

            {confirmOpen === 'open' && <OpenDialog semester={win.semester} busy={busy} onClose={() => setConfirmOpen(null)} onSubmit={doOpen} />}
        </div>
    );
}