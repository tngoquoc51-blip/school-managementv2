'use client';
// Thành phần dùng chung: thẻ tiết học, huy hiệu trạng thái, thẻ kiểm tra, dòng bài tập.
import React from 'react';
import { ATT, Btn, Exam, HwRow, Ico, Pill, Slot, fmtS, humanLeft, longDate, sl, tint, useSl } from './lib';

export const StateBadge = ({ s }: { s: Slot }) => s.state === 'now' ? <Pill c="ok">● Đang học</Pill> : s.state === 'done' ? <Pill c="mute">Đã học</Pill> : <Pill c="info">Sắp tới</Pill>;
export const AttBadge = ({ s }: { s: Slot }) => { if (s.att) return <Pill c={ATT[s.att.status]?.c || 'mute'}>{ATT[s.att.status]?.t}</Pill>; if (s.leave) return <Pill c={s.leave === 'approved' ? 'ok' : 'warn'}>{s.leave === 'approved' ? 'Nghỉ có phép' : 'Đơn nghỉ chờ duyệt'}</Pill>; return null; };

/** Ô tiết học trong lưới tuần */
export function SlotCell({ s, compact, showTeacher, showRoom, onOpen }: { s: Slot; compact: boolean; showTeacher: boolean; showRoom: boolean; onOpen: () => void }) {
    const abs = s.att && !['present', 'late'].includes(s.att.status);
    return (
        <button type="button" className={`sl-slot ${s.state} ${compact ? 'compact' : ''} ${abs ? 'abs' : ''}`} style={{ ['--c' as any]: s.color, background: tint(s.color, s.state === 'now' ? 0.22 : 0.11) }} onClick={onOpen} aria-label={`${s.subject}, tiết ${s.period}, ${s.start}`}>
            <b>{s.subject}</b>
            {!compact && showTeacher && s.teacher && <small>{s.teacher}</small>}
            {!compact && showRoom && s.room && <small>Phòng {s.room}</small>}
            <span className="mk">
        {s.state === 'now' && <i className="now" title="Đang học" />}
                {abs && <i className="abs" title={ATT[s.att!.status]?.t} />}
                {s.att?.status === 'late' && <i className="late" title="Đi muộn" />}
                {s.lesson?.homework && !s.lesson.hw_done && <i className="hw" title="Có bài tập" />}
                {s.notes > 0 && <i className="nt" title="Có ghi chú" />}
                {s.leave && <i className="lv" title="Có đơn nghỉ" />}
      </span>
        </button>
    );
}

/** Thẻ kiểm tra / thi */
export function ExamCard({ e }: { e: Exam }) {
    const tone = e.days_left < 0 ? 'mute' : e.days_left <= 1 ? 'bad' : e.days_left <= 3 ? 'warn' : 'info';
    return (
        <div className="sl-exam" style={{ ['--c' as any]: e.color }}>
            <div className="d"><b>{fmtS(e.date).split('/')[0]}</b><small>Th {fmtS(e.date).split('/')[1]}</small></div>
            <div className="m"><b>{e.subject || 'Môn thi'}</b><small>{longDate(e.date)} · {e.start} · {e.minutes} phút{e.format ? ` · ${e.format}` : ''}</small><small>{e.period}</small></div>
            <Pill c={tone}>{humanLeft(e.days_left)}</Pill>
        </div>
    );
}

/** Dòng bài tập về nhà có ô tích đã làm */
export function HwItem({ h, onToggled, onOpen }: { h: HwRow; onToggled: (id: number, done: boolean) => void; onOpen?: () => void }) {
    const { toast } = useSl(); const [busy, setBusy] = React.useState(false);
    const tg = async () => { if (busy) return; setBusy(true); try { const r = await sl<{ done: boolean }>(`homework/${h.id}/toggle`, { method: 'POST' }); onToggled(h.id, r.done); toast(r.done ? 'Đã đánh dấu hoàn thành.' : 'Đã bỏ đánh dấu.'); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
    return (
        <div className={`sl-hw ${h.done ? 'done' : ''}`}>
            <button type="button" className="ck" onClick={tg} disabled={busy} role="checkbox" aria-checked={h.done} aria-label={`Đánh dấu đã làm: ${h.subject}`}>{h.done && <Ico n="check" s={14} />}</button>
            <div className="t" onClick={onOpen} style={onOpen ? { cursor: 'pointer' } : undefined}><b>{h.subject}</b><span>{h.homework}</span><small>{longDate(h.date)} · Tiết {h.period}{h.teacher ? ` · ${h.teacher}` : ''}</small></div>
        </div>
    );
}
export const NoteDot = ({ c }: { c: string }) => <i className="sl-ndot" style={{ background: c }} />;
export { Btn };