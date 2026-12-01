'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import s from '../ex.module.css';
import { Empty, Icon, Modal } from '../ui';
import { errorMessage } from '../api';
import { GRADE_COLORS, pctOf } from '../format';
import type { Period } from '../types';

export function GradeTag({ grade }: { grade: number }) {
    return <span className={s.gradeTag} style={{ ['--gc' as string]: GRADE_COLORS[grade] || '#64748b' }}>Khối {grade}</span>;
}

/** Hộp xác nhận cho thao tác không thể hoàn tác. */
export function Confirm({ title, text, cta, danger, onClose, onYes }: { title: string; text: ReactNode; cta: string; danger?: boolean; onClose: () => void; onYes: () => Promise<void> }) {
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { setBusy(true); setErr(''); try { await onYes(); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title={title} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${danger ? s.danger : s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang xử lý…' : cta}</button></>}>
            <div className={s.confirmText}>{text}</div>
            {err && <div className={s.errLine}><Icon name="alert" size={16} />{err}</div>}
        </Modal>
    );
}

/** Chưa chọn kỳ thi → gợi ý quay về tab Kỳ thi. */
export function NeedPeriod({ goTab }: { goTab: (t: string) => void }) {
    return (
        <div className={s.card}><div className={s.cardBody}>
            <Empty icon="calendar" title="Chưa có kỳ thi nào được chọn" hint="Chọn một kỳ thi ở thanh phía trên, hoặc tạo kỳ thi mới." />
            <div className={s.btnRow} style={{ justifyContent: 'center' }}><button className={`${s.btn} ${s.primary}`} onClick={() => goTab('periods')}><Icon name="plus" size={16} />Đến tab Kỳ thi</button></div>
        </div></div>
    );
}

/** Thanh tiến độ chuẩn bị kỳ thi: Lịch thi → Thí sinh & phòng → Giám thị → Công bố. */
export function Steps({ p, onGo }: { p: Period; onGo?: (tab: string) => void }) {
    const st = p.stats;
    const steps = [
        { key: 'schedule', label: 'Lịch thi', done: st.sessions > 0, val: `${st.sessions} buổi`, pct: st.sessions > 0 ? 100 : 0 },
        { key: 'rooms', label: 'Thí sinh & phòng', done: st.candidates > 0 && st.allocated === st.candidates, val: `${st.allocated}/${st.candidates || 0} xếp phòng`, pct: st.candidates ? pctOf(st.allocated, st.candidates) : 0 },
        { key: 'supervision', label: 'Giám thị', done: st.sup_need > 0 && st.sup_done >= st.sup_need, val: `${st.sup_done}/${st.sup_need} lượt`, pct: pctOf(st.sup_done, st.sup_need) },
        { key: 'periods', label: 'Công bố', done: p.status !== 'draft', val: p.status === 'draft' ? 'Chưa công bố' : p.status_label, pct: p.status === 'draft' ? 0 : 100 },
    ];
    return (
        <ol className={s.steps}>
            {steps.map((x, i) => (
                <li key={x.key} className={x.done ? s.stepDone : x.pct > 0 ? s.stepPart : ''}>
                    <button onClick={() => onGo?.(x.key)} disabled={!onGo}>
                        <span className={s.stepNo}>{x.done ? <Icon name="check" size={14} /> : i + 1}</span>
                        <span className={s.stepTxt}><b>{x.label}</b><small>{x.val}</small></span>
                    </button>
                </li>
            ))}
        </ol>
    );
}

export function Checks<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void }) {
    return (
        <div className={s.checks}>
            {options.map((o) => {
                const on = value.includes(o.value);
                return <button type="button" key={String(o.value)} className={`${s.check} ${on ? s.checkOn : ''}`} onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])} aria-pressed={on}>{on && <Icon name="check" size={13} />}{o.label}</button>;
            })}
        </div>
    );
}