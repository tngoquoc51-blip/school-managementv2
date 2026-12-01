'use client';

import { useEffect, useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Card, Empty, ErrorBox, Skeleton, useAsync, useToast } from '../../logs/components/ui';
import { fmtDT } from '../format';
import { cpApi } from '../api';
import { Field, errText } from '../components/bits';
import { useCp } from '../ctx';
import type { LogRow, SettingRow } from '../types';

const META: Record<string, { label: string; hint?: string; step?: string; min?: number; max?: number; bool?: boolean }> = {
    base_score: { label: 'Điểm gốc mỗi lớp', hint: 'Dùng làm mặc định khi tạo kỳ mới', step: '1', min: 50, max: 200 },
    tier_excellent: { label: 'Ngưỡng Xuất sắc (từ)', step: '1', min: 50, max: 300 },
    tier_good: { label: 'Ngưỡng Tốt (từ)', step: '1', min: 50, max: 300 },
    tier_pass: { label: 'Ngưỡng Khá (từ)', hint: 'Dưới mức này là “Cần cố gắng”', step: '1', min: 0, max: 300 },
    att_target: { label: 'Chuyên cần chuẩn (%)', hint: 'Tỷ lệ chuyên cần = 1 − (vắng không phép ÷ lượt điểm danh)', step: '0.5', min: 50, max: 100 },
    att_factor: { label: 'Điểm cho mỗi 1% chênh lệch chuyên cần', step: '0.1', min: 0, max: 10 },
    gpa_target: { label: 'Điểm TB môn chuẩn', step: '0.1', min: 0, max: 10 },
    gpa_factor: { label: 'Điểm cho mỗi 1,0 điểm TB chênh lệch', step: '0.1', min: 0, max: 20 },
    require_approval: { label: 'Bản ghi cần duyệt mới được tính', bool: true },
    min_year_competition: { label: 'Số lớp tối thiểu để công bố', step: '1', min: 1, max: 100 },
};

export default function SettingsTab() {
    const cp = useCp(); const toast = useToast();
    const st = useAsync<SettingRow[]>(); const lg = useAsync<LogRow[]>();
    const [vals, setVals] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const load = () => { st.run(async () => { const r = await cpApi.settings(); setVals(Object.fromEntries(r.map((x) => [x.k, x.v]))); return r; }); lg.run(() => cpApi.logs(undefined, 60)); };
    useEffect(() => { load(); }, [cp.tick]); // eslint-disable-line react-hooks/exhaustive-deps

    const save = async () => {
        setBusy(true); setErr('');
        try { const r = await cpApi.saveSettings(vals); toast('ok', r.message || 'Đã lưu'); await cp.reloadAll(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
    };

    return (
        <div className={s.stack}>
            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !st.data ? <Skeleton h={320} /> : (
                <Card title="Cài đặt thi đua" sub="Áp dụng cho các kỳ tính từ lúc lưu (điểm gốc của kỳ đã tạo giữ nguyên)" right={<button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu cài đặt'}</button>}>
                    <div className={c.setGrid}>
                        {st.data.filter((r) => META[r.k]).map((r) => {
                            const m = META[r.k];
                            return m.bool ? (
                                <label key={r.k} className={c.check} style={{ alignSelf: 'end', minHeight: 40 }}>
                                    <input type="checkbox" checked={vals[r.k] === '1'} onChange={(e) => setVals({ ...vals, [r.k]: e.target.checked ? '1' : '0' })} /> {m.label}
                                </label>
                            ) : (
                                <Field key={r.k} label={m.label} hint={m.hint}>
                                    <input className={c.input} type="number" step={m.step} min={m.min} max={m.max} value={vals[r.k] ?? ''} onChange={(e) => setVals({ ...vals, [r.k]: e.target.value })} />
                                </Field>
                            );
                        })}
                    </div>
                    {err && <div className={c.errLine} style={{ marginTop: 14 }}>{err}</div>}
                </Card>
            )}
            <Card title="Nhật ký thao tác" sub="60 thao tác gần nhất của module Thi đua">
                {lg.error ? <ErrorBox message={lg.error} onRetry={load} /> : !lg.data ? <Skeleton h={160} /> : lg.data.length === 0 ? <Empty icon="list" title="Chưa có thao tác" /> : lg.data.map((l) => (
                    <div key={l.id} className={c.logRow}><span className={s.muted}>{fmtDT(l.created_at)}</span><b>{l.actor ?? '—'}</b><span>{l.summary}</span></div>
                ))}
            </Card>
        </div>
    );
}