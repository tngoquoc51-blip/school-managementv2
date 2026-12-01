'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, Empty, Icon, Modal, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import { AutoData, cellStyle, T, WD } from './lib';

export default function AutoFillModal({ classId, className, onClose, onApplied }: { classId: number; className: string; onClose: () => void; onApplied: () => void }) {
    const { toast } = useFeedback();
    const [d, setD] = useState<AutoData | null>(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { T.autofill(classId, false).then(setD).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không tính được phương án.')); }, [classId]);

    const apply = async () => {
        setBusy(true);
        try { const r = await T.autofill(classId, true); toast({ tone: 'success', title: `Đã xếp ${r.plan.length} tiết cho lớp ${className}`, text: r.unplaced.length ? 'Còn một số môn chưa đủ tiết, xem tab Kiểm tra.' : 'Các tiết đã đủ định mức.' }); onApplied(); }
        catch (e) { toast({ tone: 'error', title: 'Chưa xếp được', text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' }); setBusy(false); }
    };
    const days = d ? Array.from(new Set(d.plan.map((p) => p.weekday))).sort() : [];

    return (
        <Modal wide title={`Xếp tự động – lớp ${className}`} sub="Chỉ điền các ô đang trống, không đổi tiết đã xếp. Tránh giáo viên trùng giờ và dàn đều các ngày." onClose={onClose}
               foot={<><Btn onClick={onClose}>Đóng</Btn><Btn kind="primary" icon="spark" busy={busy} disabled={!d || d.plan.length === 0} onClick={apply}>Áp dụng {d ? `${d.plan.length} tiết` : ''}</Btn></>}>
            {err ? <Empty icon="alert" title="Không tính được" text={err} /> : !d ? <Skeleton rows={4} h={56} /> : d.plan.length === 0 ? (
                <Empty icon="check" title="Không có gì để xếp thêm" text={d.unplaced.length ? 'Các tiết còn thiếu đều bị giáo viên trùng giờ hoặc vượt số tiết tối đa trong ngày.' : 'Lớp này đã xếp đủ định mức.'} />
            ) : (
                <div className="tt-auto">
                    {days.map((w) => (
                        <section key={w}><h4>{WD[w]}</h4>
                            <ul>{d.plan.filter((p) => p.weekday === w).map((p) => (
                                <li key={`${p.weekday}-${p.period}`} style={cellStyle(p.color, p.subject)}><span className="tt-pill">Tiết {p.period}</span><b>{p.subject}</b><em>{p.teacher}</em></li>
                            ))}</ul>
                        </section>
                    ))}
                </div>
            )}
            {d && d.unplaced.length > 0 && (
                <div className="gn-callout warn"><Icon n="alert" s={16} /><p><b>Chưa xếp được:</b> {d.unplaced.map((u) => `${u.subject} (thiếu ${u.missing})`).join(', ')}. Nguyên nhân thường là giáo viên đã kín lịch ở các ô còn trống.</p></div>
            )}
        </Modal>
    );
}