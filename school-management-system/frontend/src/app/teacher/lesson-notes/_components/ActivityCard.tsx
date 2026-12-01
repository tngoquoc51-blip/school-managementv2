'use client';

import { useEffect, useRef } from 'react';
import { Activity, ActKind, KIND_LABEL } from '../_lib/types';
import { cx, Icon } from './ui';

/** Ô nhập nhiều dòng tự giãn chiều cao theo nội dung. */
export function AutoTA({ value, onChange, rows = 3, placeholder, disabled, id }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; disabled?: boolean; id?: string }) {
    const ref = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight + 2, 560)}px`;
    }, [value]);
    return <textarea id={id} ref={ref} rows={rows} value={value} disabled={disabled} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

interface Props {
    a: Activity; index: number; count: number; ro: boolean; open: boolean;
    onToggle: () => void; onChange: (patch: Partial<Activity>) => void;
    onMove: (dir: -1 | 1) => void; onDup: () => void; onDelete: () => void;
}

export default function ActivityCard({ a, index, count, ro, open, onToggle, onChange, onMove, onDup, onDelete }: Props) {
    const filled = [a.teacher_action, a.student_action, a.content].filter((s) => s.trim().length >= 10).length;
    return (
        <div className={cx('gn-act', `k-${a.kind}`, open && 'open')} id={`act-${a.uid}`}>
            <div className="gn-act-head">
                <button type="button" className="gn-act-tg" onClick={onToggle} aria-expanded={open} aria-label={open ? 'Thu gọn' : 'Mở rộng'}>
                    <Icon n={open ? 'chevD' : 'chevR'} s={18} />
                </button>
                <span className="gn-act-no">{index + 1}</span>
                <input className="gn-act-title" value={a.title} disabled={ro} onChange={(e) => onChange({ title: e.target.value })} placeholder="Tên hoạt động" aria-label="Tên hoạt động" />
                <select className="gn-act-kind" value={a.kind} disabled={ro} onChange={(e) => onChange({ kind: e.target.value as ActKind })} aria-label="Loại hoạt động">
                    {(Object.keys(KIND_LABEL) as ActKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </select>
                <label className="gn-act-min" title="Thời lượng (phút)">
                    <Icon n="clock" s={14} />
                    <input type="number" min={0} max={90} value={a.minutes} disabled={ro} onChange={(e) => onChange({ minutes: Math.max(0, Math.min(90, Number(e.target.value) || 0)) })} />
                    <span>phút</span>
                </label>
                {!ro && (
                    <span className="gn-act-tools">
                        <button type="button" onClick={() => onMove(-1)} disabled={index === 0} title="Chuyển lên"><Icon n="arrowU" s={15} /></button>
                        <button type="button" onClick={() => onMove(1)} disabled={index === count - 1} title="Chuyển xuống"><Icon n="arrowD" s={15} /></button>
                        <button type="button" onClick={onDup} title="Nhân đôi hoạt động"><Icon n="copy" s={15} /></button>
                        <button type="button" onClick={onDelete} title="Xóa hoạt động" className="del"><Icon n="trash" s={15} /></button>
                    </span>
                )}
            </div>
            {open ? (
                <div className="gn-act-body">
                    <label className="gn-field wide"><span>a) Mục tiêu của hoạt động</span>
                        <AutoTA value={a.goal} disabled={ro} rows={2} onChange={(v) => onChange({ goal: v })} placeholder="Học sinh làm được gì sau hoạt động này?" /></label>
                    <label className="gn-field wide"><span>b) Nội dung / cách tổ chức</span>
                        <AutoTA value={a.content} disabled={ro} rows={3} onChange={(v) => onChange({ content: v })} placeholder="Kiến thức, ví dụ, bài tập, tình huống sử dụng trong hoạt động…" /></label>
                    <div className="gn-act-cols">
                        <label className="gn-field"><span>Hoạt động của giáo viên</span>
                            <AutoTA value={a.teacher_action} disabled={ro} rows={4} onChange={(v) => onChange({ teacher_action: v })} placeholder="Giao nhiệm vụ, hướng dẫn, quan sát, chốt kiến thức…" /></label>
                        <label className="gn-field"><span>Hoạt động của học sinh</span>
                            <AutoTA value={a.student_action} disabled={ro} rows={4} onChange={(v) => onChange({ student_action: v })} placeholder="Thực hiện nhiệm vụ, thảo luận, trình bày…" /></label>
                        <label className="gn-field"><span>Sản phẩm dự kiến</span>
                            <AutoTA value={a.product} disabled={ro} rows={4} onChange={(v) => onChange({ product: v })} placeholder="Phiếu học tập, bài làm, câu trả lời…" /></label>
                    </div>
                    <label className="gn-field wide"><span>Phương pháp, kỹ thuật dạy học</span>
                        <input value={a.method} disabled={ro} onChange={(e) => onChange({ method: e.target.value })} placeholder="Ví dụ: dạy học hợp tác, khăn trải bàn, trò chơi học tập" /></label>
                </div>
            ) : (
                <button type="button" className="gn-act-sum" onClick={onToggle}>
                    <span className={cx('gn-dots', filled >= 2 && 'ok')}>{[0, 1, 2].map((i) => <i key={i} className={i < filled ? 'on' : ''} />)}</span>
                    {a.goal.trim() || a.teacher_action.trim() || a.content.trim() || 'Chưa soạn nội dung – bấm để mở rộng'}
                </button>
            )}
        </div>
    );
}