'use client';
import './budget.css';
import { useCallback, useState } from 'react';
import { Meta, Overview, Plan, STATUS, Toast, useGet, vndShort } from './_lib/bd';
import OverviewTab from './_components/OverviewTab';
import PlanTab from './_components/PlanTab';
import ExpensesTab from './_components/ExpensesTab';
import RevenueTab from './_components/RevenueTab';
import LogTab from './_components/LogTab';

type T = { id: number; m: string; k: 'ok' | 'err'; t?: string };
const TABS: [string, string][] = [['overview', 'Tổng quan'], ['plan', 'Dự toán'], ['expenses', 'Phiếu chi'], ['revenue', 'Nguồn thu'], ['log', 'Nhật ký']];

/** Dự toán ngân sách — dữ liệu thật từ /api/kt/budget/* (hóa đơn, phiếu thu, lớp học) + bảng sm_bud_*. */
export default function BudgetPage() {
    const [tab, setTab] = useState('overview');
    const [tick, setTick] = useState(0);
    const [yearSel, setYearSel] = useState<number | null>(null);
    const [toasts, setToasts] = useState<T[]>([]);
    const toast: Toast = useCallback((m, k = 'ok', t) => {
        const id = Date.now() + Math.random();
        setToasts((l) => [...l.slice(-3), { id, m, k, t }]);
        setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), k === 'err' ? 6500 : 3800);
    }, []);

    const meta = useGet<Meta>('meta');
    const yid = yearSel ?? meta.data?.current_year_id ?? null;
    const ov = useGet<Overview>(yid ? `overview?year_id=${yid}` : null, tick);
    const reload = useCallback(() => setTick((n) => n + 1), []);

    if (meta.err) return <div className="bd"><div className="bd-card bd-empty">{meta.err}<br /><br /><button className="bd-btn pri" onClick={meta.reload}>Thử lại</button></div></div>;
    if (!meta.data || !yid) return <div className="bd"><div className="bd-empty">Đang tải dự toán ngân sách…</div></div>;

    const m = meta.data, o = ov.data, plan: Plan | null = o?.plan && (o.plan as any).id ? o.plan : null;
    const year = m.years.find((y) => y.id === yid) ?? m.years[0];
    const T0 = plan?.totals;

    return (
        <div className="bd">
            <header className="bd-hero">
                <div className="bd-top">
                    <div><h1>Dự toán ngân sách</h1><p>Lập, trình duyệt và theo dõi thu – chi của trường theo từng năm học. Số thực thu lấy từ hóa đơn và phiếu thu thật; phiếu chi đối chiếu với từng dòng dự toán.</p></div>
                    <select className="bd-sel" value={yid} onChange={(e) => setYearSel(Number(e.target.value))} aria-label="Năm học">{m.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}</select>
                </div>
                <div className="bd-kpis">
                    <div className="bd-kpi"><span>Tổng thu dự toán</span><b>{T0 ? vndShort(T0.rev_planned) : '—'}</b><small>Thực thu {T0 ? vndShort(T0.rev_actual) : '—'} ({T0 && T0.rev_planned ? Math.round((T0.rev_actual / T0.rev_planned) * 100) : 0}%)</small></div>
                    <div className="bd-kpi"><span>Tổng chi dự toán</span><b>{T0 ? vndShort(T0.exp_planned) : '—'}</b><small>Đã chi {T0 ? vndShort(T0.exp_actual) : '—'} ({T0 && T0.exp_planned ? Math.round((T0.exp_actual / T0.exp_planned) * 100) : 0}%)</small></div>
                    <div className="bd-kpi"><span>Số dư thực tế (thu − chi)</span><b>{T0 ? vndShort(T0.rev_actual - T0.exp_actual) : '—'}</b><small>Chi chờ duyệt {T0 ? vndShort(T0.exp_pending) : '—'}</small></div>
                    <div className="bd-kpi"><span>Công nợ học phí</span><b>{o ? vndShort(o.debt) : '—'}</b><small>{o?.students ?? 0} học sinh</small></div>
                    <div className="bd-kpi"><span>Trạng thái dự toán</span><b style={{ fontSize: 18 }}>{plan ? STATUS[plan.status].label : 'Chưa lập'}</b><small>{plan?.code ?? `Năm ${year?.label}`}</small></div>
                </div>
                <nav className="bd-tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</nav>
            </header>
            <main>
                {tab === 'overview' && (ov.err ? <div className="bd-card bd-empty">{ov.err}</div> : o ? <OverviewTab d={o} go={setTab} /> : <div className="bd-empty">Đang tải…</div>)}
                {tab === 'plan' && <PlanTab plan={plan} year={{ id: yid, label: year?.label ?? '' }} meta={m} reload={reload} toast={toast} />}
                {tab === 'expenses' && <ExpensesTab plan={plan} meta={m} tick={tick} reload={reload} toast={toast} />}
                {tab === 'revenue' && <RevenueTab yearId={yid} tick={tick} />}
                {tab === 'log' && <LogTab plan={plan} tick={tick} />}
            </main>
            <div className="bd-toasts">{toasts.map((t) => <div key={t.id} className={`bd-toast ${t.k === 'err' ? 'err' : ''}`}>{t.t && <b>{t.t}</b>}{t.m}</div>)}</div>
        </div>
    );
}