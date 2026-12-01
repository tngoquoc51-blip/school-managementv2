'use client';

import { useMemo, useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { useCp } from '../ctx';
import type { EntryPrefill } from '../ctx';
import { GROUP, GROUP_KEYS, clampDate, fmtD, today } from '../format';
import { Dialog, Field, errText } from './bits';

export interface EditTarget { id: number; class_id: number; class_name: string; criterion_id: number; points: number; event_date: string; note: string | null }

/** Ghi nhận điểm: một hoặc nhiều lớp cùng lúc (chọn cả khối); hoặc sửa một bản ghi. */
export default function EntryDialog({ prefill, edit, onClose, onSaved }: { prefill?: EntryPrefill; edit?: EditTarget; onClose: () => void; onSaved: () => void }) {
    const cp = useCp(); const toast = useToast();
    const p = cp.period!;
    const crit = useMemo(() => cp.lk.criteria.filter((k) => k.active && k.auto_source === 'none'), [cp.lk.criteria]);
    const first = prefill?.criterion_id ?? edit?.criterion_id ?? crit[0]?.id ?? 0;
    const [kid, setKid] = useState<number>(first);
    const k = cp.lk.criteria.find((x) => x.id === kid);
    const [points, setPoints] = useState<string>(String(edit?.points ?? k?.default_points ?? ''));
    const [date, setDate] = useState(edit?.event_date ?? clampDate(today(), p.start_date, p.end_date));
    const [note, setNote] = useState(edit?.note ?? '');
    const [ids, setIds] = useState<number[]>(edit ? [edit.class_id] : prefill?.class_ids ?? []);
    const [now, setNow] = useState(true);
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const [grade, setGrade] = useState('');
    const needApproval = cp.lk.settings.require_approval === '1';

    const grades = Array.from(new Set(cp.lk.classes.map((x) => Number(x.grade)))).sort();
    const shown = cp.lk.classes.filter((x) => !grade || Number(x.grade) === Number(grade));
    const pick = (id: number) => setIds((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
    const onKind = (id: number) => { setKid(id); const kk = cp.lk.criteria.find((x) => x.id === id); if (kk) setPoints(String(kk.default_points)); };

    const submit = async () => {
        setErr('');
        if (!edit && ids.length === 0) return setErr('Hãy chọn ít nhất một lớp.');
        setBusy(true);
        try {
            const res = edit
                ? await cpApi.updateEntry(edit.id, { points: Number(points), event_date: date, note, approve_now: now })
                : await cpApi.createEntries({ period_id: p.id, criterion_id: kid, class_ids: ids, points: Number(points), event_date: date, note, approve_now: now });
            toast('ok', res.message || 'Đã lưu');
            onSaved();
        } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
    };

    return (
        <Dialog title={edit ? `Sửa bản ghi – lớp ${edit.class_name}` : 'Ghi nhận điểm thi đua'} width={720} onClose={onClose} busy={busy}
                footer={<><button className={s.btn} onClick={onClose} disabled={busy}>Huỷ</button><button className={`${s.btn} ${s.primary}`} onClick={submit} disabled={busy}>{busy ? 'Đang lưu…' : edit ? 'Lưu thay đổi' : `Ghi nhận${ids.length > 1 ? ` cho ${ids.length} lớp` : ''}`}</button></>}>
            <div className={c.form}>
                <div className={c.note}>Kỳ: <b>{p.name}</b> ({fmtD(p.start_date)} – {fmtD(p.end_date)}). Điểm cộng nhập số dương, điểm trừ nhập số âm (ví dụ −2).</div>

                <Field label="Tiêu chí" required hint={k ? `${k.description ?? ''} · Tối đa ±${k.max_points} điểm` : undefined}>
                    <select className={c.input} value={kid} onChange={(e) => onKind(Number(e.target.value))} disabled={!!edit}>
                        {GROUP_KEYS.map((g) => {
                            const list = crit.filter((x) => x.group_key === g);
                            return list.length ? <optgroup key={g} label={GROUP[g].label}>{list.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name} ({x.kind === 'plus' ? 'cộng' : 'trừ'})</option>)}</optgroup> : null;
                        })}
                    </select>
                </Field>

                <div className={c.fg2}>
                    <Field label="Số điểm" required><input className={c.input} type="number" step="0.5" value={points} onChange={(e) => setPoints(e.target.value)} /></Field>
                    <Field label="Ngày xảy ra" required><input className={c.input} type="date" min={p.start_date} max={p.end_date} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
                </div>

                <Field label={k?.kind === 'minus' ? 'Lý do / minh chứng' : 'Ghi chú'} required={k?.kind === 'minus'}>
                    <textarea className={c.input} value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} placeholder={k?.kind === 'minus' ? 'Ví dụ: 3 học sinh không mặc đồng phục thứ Hai (giám thị ghi nhận)' : 'Không bắt buộc'} />
                </Field>

                {!edit && (
                    <div>
                        <label className={c.lbl}>Lớp được ghi nhận <span style={{ color: 'var(--accent)' }}>({ids.length} lớp đã chọn)</span></label>
                        <div className={c.flex} style={{ marginBottom: 8 }}>
                            <select className={s.field} style={{ height: 34 }} value={grade} onChange={(e) => setGrade(e.target.value)} aria-label="Lọc khối">
                                <option value="">Tất cả khối</option>{grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}
                            </select>
                            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setIds(Array.from(new Set([...ids, ...shown.map((x) => x.id)])))}>Chọn {grade ? `cả khối ${grade}` : 'tất cả'}</button>
                            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setIds(ids.filter((id) => !shown.some((x) => x.id === id)))}>Bỏ chọn</button>
                        </div>
                        <div className={c.chipPick}>
                            {shown.map((x) => <button key={x.id} type="button" className={`${c.chipBtn} ${ids.includes(x.id) ? c.on : ''}`} onClick={() => pick(x.id)}>{x.name}</button>)}
                        </div>
                    </div>
                )}

                {needApproval ? (
                    <label className={c.check}><input type="checkbox" checked={now} onChange={(e) => setNow(e.target.checked)} /> Duyệt ngay (tính vào điểm xếp hạng); bỏ chọn để chuyển sang hàng chờ duyệt</label>
                ) : <div className={c.hint}>Hệ thống đang để chế độ tự duyệt, bản ghi sẽ tính điểm ngay.</div>}
                {err && <div className={c.errLine}>{err}</div>}
            </div>
        </Dialog>
    );
}