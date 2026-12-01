'use client';

import { useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { useCp } from '../ctx';
import { KIND, iso } from '../format';
import type { Period, PeriodKind } from '../types';
import { Dialog, Field, errText } from './bits';

/** Mẫu gợi ý nhanh: điền sẵn tên và ngày theo tuần / tháng hiện tại. */
function preset(kind: PeriodKind): { name: string; from: string; to: string } {
    const d = new Date();
    if (kind === 'week') {
        const dow = (d.getDay() + 6) % 7;
        const a = new Date(d); a.setDate(d.getDate() - dow);
        const b = new Date(a); b.setDate(a.getDate() + 6);
        return { name: `Thi đua tuần ${iso(a).slice(8)}/${iso(a).slice(5, 7)}`, from: iso(a), to: iso(b) };
    }
    if (kind === 'month') {
        const a = new Date(d.getFullYear(), d.getMonth(), 1), b = new Date(d.getFullYear(), d.getMonth() + 1, 0);
        return { name: `Thi đua tháng ${d.getMonth() + 1}/${d.getFullYear()}`, from: iso(a), to: iso(b) };
    }
    const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
    return kind === 'semester'
        ? { name: `Thi đua học kỳ ${d.getMonth() >= 8 || d.getMonth() === 0 ? 1 : 2}`, from: `${y}-09-01`, to: `${y + 1}-01-31` }
        : { name: `Thi đua cả năm ${y}–${y + 1}`, from: `${y}-09-01`, to: `${y + 1}-05-31` };
}

export default function PeriodDialog({ period, onClose, onSaved }: { period?: Period; onClose: () => void; onSaved: () => void }) {
    const cp = useCp(); const toast = useToast();
    const init = preset('month');
    const [name, setName] = useState(period?.name ?? init.name);
    const [kind, setKind] = useState<PeriodKind>(period?.kind ?? 'month');
    const [from, setFrom] = useState(period?.start_date ?? init.from);
    const [to, setTo] = useState(period?.end_date ?? init.to);
    const [base, setBase] = useState(String(period?.base_score ?? cp.lk.settings.base_score ?? 100));
    const [note, setNote] = useState(period?.note ?? '');
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

    const apply = (k: PeriodKind) => { setKind(k); if (!period) { const x = preset(k); setName(x.name); setFrom(x.from); setTo(x.to); } };
    const save = async () => {
        setBusy(true); setErr('');
        try {
            const res = await cpApi.savePeriod(period?.id ?? null, { name, kind, start_date: from, end_date: to, base_score: Number(base), note });
            toast('ok', res.message || 'Đã lưu');
            onSaved();
        } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
    };

    return (
        <Dialog title={period ? 'Sửa kỳ thi đua' : 'Tạo kỳ thi đua mới'} onClose={onClose} busy={busy}
                footer={<><button className={s.btn} onClick={onClose} disabled={busy}>Huỷ</button><button className={`${s.btn} ${s.primary}`} onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu kỳ'}</button></>}>
            <div className={c.form}>
                <Field label="Loại kỳ">
                    <div className={c.chipPick}>{(Object.keys(KIND) as PeriodKind[]).map((k) => <button key={k} type="button" className={`${c.chipBtn} ${kind === k ? c.on : ''}`} onClick={() => apply(k)}>{KIND[k]}</button>)}</div>
                </Field>
                <Field label="Tên kỳ thi đua" required><input className={c.input} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
                <div className={c.fg3}>
                    <Field label="Từ ngày" required><input className={c.input} type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
                    <Field label="Đến ngày" required><input className={c.input} type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
                    <Field label="Điểm gốc mỗi lớp" required hint="Mặc định lấy từ Cài đặt"><input className={c.input} type="number" min={50} max={200} step="1" value={base} onChange={(e) => setBase(e.target.value)} /></Field>
                </div>
                <Field label="Ghi chú"><input className={c.input} value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: Thi đua chào mừng 20/11" /></Field>
                <div className={c.note}>Kỳ mới ở trạng thái <b>Bản nháp</b>. Bấm <b>Mở kỳ</b> để bắt đầu ghi nhận điểm. Hai kỳ cùng loại không được trùng thời gian.</div>
                {err && <div className={c.errLine}>{err}</div>}
            </div>
        </Dialog>
    );
}