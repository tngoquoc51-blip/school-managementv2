'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import '@/modules/accountant/scholarship/scholarship.css';
import { errMsg, isAuthError, sch } from '@/modules/accountant/scholarship/scholarshipService';
import type { AlertItem, Filters, Meta, StudentHit, TabProps } from '@/modules/accountant/scholarship/types';
import { Icon, Skel, UIProvider, useUI } from '@/modules/accountant/scholarship/ui';
import NotificationCenter from '@/modules/accountant/scholarship/NotificationCenter';
import OverviewTab from '@/modules/accountant/scholarship/OverviewTab';
import ProgramsTab from '@/modules/accountant/scholarship/ProgramsTab';
import ApplicationsTab from '@/modules/accountant/scholarship/ApplicationsTab';
import AwardsTab from '@/modules/accountant/scholarship/AwardsTab';
import PayoutsTab from '@/modules/accountant/scholarship/PayoutsTab';
import WaiversTab from '@/modules/accountant/scholarship/WaiversTab';
import FundsTab from '@/modules/accountant/scholarship/FundsTab';
import StudentsTab from '@/modules/accountant/scholarship/StudentsTab';
import ReportsTab from '@/modules/accountant/scholarship/ReportsTab';
import ApplicationForm from '@/modules/accountant/scholarship/ApplicationForm';
import ApplicationDrawer from '@/modules/accountant/scholarship/ApplicationDrawer';

const TABS = [
    { k: 'overview', l: 'Tổng quan', i: 'home', badge: '' },
    { k: 'programs', l: 'Chương trình', i: 'gift', badge: 'closing' },
    { k: 'applications', l: 'Hồ sơ xét duyệt', i: 'file', badge: 'late_review' },
    { k: 'awards', l: 'Suất đã cấp', i: 'award', badge: '' },
    { k: 'payouts', l: 'Chi trả', i: 'wallet', badge: 'overdue_pay' },
    { k: 'waivers', l: 'Miễn giảm học phí', i: 'heart', badge: '' },
    { k: 'funds', l: 'Quỹ & ngân sách', i: 'coin', badge: 'low_fund' },
    { k: 'students', l: 'Hồ sơ học sinh', i: 'user', badge: '' },
    { k: 'reports', l: 'Báo cáo & quy chế', i: 'chart', badge: '' },
];

export default function ScholarshipPage() {
    return <UIProvider><Shell /></UIProvider>;
}

function Shell() {
    const { toast } = useUI();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [tab, setTab] = useState('overview');
    const [yearId, setYearId] = useState(0);
    const [tick, setTick] = useState(0);
    const [filter, setFilter] = useState<Filters | undefined>();
    const [appId, setAppId] = useState<number | null>(null);
    const [form, setForm] = useState<{ programId?: number; student?: StudentHit | null } | null>(null);
    const [focusStudent, setFocusStudent] = useState<number | null>(null);
    const [alerts, setAlerts] = useState<AlertItem[]>([]);
    const [authErr, setAuthErr] = useState(false);
    const lastTotal = useRef<number | null>(null);

    useEffect(() => {
        sch.meta().then((m) => { setMeta(m); setYearId(m.year_id); })
            .catch((e) => { if (isAuthError(e)) setAuthErr(true); else toast('error', 'Không kết nối được máy chủ', errMsg(e)); });
    }, []);

    const pollAlerts = useCallback(async () => {
        try {
            const a = await sch.alerts();
            setAlerts(a.alerts);
            if (lastTotal.current !== null && a.total > lastTotal.current) toast('warn', 'Có việc mới cần xử lý', a.alerts[0]?.title);
            lastTotal.current = a.total;
        } catch { /* bỏ qua lỗi mạng tạm thời */ }
    }, []);
    useEffect(() => { if (!meta) return; pollAlerts(); const t = setInterval(pollAlerts, 60000); return () => clearInterval(t); }, [meta, pollAlerts]);

    const refresh = useCallback(() => { setTick((t) => t + 1); pollAlerts(); }, [pollAlerts]);
    const goTab = (t: string, f?: Filters) => { setFilter({ ...(f ?? {}) }); setTab(t); };
    const openStudent = (id: number) => { setFocusStudent(id); setTab('students'); };

    if (authErr) return (
        <div className="sc-app" style={{ alignItems: 'center', justifyContent: 'center', padding: 48, textAlign: 'center', gap: 14 }}>
            <Icon n="lock" className="" /><h3>Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập</h3>
            <p style={{ color: 'var(--muted)' }}>Vui lòng đăng nhập lại bằng tài khoản Kế toán hoặc Ban giám hiệu.</p>
            <a className="sc-btn primary" href="/login">Đăng nhập lại</a>
        </div>
    );
    if (!meta) return <div className="sc-app" style={{ alignItems: 'center', justifyContent: 'center' }}><div style={{ width: 320, display: 'flex', flexDirection: 'column', gap: 12, padding: 40 }}><Skel h={24} /><Skel h={90} /><Skel h={24} w="60%" /></div></div>;

    const badge = (key: string) => alerts.find((a) => a.key === key)?.count ?? 0;
    const props: TabProps = { meta, yearId, tick, refresh, goTab, filter, focusStudent, clearFocus: () => setFocusStudent(null), openApp: setAppId, openStudent,
        newApp: (programId, student) => setForm({ programId, student }) };

    return (
        <div className="sc-app">
            <div className="sc-bar">
                <nav className="sc-nav" aria-label="Chức năng học bổng và hỗ trợ">
                    {TABS.map((t) => { const n = t.badge ? badge(t.badge) : 0; return <button key={t.k} className={tab === t.k ? 'on' : ''} onClick={() => goTab(t.k)}><Icon n={t.i} />{t.l}{n > 0 && <span className="cnt">{n}</span>}</button>; })}
                </nav>
                <div className="sc-tools">
                    <select className="sc-select inline" value={yearId} onChange={(e) => setYearId(Number(e.target.value))} aria-label="Năm học">{meta.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}</option>)}</select>
                    <NotificationCenter alerts={alerts} onPick={(a) => goTab(a.tab, a.filter)} />
                    <button className="sc-btn primary" onClick={() => setForm({})}><Icon n="plus" />Tiếp nhận hồ sơ</button>
                </div>
            </div>

            <main className="sc-content" key={yearId}>
                {tab === 'overview' && <OverviewTab {...props} />}
                {tab === 'programs' && <ProgramsTab {...props} />}
                {tab === 'applications' && <ApplicationsTab {...props} />}
                {tab === 'awards' && <AwardsTab {...props} />}
                {tab === 'payouts' && <PayoutsTab {...props} />}
                {tab === 'waivers' && <WaiversTab {...props} />}
                {tab === 'funds' && <FundsTab {...props} />}
                {tab === 'students' && <StudentsTab {...props} />}
                {tab === 'reports' && <ReportsTab {...props} />}
            </main>

            {form && <ApplicationForm meta={meta} yearId={yearId} programId={form.programId} student={form.student} onClose={() => setForm(null)} onSaved={(id) => { refresh(); setAppId(id); }} />}
            {appId && <ApplicationDrawer id={appId} meta={meta} onClose={() => setAppId(null)} onChanged={refresh} openStudent={openStudent} />}
        </div>
    );
}