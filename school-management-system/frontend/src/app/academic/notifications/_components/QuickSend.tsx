'use client';

import { useEffect, useState } from 'react';
import { A } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import { useHub } from './context';
import { Drawer, Icon } from './ui';

const AUD = [
    { v: 'homeroom', label: 'Giáo viên chủ nhiệm', icon: 'users', hint: 'Các GVCN đang chủ nhiệm lớp' },
    { v: 'teachers', label: 'Tất cả giáo viên', icon: 'briefcase', hint: 'Toàn bộ giáo viên' },
    { v: 'students', label: 'Học sinh', icon: 'student', hint: 'Toàn bộ học sinh' },
    { v: 'all', label: 'Toàn trường', icon: 'bell', hint: 'Giáo viên + học sinh' },
];
const PRESETS = [
    { label: 'Nhắc nhập điểm', title: 'Nhắc hoàn thành nhập điểm', body: 'Đề nghị quý thầy cô hoàn thành nhập điểm thường xuyên trên hệ thống trước hạn quy định. Xin cảm ơn.' },
    { label: 'Nhắc điểm danh', title: 'Nhắc điểm danh đầu giờ', body: 'Nhắc quý thầy cô điểm danh đầu mỗi tiết học trên hệ thống để cập nhật chuyên cần kịp thời.' },
    { label: 'Họp khẩn', title: 'Họp khẩn tại phòng Giáo vụ', body: 'Mời các thầy cô có mặt tại phòng Giáo vụ lúc ... để trao đổi công việc.' },
];

/** Tin nhanh nội bộ: đẩy thẳng vào hộp thư của GVCN / giáo viên / học sinh, không cần soạn đầy đủ. */
export function QuickSend({ open, preset, onClose }: { open: boolean; preset?: { audience?: string; title?: string; body?: string }; onClose: () => void }) {
    const { toast } = useFeedback();
    const { bump } = useHub();
    const [aud, setAud] = useState('homeroom');
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [prio, setPrio] = useState('normal');
    const [busy, setBusy] = useState(false);
    const [errs, setErrs] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!open) return;
        setAud(preset?.audience || 'homeroom'); setTitle(preset?.title || ''); setBody(preset?.body || ''); setPrio('normal'); setErrs({});
    }, [open, preset]);

    const send = async () => {
        setBusy(true); setErrs({});
        try {
            const r = await A.quickSend({ title: title.trim(), body: body.trim(), audience: aud, priority: prio, type: 'general' });
            toast({ tone: 'success', title: 'Đã gửi tin nhanh', text: r.message });
            bump(); onClose();
        } catch (e: any) {
            setErrs(e.errors || {});
            toast({ tone: 'error', title: 'Chưa gửi được', text: e.message });
        } finally { setBusy(false); }
    };

    return (
        <Drawer open={open} onClose={onClose} z={95}>
            <div className="an-dr-body">
                <header className="an-dr-head"><button className="an-x" onClick={onClose}><Icon n="x" /></button><span className="an-cat-ic" style={{ background: 'rgba(255,255,255,.2)' }}><Icon n="send" s={26} /></span>
                    <div className="an-dr-id"><h2>Tin nhanh nội bộ</h2><p><span>Đẩy thẳng vào hộp thư người nhận – không cần duyệt</span></p></div></header>
                <div className="an-dr-scroll">
                    <div className="an-fld">Gửi tới
                        <div className="an-aud-grid">{AUD.map((a) => <button key={a.v} className={`an-aud ${aud === a.v ? 'on' : ''}`} onClick={() => setAud(a.v)}><Icon n={a.icon} s={20} /><b>{a.label}</b><small>{a.hint}</small></button>)}</div>
                    </div>
                    <div className="an-chips">{PRESETS.map((p) => <button key={p.label} className="an-chipbtn sky" onClick={() => { setTitle(p.title); setBody(p.body); }}>{p.label}</button>)}</div>
                    <label className="an-fld">Tiêu đề<em>*</em><input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Tiêu đề ngắn gọn" />{errs.title && <span className="an-err">{errs.title}</span>}</label>
                    <label className="an-fld">Nội dung<em>*</em><textarea rows={6} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Nhập nội dung tin nhắn…" />{errs.body && <span className="an-err">{errs.body}</span>}<small>{body.length}/2000</small></label>
                    <div className="an-fld">Mức ưu tiên<div className="an-chips"><button className={`an-chipbtn sky ${prio === 'normal' ? 'on' : ''}`} onClick={() => setPrio('normal')}>Bình thường</button><button className={`an-chipbtn bad ${prio === 'high' ? 'on' : ''}`} onClick={() => setPrio('high')}>Quan trọng</button></div></div>
                </div>
                <footer className="an-dr-foot"><button className="an-btn" disabled={busy || title.trim().length < 3 || body.trim().length < 3} onClick={send}><Icon n="send" s={15} />{busy ? 'Đang gửi…' : 'Gửi tin nhanh'}</button><button className="an-btn ghost" onClick={onClose}>Hủy</button></footer>
            </div>
        </Drawer>
    );
}