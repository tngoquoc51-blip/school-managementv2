'use client';
import { useEffect, useState } from 'react';
import { auditService, errMsg } from './auditService';
import { actionLabel, fmtDT } from './constants';
import type { Paged, Settings, TabProps } from './types';
import { Avatar, Empty, Field, Pager, SkelRows, useUI } from './ui';

export default function SettingsTab({ meta, tick, refresh }: TabProps) {
    const { toast } = useUI();
    const can = meta.permissions.manage;
    const [st, setSt] = useState<Settings>(meta.settings);
    const [log, setLog] = useState<Paged<any> | null>(null);
    const [action, setAction] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => { setSt(meta.settings); }, [meta.settings]);
    useEffect(() => { if (!can) return; setLog(null); auditService.accessLog({ action, page }).then(setLog).catch(() => setLog({ data: [], current_page: 1, last_page: 1, total: 0, per_page: 20 })); }, [action, page, tick, can]);

    const save = async () => { try { const r = await auditService.saveSettings(st); toast('success', r.message); refresh(); } catch (e) { toast('error', 'Không lưu được', errMsg(e)); } };
    const num = (k: keyof Settings, label: string, hint?: string) => (
        <Field label={label} hint={hint}><input type="number" className="au-input" disabled={!can} value={st[k]} onChange={(e) => setSt({ ...st, [k]: Number(e.target.value) })} /></Field>);

    return (
        <div className="au-stack">
            <section className="au-card">
                <div className="au-card-h"><h3>Ngưỡng phát hiện bất thường</h3>{can ? <button className="au-btn sm primary" onClick={save}>Lưu ngưỡng</button> : <span style={{ fontSize: 12, color: 'var(--muted)' }}>Chỉ Ban giám hiệu được thay đổi</span>}</div>
                <div className="au-card-b au-grid3">
                    {num('big_amount', 'Số tiền lớn (đồng)', 'Phiếu thu từ mức này được đánh dấu lưu ý')}
                    {num('off_start', 'Giờ bắt đầu làm việc')}{num('off_end', 'Giờ kết thúc làm việc', 'Ngoài khoảng này là thao tác ngoài giờ')}
                    {num('pending_days', 'Phiếu chờ xác nhận quá (ngày)')}{num('burst_count', 'Dồn dập: số phiếu')}{num('burst_minutes', 'Dồn dập: trong (phút)')}
                    {num('recon_days', 'Chưa đối soát quá (ngày)')}{num('dispute_days', 'Khiếu nại chưa trả lời quá (ngày)')}{num('window_days', 'Khoảng xem mặc định (ngày)', '0 = toàn bộ')}
                    {num('poll_sec', 'Chu kỳ kiểm tra hoạt động mới (giây)')}
                </div>
            </section>

            {can && (
                <section className="au-card">
                    <div className="au-card-h"><h3>Ai đã xem / xuất / thao tác nhật ký</h3>
                        <select className="au-select inline" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
                            <option value="">Mọi thao tác</option>{['view', 'export', 'mark', 'unmark', 'verify', 'settings', 'ack', 'resolve'].map((a) => <option key={a} value={a}>{actionLabel('audit.' + a)}</option>)}</select></div>
                    {!log ? <SkelRows n={5} /> : !log.data.length ? <Empty text="Chưa có thao tác nào được ghi lại" /> : (
                        <div className="au-list">{log.data.map((x: any) => (
                            <div key={x.id} className="au-item"><Avatar name={x.actor_name} /><div className="grow"><b>{x.actor_name}</b> <small style={{ display: 'inline' }}>({x.actor_role})</small><small>{actionLabel('audit.' + x.action)} · {x.detail}</small></div>
                                <small className="au-mono" style={{ textAlign: 'right' }}>{fmtDT(x.created_at)}<br />{x.ip}</small></div>))}</div>)}
                    {log && <Pager page={log.current_page} last={log.last_page} total={log.total} onPage={setPage} />}
                </section>)}
        </div>
    );
}