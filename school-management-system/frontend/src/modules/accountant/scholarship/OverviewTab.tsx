'use client';
import { useEffect, useState } from 'react';
import { APP_STATUS, KIND, KIND_COLOR, fmtCompact, fmtDate, fmtMoney, pct } from './constants';
import { MonthBars } from './charts';
import { errMsg, sch } from './scholarshipService';
import type { TabProps } from './types';
import { Badge, Donut, Empty, HBars, Icon, Skel, useUI } from './ui';

export default function OverviewTab({ yearId, tick, goTab, openApp }: TabProps) {
    const { toast } = useUI();
    const [d, setD] = useState<any>(null);
    useEffect(() => { setD(null); sch.overview({ year_id: yearId }).then(setD).catch((e) => toast('error', 'Không tải được tổng quan', errMsg(e))); }, [yearId, tick]);
    if (!d) return <div className="sc-stack"><div className="sc-kpis">{Array.from({ length: 8 }).map((_, i) => <Skel key={i} h={78} />)}</div><Skel h={280} /></div>;
    const k = d.kpi;
    const kpis = [
        { l: 'Chương trình đang mở', v: `${k.programs_open}/${k.programs_total}`, ic: 'gift', c: '#07518a', bg: '#dcecf9', go: () => goTab('programs') },
        { l: 'Hồ sơ chờ xử lý', v: k.pending, s: k.recommended ? `${k.recommended} chờ BGH duyệt` : undefined, ic: 'file', c: '#a37400', bg: '#fff1cf', go: () => goTab('applications', { status: 'pending' }) },
        { l: 'Suất đã cấp', v: k.awards, s: fmtCompact(k.awarded) + 'đ', ic: 'award', c: '#12935f', bg: '#dcf5ea', go: () => goTab('awards') },
        { l: 'Học sinh thụ hưởng', v: k.students, ic: 'heart', c: '#c42b45', bg: '#fde3e8', go: () => goTab('awards') },
        { l: 'Đã chi', v: fmtCompact(k.paid) + 'đ', s: `${k.paid_n} khoản`, ic: 'wallet', c: '#0b6f78', bg: '#d9f2f3', go: () => goTab('payouts', { status: 'paid' }) },
        { l: 'Chờ chi', v: fmtCompact(k.scheduled) + 'đ', s: k.overdue ? `${k.overdue} khoản quá hạn` : `${k.scheduled_n} khoản`, ic: 'clock', c: k.overdue ? '#c42b45' : '#6a2fb8', bg: k.overdue ? '#fde3e8' : '#efe6fb', go: () => goTab('payouts', { status: 'scheduled' }) },
        { l: 'Quỹ còn lại', v: fmtCompact(k.fund_available) + 'đ', s: `/ ${fmtCompact(k.fund_total)}đ`, ic: 'coin', c: '#7a5200', bg: '#fff1cf', go: () => goTab('funds') },
        { l: 'Chi trong 7 ngày tới', v: fmtCompact(k.due7) + 'đ', ic: 'calendar', c: '#1f78c8', bg: '#e1effa', go: () => goTab('payouts', { status: 'due' }) },
    ];
    const funnel = (['submitted', 'reviewing', 'need_info', 'recommended', 'approved', 'rejected'] as const).map((s) => ({ label: APP_STATUS[s].label, value: Number(d.funnel[s] ?? 0), color: { submitted: '#8294a8', reviewing: '#e08a00', need_info: '#c42b45', recommended: '#7a5bd0', approved: '#12935f', rejected: '#b5c0cc' }[s] }));

    return (
        <div className="sc-stack">
            {d.alerts.length > 0 && (
                <div className="sc-cols" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
                    {d.alerts.map((a: any) => (
                        <div key={a.key} className={`sc-note ${a.level === 'danger' ? 'bad' : a.level === 'info' ? 'info' : ''}`} style={{ cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center' }} onClick={() => goTab(a.tab, a.filter)}>
                            <Icon n={a.level === 'danger' ? 'alert' : 'bell'} className="" /><span><b>{a.title}</b><br /><small>{a.message}</small></span></div>))}
                </div>)}

            <div className="sc-kpis">{kpis.map((x) => (
                <div key={x.l} className="sc-kpi link" onClick={x.go}><div className="ic" style={{ background: x.bg, color: x.c }}><Icon n={x.ic} /></div>
                    <div><b>{x.v}</b><span>{x.l}</span>{x.s && <em style={{ color: 'var(--muted)', fontWeight: 500 }}>{x.s}</em>}</div></div>))}</div>

            <div className="sc-cols">
                <section className="sc-card"><div className="sc-card-h"><h3>Tiến trình xét duyệt hồ sơ</h3></div><div className="sc-card-b"><HBars rows={funnel.map((f) => ({ label: f.label, value: f.value, color: f.color }))} /></div></section>
                <section className="sc-card"><div className="sc-card-h"><h3>Cơ cấu kinh phí đã cấp theo loại</h3></div><div className="sc-card-b">
                    {d.by_kind.length ? <Donut parts={d.by_kind.map((x: any) => ({ label: `${KIND[x.kind as keyof typeof KIND]?.label ?? x.kind}: ${fmtCompact(Number(x.total))}đ`, value: Number(x.n), color: KIND_COLOR[x.kind] ?? '#8294a8' }))} /> : <Empty text="Chưa có suất nào được cấp" />}</div></section>
            </div>

            <div className="sc-cols">
                <section className="sc-card"><div className="sc-card-h"><h3>Số tiền đã chi theo tháng</h3></div><div className="sc-card-b"><MonthBars data={d.by_month} /></div></section>
                <section className="sc-card"><div className="sc-card-h"><h3>Suất cấp theo khối lớp</h3></div><div className="sc-card-b">
                    <HBars rows={d.by_grade.map((g: any) => ({ label: `Khối ${g.grade} · ${fmtCompact(Number(g.total))}đ`, value: Number(g.n) }))} color="#0e9aa0" /></div></section>
            </div>

            <section className="sc-card"><div className="sc-card-h"><h3>Mức sử dụng các chương trình</h3><button className="sc-btn sm ghost" onClick={() => goTab('programs')}>Quản lý</button></div>
                <div className="sc-table-wrap"><table className="sc-table"><thead><tr><th>Chương trình</th><th>Trạng thái</th><th style={{ width: 200 }}>Số suất</th><th style={{ width: 200 }}>Ngân sách</th><th className="num">Hồ sơ chờ</th></tr></thead>
                    <tbody>{d.programs.map((p: any) => (
                        <tr key={p.id} className="row" onClick={() => goTab('applications', { program_id: String(p.id) })}>
                            <td><b style={{ fontWeight: 600 }}>{p.name}</b><small style={{ display: 'block', color: 'var(--muted)' }}>{p.code}</small></td>
                            <td><Badge tone={p.status === 'open' ? 'ok' : p.status === 'draft' ? 'warn' : 'mute'}>{{ open: 'Đang mở', draft: 'Bản nháp', closed: 'Đã đóng' }[p.status as 'open']}</Badge></td>
                            <td>{p.quota ? <><div className="sc-meter"><i style={{ width: `${pct(p.awards, p.quota)}%` }} /></div><small style={{ color: 'var(--muted)' }}>{p.awards}/{p.quota} suất</small></> : <small>{p.awards} suất (không giới hạn)</small>}</td>
                            <td>{p.budget ? <><div className={`sc-meter ${pct(p.committed, p.budget) > 90 ? 'bad' : 'gold'}`}><i style={{ width: `${pct(p.committed, p.budget)}%` }} /></div><small style={{ color: 'var(--muted)' }}>{fmtCompact(p.committed)} / {fmtCompact(p.budget)}đ</small></> : '—'}</td>
                            <td className="num">{p.pending || '—'}</td></tr>))}</tbody></table></div></section>

            <div className="sc-cols">
                <section className="sc-card"><div className="sc-card-h"><h3>Hồ sơ mới nhất</h3><button className="sc-btn sm ghost" onClick={() => goTab('applications')}>Tất cả</button></div><div className="sc-list">
                    {!d.recent.length && <Empty text="Chưa có hồ sơ" />}
                    {d.recent.map((a: any) => <div key={a.id} className="sc-item click" onClick={() => openApp(a.id)}><div className="grow"><b>{a.full_name}</b> · {a.class_name}<small>{a.program_name}</small></div><Badge tone={APP_STATUS[a.status as keyof typeof APP_STATUS].tone}>{APP_STATUS[a.status as keyof typeof APP_STATUS].label}</Badge></div>)}</div></section>
                <section className="sc-card"><div className="sc-card-h"><h3>Khoản chi sắp đến hạn</h3><button className="sc-btn sm ghost" onClick={() => goTab('payouts', { status: 'scheduled' })}>Xem tất cả</button></div><div className="sc-list">
                    {!d.upcoming.length && <Empty icon="ok" text="Không có khoản chi nào chờ" />}
                    {d.upcoming.map((u: any) => <div key={u.id} className="sc-item"><div className="grow"><b>{u.full_name}</b><small>Hạn chi {fmtDate(u.due_date)}</small></div><span className="sc-money">{fmtMoney(u.amount)}</span></div>)}</div></section>
            </div>
        </div>
    );
}