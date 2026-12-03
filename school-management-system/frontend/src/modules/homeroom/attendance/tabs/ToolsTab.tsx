'use client';

import { useCallback, useEffect, useState } from 'react';
import a from '../attendance.module.css';
import { Badge, Empty, Spinner } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { addDays, dt, LOG_ACTION, STATUS, ymd } from '../format';
import { Ico } from '../ui';
import type { AttStatus, LogRow, Settings } from '../types';

export default function ToolsTab({ today, version, onSaved }: { today: string; version: number; onSaved: () => void }) {
    const n = useNotify();
    const [from, setFrom] = useState(ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
    const [to, setTo] = useState(today);
    const [exporting, setExporting] = useState(false);
    const [set, setSet] = useState<Settings | null>(null);
    const [saving, setSaving] = useState(false);
    const [logs, setLogs] = useState<LogRow[] | null>(null);

    const load = useCallback(async () => {
        try {
            const [s, l] = await Promise.all([attApi.settings(), attApi.logs()]);
            setSet(s.settings); setLogs(l.data);
        } catch (e) { n.error(errText(e)); setLogs([]); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { load(); }, [load, version]);

    const exp = async () => {
        setExporting(true);
        try { await attApi.exportCsv(from, to); n.success('Đã tải file điểm danh (mở bằng Excel).'); } catch (e) { n.error(errText(e)); } finally { setExporting(false); }
    };
    const save = async () => {
        if (!set) return;
        setSaving(true);
        try { const r = await attApi.saveSettings(set); setSet(r.settings); n.success(r.message); onSaved(); load(); } catch (e) { n.error(errText(e)); } finally { setSaving(false); }
    };
    const num = (k: keyof Settings, v: string) => setSet((p) => (p ? { ...p, [k]: Number(v) } : p));

    return (
        <div className={a.grid2}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <section className={a.panel}>
                    <div className={a.panelHead}><div><h3>Ngưỡng cảnh báo của lớp</h3><span className={a.sub}>Hệ thống dựa vào các ngưỡng này để cảnh báo học sinh cần chú ý</span></div></div>
                    <div className={a.panelBody}>
                        {!set ? <Spinner /> : (
                            <div className={a.formBox}>
                                <div className={a.setGrid}>
                                    <label className={a.setItem}><b>Vắng liên tiếp</b><input type="number" min={1} max={30} value={set.consecutive_absent} onChange={(e) => num('consecutive_absent', e.target.value)} /><small>Cảnh báo khi vắng từ ngần này buổi liên tiếp</small></label>
                                    <label className={a.setItem}><b>Vắng không phép / tháng</b><input type="number" min={1} max={30} value={set.month_unexcused} onChange={(e) => num('month_unexcused', e.target.value)} /><small>Số buổi vắng không phép tối đa trong tháng</small></label>
                                    <label className={a.setItem}><b>Đi muộn / tháng</b><input type="number" min={1} max={60} value={set.month_late} onChange={(e) => num('month_late', e.target.value)} /><small>Số lần đi muộn tối đa trong tháng</small></label>
                                    <label className={a.setItem}><b>Chuyên cần tối thiểu (%)</b><input type="number" min={50} max={100} value={set.year_rate_min} onChange={(e) => num('year_rate_min', e.target.value)} /><small>Dưới mức này cả năm học thì cảnh báo</small></label>
                                </div>
                                <label className={a.switch}><input type="checkbox" checked={set.auto_remind_lock} onChange={(e) => setSet({ ...set, auto_remind_lock: e.target.checked })} /> Nhắc chốt sổ các ngày đã điểm danh nhưng chưa khóa</label>
                                <div><button type="button" className={a.btnPrimary} onClick={save} disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu cài đặt'}</button></div>
                            </div>
                        )}
                    </div>
                </section>

                <section className={a.panel}>
                    <div className={a.panelHead}><div><h3>Nhật ký thao tác</h3><span className={a.sub}>150 thao tác gần nhất trên điểm danh của lớp</span></div><button type="button" className={`${a.btnGhost} ${a.btnSm}`} onClick={load}><Ico name="refresh" size={14} /> Làm mới</button></div>
                    {!logs ? <Spinner /> : logs.length === 0 ? <Empty icon="clock" title="Chưa có thao tác nào" /> : (
                        <div className={a.timeline}>
                            {logs.map((l) => (
                                <div key={l.id} className={a.tl}>
                                    <i className={a.tlDot} />
                                    <div>
                                        <b>{LOG_ACTION[l.action] || l.action}</b>{l.full_name && <> · {l.full_name}</>}
                                        {l.att_date && <> · ngày {l.att_date.slice(8)}/{l.att_date.slice(5, 7)}</>}
                                        {(l.old_status || l.new_status) && (
                                            <div style={{ marginTop: 3, display: 'flex', gap: 6, alignItems: 'center' }}>
                                                {l.old_status ? <Badge tone={STATUS[l.old_status as AttStatus]?.tone || 'mut'}>{STATUS[l.old_status as AttStatus]?.label || l.old_status}</Badge> : <span className={a.dim}>chưa có</span>}
                                                <Ico name="chevR" size={13} />
                                                {l.new_status ? <Badge tone={STATUS[l.new_status as AttStatus]?.tone || 'mut'}>{STATUS[l.new_status as AttStatus]?.label || l.new_status}</Badge> : <span className={a.dim}>đã xóa</span>}
                                            </div>
                                        )}
                                        {l.message && <div className={a.dim} style={{ fontSize: 12.5 }}>{l.message}</div>}
                                    </div>
                                    <time>{dt(l.created_at)}</time>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            <section className={a.panel}>
                <div className={a.panelHead}><div><h3>Xuất sổ điểm danh</h3><span className={a.sub}>File CSV mở bằng Excel, mỗi cột một ngày</span></div></div>
                <div className={a.panelBody}>
                    <div className={a.formBox}>
                        <label><span className={a.sub} style={{ marginBottom: 4 }}>Từ ngày</span><input type="date" className={a.input} value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
                        <label><span className={a.sub} style={{ marginBottom: 4 }}>Đến ngày</span><input type="date" className={a.input} value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
                        <div className={a.dateNav} style={{ flexWrap: 'wrap' }}>
                            <button type="button" className={a.chip} onClick={() => { setFrom(addDays(today, -6)); setTo(today); }}>7 ngày</button>
                            <button type="button" className={a.chip} onClick={() => { setFrom(today.slice(0, 8) + '01'); setTo(today); }}>Tháng này</button>
                            <button type="button" className={a.chip} onClick={() => { setFrom(addDays(today, -29)); setTo(today); }}>30 ngày</button>
                        </div>
                        <button type="button" className={a.btnPrimary} onClick={exp} disabled={exporting}><Ico name="download" size={16} /> {exporting ? 'Đang xuất…' : 'Tải file Excel (CSV)'}</button>
                        <span className={a.sub}>Chú thích trong file: x = có mặt · M = muộn · P = có phép · K = không phép. Tối đa 62 ngày.</span>
                    </div>
                </div>
            </section>
        </div>
    );
}