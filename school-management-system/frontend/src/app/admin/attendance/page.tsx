'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Empty, Spinner } from '@/modules/admin/exams/ui';
import { errMsg, ymd } from '@/modules/admin/exams/lib';
import type { AtCtx, TabKey } from '@/modules/admin/attendance/types';
import OverviewTab from '@/modules/admin/attendance/OverviewTab';
import SheetTab from '@/modules/admin/attendance/SheetTab';
import HomeroomTab from '@/modules/admin/attendance/HomeroomTab';
import LessonsTab from '@/modules/admin/attendance/LessonsTab';
import StudentsTab from '@/modules/admin/attendance/StudentsTab';
import LeavesTab from '@/modules/admin/attendance/LeavesTab';
import AlertsTab from '@/modules/admin/attendance/AlertsTab';
import ReportTab from '@/modules/admin/attendance/ReportTab';
import SettingsTab from '@/modules/admin/attendance/SettingsTab';
import '../exams/exams.css';
import './attendance.css';

const TABS: { key: TabKey; label: string; icon: string }[] = [
    { key: 'overview', label: 'Tổng quan', icon: 'grid' },
    { key: 'sheet', label: 'Điểm danh lớp', icon: 'check' },
    { key: 'homeroom', label: 'Theo dõi GVCN', icon: 'users' },
    { key: 'lessons', label: 'Điểm danh tiết học', icon: 'list' },
    { key: 'students', label: 'Học sinh', icon: 'user' },
    { key: 'leaves', label: 'Đơn nghỉ', icon: 'calendar' },
    { key: 'alerts', label: 'Cảnh báo & hồ sơ', icon: 'alert' },
    { key: 'report', label: 'Báo cáo', icon: 'chart' },
    { key: 'settings', label: 'Cài đặt & nhật ký', icon: 'history' },
];

export default function AdminAttendancePage() {
    const [tab, setTab] = useState<TabKey>('overview');
    const [meta, setMeta] = useState<any>(null);
    const [err, setErr] = useState('');
    const [date, setDate] = useState(ymd(new Date()));
    const [tick, setTick] = useState(0);
    const [classId, setClassId] = useState<number | null>(null);
    const [studentId, setStudentId] = useState<number | null>(null);
    const bump = useCallback(() => setTick((t) => t + 1), []);

    useEffect(() => {
        adminAttendance.meta().then((r) => { setMeta(r.data); if (r.data?.today) setDate(r.data.today); })
            .catch((e) => setErr(`${e?.response?.status ? `[${e.response.status}] ` : ''}${errMsg(e)}`));
    }, []);

    if (err) return <div className="ex"><div className="ex-card"><Empty icon="alert" title="Không tải được dữ liệu điểm danh" text={err + ' — Kiểm tra backend đang chạy (php artisan serve) và bạn đã đăng nhập tài khoản quản trị.'} /></div></div>;
    if (!meta) return <div className="ex"><Spinner /></div>;

    const go: AtCtx['go'] = (t, o) => {
        if (o && 'classId' in o) setClassId(o.classId ?? null);
        if (o && 'studentId' in o) setStudentId(o.studentId ?? null); else if (t !== 'students') setStudentId(null);
        if (o?.date) setDate(o.date);
        setTab(t);
    };
    const ctx: AtCtx = { meta, date, setDate, tick, bump, classId, studentId, go };

    return (
        <div className="ex">
            <header className="ex-hero">
                <div>
                    <h1>Điểm danh & Chuyên cần</h1>
                    <p>Theo dõi điểm danh toàn trường theo thời gian thực: lớp, tiết học, 18 GVCN, đơn nghỉ, cảnh báo và hồ sơ. Dữ liệu dùng chung với Ban giám hiệu, GVCN, giáo viên bộ môn và học sinh.</p>
                </div>
                <div className="ex-hero-r">
                    <Icon name="calendar" size={18} />
                    <input type="date" className="ex-in" style={{ width: 170, background: 'rgba(255,255,255,.14)', color: '#fff', borderColor: 'rgba(255,255,255,.3)' }} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
                    <button className="ex-btn glass" onClick={() => setDate(meta.today || ymd(new Date()))}>Hôm nay</button>
                    <button className="ex-btn glass" onClick={bump}><Icon name="history" size={15} />Làm mới</button>
                </div>
            </header>

            <nav className="ex-tabs" role="tablist">
                {TABS.map((t) => (
                    <button key={t.key} role="tab" aria-selected={tab === t.key} className={`ex-tab ${tab === t.key ? 'on' : ''}`} onClick={() => go(t.key)}>
                        <Icon name={t.icon} size={16} />{t.label}
                    </button>
                ))}
            </nav>

            {tab === 'overview' && <OverviewTab ctx={ctx} />}
            {tab === 'sheet' && <SheetTab ctx={ctx} />}
            {tab === 'homeroom' && <HomeroomTab ctx={ctx} />}
            {tab === 'lessons' && <LessonsTab ctx={ctx} />}
            {tab === 'students' && <StudentsTab ctx={ctx} />}
            {tab === 'leaves' && <LeavesTab ctx={ctx} />}
            {tab === 'alerts' && <AlertsTab ctx={ctx} />}
            {tab === 'report' && <ReportTab ctx={ctx} />}
            {tab === 'settings' && <SettingsTab ctx={ctx} />}
        </div>
    );
}