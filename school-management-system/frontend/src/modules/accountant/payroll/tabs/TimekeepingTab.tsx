'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Card, Empty, ErrorBox, Icon, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import { usePay } from '../ctx';
import { monthLabel } from '../format';
import type { Timekeeping } from '../types';

export default function TimekeepingTab() {
    const pay = usePay(); const toast = useToast(); const st = useAsync<Timekeeping>();
    const [vals, setVals] = useState<Record<number, { d: string; note: string }>>({}); const [q, setQ] = useState(''); const [busy, setBusy] = useState(false);
    const load = () => st.run(async () => {
        const r = await payApi.timekeeping(pay.month);
        const v: Record<number, { d: string; note: string }> = {}; r.items.forEach((i) => { v[i.teacher_id] = { d: i.unpaid_days ? String(i.unpaid_days) : '', note: i.note ?? '' }; });
        setVals(v); return r;
    });
    useEffect(() => { load(); }, [pay.month, pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const d = st.data; const locked = !!d?.locked || !pay.me.can_write;
    const rows = (d?.items ?? []).filter((r) => !q || r.full_name.toLowerCase().includes(q.toLowerCase()) || r.code.toLowerCase().includes(q.toLowerCase()));
    const changed = (d?.items ?? []).filter((r) => Number(vals[r.teacher_id]?.d || 0) !== r.unpaid_days || (vals[r.teacher_id]?.note ?? '') !== (r.note ?? ''));
    const invalid = (x: string) => x !== '' && (Number.isNaN(Number(x)) || Number(x) < 0 || Number(x) > (d?.std_days ?? 0) || (Number(x) * 2) % 1 !== 0);
    const save = async () => {
        if (changed.some((r) => invalid(vals[r.teacher_id].d))) { toast('err', 'Số ngày nghỉ phải là bội của 0,5 và không vượt ngày công chuẩn'); return; }
        setBusy(true);
        try { const r = await payApi.saveTimekeeping(pay.month, changed.map((c) => ({ teacher_id: c.teacher_id, unpaid_days: Number(vals[c.teacher_id].d || 0), note: vals[c.teacher_id].note }))); toast('ok', r.message); pay.reload(); } catch (e) { toast('err', errorMessage(e)); } finally { setBusy(false); }
    };
    return (
        <div className={s.stack}>
            {d?.locked && <div className={s.infoLine}><Icon name="lock" size={15} /> Bảng lương tháng {monthLabel(pay.month)} đã được duyệt nên chấm công bị khóa.</div>}
            <Card title={`Chấm công tháng ${monthLabel(pay.month)}`} sub={d ? `Ngày công chuẩn ${d.std_days} ngày. Chỉ nhập số ngày nghỉ không lương; lương và phụ cấp sẽ trừ theo tỷ lệ ngày công.` : undefined}
                  right={!locked ? <button className={`${s.btn} ${s.primary}`} disabled={busy || changed.length === 0} onClick={save}><Icon name="check" size={15} /> {busy ? 'Đang lưu…' : `Lưu thay đổi${changed.length ? ` (${changed.length})` : ''}`}</button> : undefined}>
                <div className={s.filters}><div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Tìm giáo viên…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
                {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={320} /> : rows.length === 0 ? <Empty icon="calendar" title="Không có giáo viên phù hợp" /> : (
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Giáo viên</th><th>Bộ môn</th><th className={s.r}>Nghỉ không lương (ngày)</th><th className={s.r}>Ngày công</th><th>Ghi chú</th></tr></thead>
                        <tbody>{rows.map((r) => {
                            const v = vals[r.teacher_id] ?? { d: '', note: '' }; const bad = invalid(v.d);
                            return (
                                <tr key={r.teacher_id}>
                                    <td><b>{r.full_name}</b><small className={s.sub}>{r.code}</small></td><td>{r.subject ?? '—'}</td>
                                    <td className={s.r}><input className={s.input} style={{ width: 90, textAlign: 'right', borderColor: bad ? 'var(--danger)' : undefined }} inputMode="decimal" disabled={locked} value={v.d} placeholder="0" onChange={(e) => setVals((p) => ({ ...p, [r.teacher_id]: { ...v, d: e.target.value.replace(',', '.') } }))} aria-label={`Ngày nghỉ không lương của ${r.full_name}`} /></td>
                                    <td className={s.r}><b>{bad ? '—' : d.std_days - Number(v.d || 0)}</b>/{d.std_days}</td>
                                    <td><input className={s.input} disabled={locked} value={v.note} maxLength={200} onChange={(e) => setVals((p) => ({ ...p, [r.teacher_id]: { ...v, note: e.target.value } }))} aria-label={`Ghi chú của ${r.full_name}`} /></td>
                                </tr>);
                        })}</tbody>
                    </table></div>
                )}
            </Card>
        </div>
    );
}