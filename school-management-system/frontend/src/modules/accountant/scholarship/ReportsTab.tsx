'use client';
import { useCallback, useEffect, useState } from 'react';
import { MonthBars } from './charts';
import { KIND, METHOD, fmtCompact, fmtDT, fmtMoney, pct } from './constants';
import { errMsg, sch } from './scholarshipService';
import type { Paged, Settings, TabProps } from './types';
import { Badge, Donut, Empty, Field, HBars, Icon, Pager, Skel, SkelRows, useUI } from './ui';

export default function ReportsTab({ meta, yearId, tick, refresh }: TabProps) {
    const { toast } = useUI();
    const [d, setD] = useState<any>(null);
    const [st, setSt] = useState<Settings>(meta.settings);
    const [logs, setLogs] = useState<Paged<any> | null>(null);
    const [lp, setLp] = useState(1);
    const manage = meta.permissions.manage;

    useEffect(() => { setD(null); sch.reports({ year_id: yearId }).then(setD).catch((e) => toast('error', 'Không tải được báo cáo', errMsg(e))); }, [yearId, tick]);
    useEffect(() => { setSt(meta.settings); }, [meta.settings]);
    const loadLogs = useCallback(() => { setLogs(null); sch.logs({ page: lp, per_page: 12 }).then(setLogs).catch(() => setLogs(null)); }, [lp]);
    useEffect(() => { loadLogs(); }, [loadLogs, tick]);

    const save = async () => { try { const r = await sch.saveSettings(st); toast('success', r.message); refresh(); } catch (e) { toast('error', 'Không lưu được quy chế', errMsg(e)); } };
    const num = (k: keyof Settings, label: string, hint?: string) => <Field label={label} hint={hint}><input type="number" className="sc-input" disabled={!manage} value={st[k] as number} onChange={(e) => setSt({ ...st, [k]: Number(e.target.value) })} /></Field>;
    const exp = (type: 'applications' | 'awards' | 'payouts') => sch.exportCsv(type, { year_id: yearId }).then(() => toast('success', 'Đã xuất file CSV')).catch((e) => toast('error', 'Xuất thất bại', errMsg(e)));

    return (
        <div className="sc-stack">
            <section className="sc-card"><div className="sc-card-h"><h3>Báo cáo theo chương trình</h3>
                <button className="sc-btn sm" onClick={() => exp('applications')}><Icon n="download" />Hồ sơ</button><button className="sc-btn sm" onClick={() => exp('awards')}><Icon n="download" />Suất cấp</button><button className="sc-btn sm" onClick={() => exp('payouts')}><Icon n="download" />Chi trả</button>
                <button className="sc-btn sm" onClick={() => window.print()}>In báo cáo</button></div>
                {!d ? <div className="sc-card-b"><Skel h={160} /></div> : (
                    <div className="sc-table-wrap"><table className="sc-table"><thead><tr><th>Chương trình</th><th className="num">Hồ sơ</th><th className="num">Đã duyệt</th><th className="num">Chờ</th><th className="num">Từ chối</th><th className="num">Số suất</th><th className="num">Kinh phí cấp</th><th className="num">Đã chi</th><th style={{ width: 120 }}>Tiến độ chi</th></tr></thead>
                        <tbody>{d.by_program.map((p: any) => (
                            <tr key={p.id}><td><b style={{ fontWeight: 600 }}>{p.name}</b><small style={{ display: 'block', color: 'var(--muted)' }}>{p.code} · {KIND[p.kind as keyof typeof KIND]?.label}</small></td>
                                <td className="num">{p.apps}</td><td className="num" style={{ color: 'var(--ok)' }}>{p.approved}</td><td className="num">{p.pending}</td><td className="num">{p.rejected}</td>
                                <td className="num">{p.awards}{p.quota ? `/${p.quota}` : ''}</td><td className="num sc-money">{fmtMoney(p.awarded)}</td><td className="num sc-money">{fmtMoney(p.paid)}</td>
                                <td><div className="sc-meter ok"><i style={{ width: `${pct(Number(p.paid), Number(p.awarded))}%` }} /></div></td></tr>))}
                        <tr><td style={{ fontWeight: 700 }}>Tổng cộng</td><td className="num"><b>{d.by_program.reduce((a: number, p: any) => a + Number(p.apps), 0)}</b></td><td className="num"><b>{d.by_program.reduce((a: number, p: any) => a + Number(p.approved), 0)}</b></td><td colSpan={3} />
                            <td className="num sc-money"><b>{fmtMoney(d.by_program.reduce((a: number, p: any) => a + Number(p.awarded), 0))}</b></td><td className="num sc-money"><b>{fmtMoney(d.by_program.reduce((a: number, p: any) => a + Number(p.paid), 0))}</b></td><td /></tr></tbody></table></div>)}</section>

            <div className="sc-cols">
                <section className="sc-card"><div className="sc-card-h"><h3>Chi trả theo tháng</h3></div><div className="sc-card-b">{d ? <MonthBars data={d.by_month} /> : <Skel h={200} />}</div></section>
                <section className="sc-card"><div className="sc-card-h"><h3>Hình thức chi trả</h3></div><div className="sc-card-b">
                    {d && d.by_method.length ? <Donut parts={d.by_method.map((m: any, i: number) => ({ label: `${METHOD[m.method as keyof typeof METHOD] ?? m.method}: ${fmtCompact(Number(m.total))}đ`, value: Number(m.n), color: ['#0b6bb0', '#14a3a8', '#e0a106'][i % 3] }))} /> : <Empty text="Chưa có khoản chi nào" />}</div></section>
            </div>
            <section className="sc-card"><div className="sc-card-h"><h3>Lớp có nhiều học sinh thụ hưởng nhất</h3></div><div className="sc-card-b">
                {d ? <HBars rows={d.by_class.map((c: any) => ({ label: `Lớp ${c.name} · ${fmtCompact(Number(c.total))}đ`, value: Number(c.n) }))} color="#0e9aa0" /> : <Skel h={160} />}</div></section>

            <section className="sc-card">
                <div className="sc-card-h"><h3>Quy chế xét học bổng</h3>{manage ? <button className="sc-btn sm primary" onClick={save}>Lưu quy chế</button> : <span style={{ fontSize: 12, color: 'var(--muted)' }}>Chỉ Ban giám hiệu được thay đổi</span>}</div>
                <div className="sc-card-b sc-grid3">
                    {num('w_gpa', 'Trọng số điểm trung bình', 'Điểm ưu tiên = trọng số × tiêu chí')}{num('w_conduct', 'Trọng số hạnh kiểm')}{num('w_need', 'Trọng số hoàn cảnh khó khăn')}
                    {num('approval_limit', 'Hạn mức Kế toán tự duyệt (đồng)', 'Vượt mức này phải chờ Ban giám hiệu')}{num('review_sla_days', 'Hồ sơ chờ quá … ngày thì cảnh báo')}{num('low_fund_pct', 'Cảnh báo quỹ còn dưới … %')}
                    {num('close_soon_days', 'Cảnh báo chương trình sắp đóng trong … ngày')}
                    <Field label="Hình thức chi mặc định"><select className="sc-select" disabled={!manage} value={st.default_method} onChange={(e) => setSt({ ...st, default_method: e.target.value as Settings['default_method'] })}>{Object.entries(METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                </div></section>

            <section className="sc-card"><div className="sc-card-h"><h3>Nhật ký thao tác</h3></div>
                {!logs ? <SkelRows n={5} /> : !logs.data.length ? <Empty text="Chưa có hoạt động" /> : <div className="sc-list">{logs.data.map((l: any) => <div key={l.id} className="sc-item"><div className="grow">{l.summary}<small>{l.actor_name} · {fmtDT(l.created_at)}</small></div><Badge tone="mute">{l.entity}</Badge></div>)}</div>}
                {logs && <Pager page={logs.current_page} last={logs.last_page} total={logs.total} onPage={setLp} />}</section>
        </div>
    );
}