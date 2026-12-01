'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminExams } from '@/services/adminExams';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Empty, Spinner } from '@/modules/admin/exams/ui';
import { errMsg } from '@/modules/admin/exams/lib';
import type { ExCtx, TabKey } from '@/modules/admin/exams/types';
import OverviewTab from '@/modules/admin/exams/OverviewTab';
import PeriodsTab from '@/modules/admin/exams/PeriodsTab';
import ScheduleTab from '@/modules/admin/exams/ScheduleTab';
import AssignTab from '@/modules/admin/exams/AssignTab';
import CalendarTab from '@/modules/admin/exams/CalendarTab';
import TestsTab from '@/modules/admin/exams/TestsTab';
import ActivityTab from '@/modules/admin/exams/ActivityTab';
import './exams.css';

const TABS: { key: TabKey; label: string; icon: string }[] = [
    { key: 'overview', label: 'Tổng quan', icon: 'grid' },
    { key: 'periods', label: 'Kỳ thi', icon: 'layers' },
    { key: 'schedule', label: 'Lịch thi', icon: 'calendar' },
    { key: 'assign', label: 'Phòng thi & giám thị', icon: 'door' },
    { key: 'calendar', label: 'Lịch tổng hợp', icon: 'list' },
    { key: 'tests', label: 'Kiểm tra giáo viên', icon: 'book' },
    { key: 'activity', label: 'Nhật ký', icon: 'history' },
];

export default function AdminExamsPage() {
    const [tab, setTab] = useState<TabKey>('overview');
    const [year, setYear] = useState<number | undefined>(undefined);
    const [meta, setMeta] = useState<any>(null);
    const [err, setErr] = useState('');
    const [tick, setTick] = useState(0);
    const [periodId, setPeriodId] = useState<number | null>(null);
    const bump = useCallback(() => setTick((t) => t + 1), []);

    useEffect(() => {
        setMeta(null); setErr('');
        adminExams.meta(year).then((m) => { setMeta(m); if (!year) setYear(m.year); }).catch((e) => setErr(`${e?.response?.status ? `[${e.response.status}] ` : ''}${errMsg(e)}`));
    }, [year]);

    if (err) return <div className="ex"><div className="ex-card"><Empty icon="alert" title="Không tải được dữ liệu lịch thi" text={err + ' — Kiểm tra backend đang chạy (php artisan serve), đã chạy migrate và đăng nhập tài khoản quản trị.'} /></div></div>;
    if (!meta || !year) return <div className="ex"><Spinner /></div>;

    const ctx: ExCtx = { year: meta.year, meta, tick, bump, periodId, setPeriodId, go: setTab };

    return (
        <div className="ex">
            <header className="ex-hero">
                <div>
                    <h1>Lịch thi & Kiểm tra</h1>
                    <p>Lập kỳ thi, xếp lịch theo khối, phân phòng và giám thị, theo dõi bài kiểm tra của giáo viên. Dữ liệu đồng bộ trực tiếp tới Ban giám hiệu, GVCN, giáo viên bộ môn và học sinh.</p>
                </div>
                <div className="ex-hero-r">
                    <Icon name="school" size={18} />
                    <select value={meta.year} onChange={(e) => { setPeriodId(null); setYear(Number(e.target.value)); }} aria-label="Năm học">
                        {meta.years.map((y: any) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}
                    </select>
                    <button className="ex-btn glass" onClick={bump}><Icon name="history" size={15} />Làm mới</button>
                </div>
            </header>

            <nav className="ex-tabs" role="tablist">
                {TABS.map((t) => (
                    <button key={t.key} role="tab" aria-selected={tab === t.key} className={`ex-tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>
                        <Icon name={t.icon} size={16} />{t.label}
                    </button>
                ))}
            </nav>

            {tab === 'overview' && <OverviewTab ctx={ctx} />}
            {tab === 'periods' && <PeriodsTab ctx={ctx} />}
            {tab === 'schedule' && <ScheduleTab ctx={ctx} />}
            {tab === 'assign' && <AssignTab ctx={ctx} />}
            {tab === 'calendar' && <CalendarTab ctx={ctx} />}
            {tab === 'tests' && <TestsTab ctx={ctx} />}
            {tab === 'activity' && <ActivityTab ctx={ctx} />}
        </div>
    );
}