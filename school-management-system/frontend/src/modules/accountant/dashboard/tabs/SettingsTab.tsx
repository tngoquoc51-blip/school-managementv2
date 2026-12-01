'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { CHANNEL, fmtDT, vnd } from '../format';
import type { LogRow, Paged, ReminderRow, Settings } from '../types';
import { Card, Empty, ErrorBox, Field, Pager, Skeleton, useAsync, useToast } from '../ui';

export default function SettingsTab() {
    const acc = useAcc(); const toast = useToast();
    const lg = useAsync<LogRow[]>(); const rm = useAsync<Paged<ReminderRow>>();
    const [v, setV] = useState<Settings>(acc.lk.settings); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [page, setPage] = useState(1);
    useEffect(() => { lg.run(() => accApi.logs()); }, [acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { rm.run(() => accApi.reminders(page)); }, [page, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const save = async () => {
        setBusy(true); setErr('');
        try { const r = await accApi.saveSettings({ target_rate: String(v.target_rate), alert_due_days: String(v.alert_due_days), remind_template: v.remind_template }); toast('ok', r.message); await acc.reloadAll(); }
        catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
    };
    return (
        <div className={s.stack}>
            <Card title="Cài đặt Kế toán" right={acc.me.can_write ? <button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu cài đặt'}</button> : undefined}>
                <div className={s.formGrid}>
                    <Field label="Mục tiêu tỷ lệ thu (%)" hint="Dùng để tô màu và cảnh báo trên toàn bộ dashboard"><input className={s.input} type="number" min={50} max={100} step={0.5} value={v.target_rate} onChange={(e) => setV({ ...v, target_rate: e.target.value })} disabled={!acc.me.can_write} /></Field>
                    <Field label="Cảnh báo đợt thu sắp đến hạn (ngày)"><input className={s.input} type="number" min={1} max={60} value={v.alert_due_days} onChange={(e) => setV({ ...v, alert_due_days: e.target.value })} disabled={!acc.me.can_write} /></Field>
                </div>
                <Field label="Mẫu tin nhắn nhắc nợ" hint="Biến: {ten} {lop} {hoadon} {sotien} {han}"><textarea className={s.input} rows={3} value={v.remind_template} onChange={(e) => setV({ ...v, remind_template: e.target.value })} maxLength={500} disabled={!acc.me.can_write} /></Field>
                {err && <div className={s.errLine}>{err}</div>}
                {!acc.me.can_write && <div className={s.infoLine}>Tài khoản của bạn chỉ có quyền xem cài đặt.</div>}
            </Card>
            <div className={s.grid2}>
                <Card title="Lịch sử nhắc nợ" sub="Mọi lần gửi nhắc nợ cho học sinh" flush>
                    {rm.error ? <ErrorBox message={rm.error} /> : !rm.data ? <Skeleton h={180} /> : rm.data.items.length === 0 ? <Empty icon="bell" title="Chưa gửi nhắc nợ nào" /> : <>{rm.data.items.map((r) => <div key={r.id} className={s.rowLine}><div><b>{r.student}</b><small>{fmtDT(r.created_at)} · {CHANNEL[r.channel] ?? r.channel} · {r.created_by}</small></div><b>{vnd(r.amount)}</b></div>)}<Pager page={page} per={20} total={rm.data.total} onPage={setPage} /></>}
                </Card>
                <Card title="Nhật ký thao tác" sub="100 thao tác gần nhất của Phòng Kế toán" flush>
                    {lg.error ? <ErrorBox message={lg.error} /> : !lg.data ? <Skeleton h={180} /> : lg.data.length === 0 ? <Empty icon="list" title="Chưa có thao tác" /> : lg.data.map((l) => <div key={l.id} className={s.rowLine}><div><b>{l.summary}</b><small>{fmtDT(l.created_at)} · {l.actor}</small></div></div>)}
                </Card>
            </div>
        </div>
    );
}