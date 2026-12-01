'use client';

import './attendance.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ALLOWED_ROLES, Avatar, Btn, CaContext, Ico, Meta, Staff, ca, clearSession, getSession, login, saveSession } from './_ca';

const NAV = [
    { href: '/bgh/attendance', label: 'Tổng quan', icon: 'home' },
    { href: '/bgh/attendance/diem-danh', label: 'Điểm danh', icon: 'checks' },
    { href: '/bgh/attendance/lop', label: 'Theo lớp', icon: 'school' },
    { href: '/bgh/attendance/hoc-sinh', label: 'Học sinh', icon: 'user' },
    { href: '/bgh/attendance/tiet-hoc', label: 'Tiết học GV', icon: 'book', badge: 'lessons' },
    { href: '/bgh/attendance/don-nghi', label: 'Đơn nghỉ', icon: 'doc', badge: 'leaves' },
    { href: '/bgh/attendance/canh-bao', label: 'Cảnh báo', icon: 'alert', badge: 'alerts' },
    { href: '/bgh/attendance/bao-cao', label: 'Báo cáo', icon: 'stats' },
    { href: '/bgh/attendance/cai-dat', label: 'Cài đặt', icon: 'cog' },
];

function getInitialStaff(): Staff {
    const sess = getSession();
    if (sess?.staff) return sess.staff;
    let name = 'Ban Giám hiệu';
    let role = 'principal';
    let username = 'bgh';
    if (typeof window !== 'undefined') {
        try {
            const raw = localStorage.getItem('user') || localStorage.getItem('gv_user');
            if (raw) {
                const u = JSON.parse(raw);
                if (u.name || u.full_name) name = u.name || u.full_name;
                if (u.username || u.email) username = u.username || u.email;
                if (u.role) role = u.role;
            }
        } catch {}
    }
    const role_label = role === 'vice_principal' ? 'Phó Hiệu trưởng' : (role === 'super_admin' ? 'Quản trị hệ thống' : 'Hiệu trưởng');
    return { id: 1, username, name, role, role_label };
}

export default function AttendanceLayout({ children }: { children: React.ReactNode }) {
    const path = usePathname() || '';
    const [staff, setStaff] = useState<Staff>(getInitialStaff);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [badge, setBadge] = useState({ leaves: 0, alerts: 0, lessons: 0 });
    const [version, setVersion] = useState(0);
    const [toastMsg, setToastMsg] = useState<{ m: string; k: 'ok' | 'err' } | null>(null);
    const tt = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        const sess = getSession();
        if (sess?.staff) {
            setStaff(sess.staff);
        }
    }, []);

    const toast = useCallback((m: string, k: 'ok' | 'err' = 'ok') => {
        setToastMsg({ m, k });
        if (tt.current) clearTimeout(tt.current);
        tt.current = setTimeout(() => setToastMsg(null), 3800);
    }, []);
    const refresh = useCallback(() => setVersion((v) => v + 1), []);

    const loadBadge = useCallback(() => {
        Promise.all([ca<unknown[]>('leaves?status=pending&per=5'), ca<unknown[]>('alerts?filter=high'), ca<{ requests: number }>('lessons?light=1').catch(() => null)])
            .then(([l, a, t]) => setBadge({ leaves: l.counts?.pending ?? 0, alerts: a.counts?.high ?? 0, lessons: (t?.data as { requests?: number } | undefined)?.requests ?? 0 }))
            .catch(() => { /* bỏ qua, trang con sẽ báo lỗi */ });
    }, []);
    useEffect(() => {
        ca<unknown>('meta').then((r) => setMeta(r.data as Meta)).catch(() => { /* trang con sẽ báo lỗi */ });
    }, [staff]);
    useEffect(() => {
        loadBadge();
        const id = setInterval(loadBadge, 90000);
        return () => clearInterval(id);
    }, [staff, loadBadge, version]);

    const canApprove = ['super_admin', 'principal'].includes(staff.role);
    const isActive = (h: string) => (h === '/bgh/attendance' ? path === h : path.startsWith(h));

    return (
        <CaContext.Provider value={{ staff, canApprove, meta, toast, refresh, version }}>
            <div className="ca">
                <div className="ca-hero">
                    <div className="ca-hero-in">
                        <div className="ca-hero-ic"><Ico n="checks" size={26} /></div>
                        <div className="ca-hero-tx">
                            <h1>Chuyên cần học sinh</h1>
                            <p>Điểm danh theo lớp, đơn xin nghỉ, cảnh báo nghỉ nhiều và báo cáo cho toàn trường{meta ? ` · ${meta.classes.length} lớp · ${meta.classes.reduce((a, c) => a + c.students, 0)} học sinh` : ''}</p>
                        </div>
                        <div className="ca-hero-r">
                            <span className="ca-who"><Avatar name={staff.name} tone="teal" /><span><b>{staff.name}</b><small>{staff.role_label}</small></span></span>
                            <Link href="/bgh/attendance/diem-danh" className="ca-btn primary hero"><Ico n="checks" size={16} />Điểm danh hôm nay</Link>
                        </div>
                    </div>
                    <nav className="ca-nav" aria-label="Chuyên cần">
                        {NAV.map((n) => {
                            const b = n.badge ? badge[n.badge as 'leaves' | 'alerts' | 'lessons'] : 0;
                            return (
                                <Link key={n.href} href={n.href} className={isActive(n.href) ? 'on' : ''}>
                                    <Ico n={n.icon} size={16} />{n.label}
                                    {b > 0 && <em>{b}</em>}
                                </Link>
                            );
                        })}
                    </nav>
                </div>
                <main className="ca-main">{children}</main>
                {toastMsg && <div className={`ca-toast ${toastMsg.k}`} role="status"><Ico n={toastMsg.k === 'ok' ? 'check' : 'alert'} size={18} />{toastMsg.m}</div>}
            </div>
        </CaContext.Provider>
    );
}