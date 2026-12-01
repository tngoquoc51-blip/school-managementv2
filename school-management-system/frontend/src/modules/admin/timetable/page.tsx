'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminTimetable } from '@/services/adminTimetable';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Empty, Spinner } from '@/modules/admin/exams/ui';
import { errMsg } from '@/modules/admin/exams/lib';
import type { TabKey, TtCtx } from '@/modules/admin/timetable/types';
import OverviewTab from '@/modules/admin/timetable/OverviewTab';
import ClassTab from '@/modules/admin/timetable/ClassTab';
import TeacherTab from '@/modules/admin/timetable/TeacherTab';
import GenerateTab from '@/modules/admin/timetable/GenerateTab';
import CheckTab from '@/modules/admin/timetable/CheckTab';
import RequestsTab from '@/modules/admin/timetable/RequestsTab';
import SettingsTab from '@/modules/admin/timetable/SettingsTab';
import '@/modules/admin/exams/exams.css';
import './timetable.css';

const TABS: { key: TabKey; label: string; icon: string }[] = [
    { key: 'overview', label: 'Tổng quan', icon: 'grid' },
    { key: 'class', label: 'Thời khóa biểu lớp', icon: 'calendar' },
    { key: 'teacher', label: 'Thời khóa biểu giáo viên', icon: 'users' },
    { key: 'generate', label: 'Xếp tự động', icon: 'swap' },
    { key: 'check', label: 'Kiểm tra xung đột', icon: 'alert' },
    { key: 'requests', label: 'Yêu cầu đổi tiết', icon: 'list' },
    { key: 'settings', label: 'Khung giờ & nhật ký', icon: 'history' },
];

export default function AdminTimetablePage() {
    const [tab, setTab] = useState<TabKey>('overview');
    const [meta, setMeta] = useState<any>(null);
    const [err, setErr] = useState('');
    const [tick, setTick] = useState(0);
    const [classId, setClassId] = useState<number | null>(null);
    const [teacherId, setTeacherId] = useState<number | null>(null);
    const bump = useCallback(() => setTick((t) => t + 1), []);

    useEffect(() => {
        adminTimetable.meta().then(setMeta).catch((e) =>
            setErr(`${e?.response?.status ? `[${e.response.status}] ` : ''}${errMsg(e)}`)
        );
    }, [tick]);

    if (err) {
        return (
            <div className="ex">
                <div className="ex-card">
                    <Empty
                        icon="alert"
                        title="Không tải được dữ liệu thời khóa biểu"
                        text={err + ' — Kiểm tra backend đang chạy (php artisan serve) và bạn đã đăng nhập tài khoản quản trị.'}
                    />
                </div>
            </div>
        );
    }
    if (!meta) return <div className="ex"><Spinner /></div>;

    const go: TtCtx['go'] = (t, o) => {
        if (o && 'classId' in o) setClassId(o.classId ?? null);
        if (o && 'teacherId' in o) setTeacherId(o.teacherId ?? null);
        setTab(t);
    };
    const ctx: TtCtx = { meta, tick, bump, classId, teacherId, go };

    return (
        <div className="ex">
            <header className="ex-hero">
                <div>
                    <h1>Thời khóa biểu</h1>
                    <p>
                        Xếp và điều chỉnh thời khóa biểu toàn trường theo lớp và giáo viên, tự động kiểm tra trùng giờ, duyệt yêu cầu đổi tiết.
                        Mọi thay đổi hiển thị ngay ở cổng Ban giám hiệu, GVCN, giáo viên bộ môn và học sinh.
                    </p>
                </div>
                <div className="ex-hero-r">
                    <Icon name="school" size={18} />
                    <span style={{ fontWeight: 700 }}>Năm học {meta.year_label}</span>
                    <button className="ex-btn glass" onClick={bump}>
                        <Icon name="history" size={15} />Làm mới
                    </button>
                </div>
            </header>
            <nav className="ex-tabs" role="tablist">
                {TABS.map((t) => (
                    <button
                        key={t.key}
                        role="tab"
                        aria-selected={tab === t.key}
                        className={`ex-tab ${tab === t.key ? 'on' : ''}`}
                        onClick={() => go(t.key)}
                    >
                        <Icon name={t.icon} size={16} />
                        {t.label}
                    </button>
                ))}
            </nav>
            {tab === 'overview' && <OverviewTab ctx={ctx} />}
            {tab === 'class' && <ClassTab ctx={ctx} />}
            {tab === 'teacher' && <TeacherTab ctx={ctx} />}
            {tab === 'generate' && <GenerateTab ctx={ctx} />}
            {tab === 'check' && <CheckTab ctx={ctx} />}
            {tab === 'requests' && <RequestsTab ctx={ctx} />}
            {tab === 'settings' && <SettingsTab ctx={ctx} />}
        </div>
    );
}
