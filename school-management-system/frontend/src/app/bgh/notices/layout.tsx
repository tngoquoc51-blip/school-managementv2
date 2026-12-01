'use client';

import './notices.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ALLOWED_ROLES, Avatar, Btn, Ico, Meta, NtContext, Staff, clearSession, getSession, login, nt, saveSession } from './_nt';

const NAV = [
    { href: '/bgh/notices', label: 'Tổng quan', icon: 'home' },
    { href: '/bgh/notices/soan', label: 'Soạn thông báo', icon: 'pen' },
    { href: '/bgh/notices/danh-sach', label: 'Danh sách', icon: 'list' },
    { href: '/bgh/notices/phe-duyet', label: 'Phê duyệt', icon: 'checks', badge: true },
    { href: '/bgh/notices/thong-ke', label: 'Thống kê', icon: 'stats' },
    { href: '/bgh/notices/mau', label: 'Mẫu thông báo', icon: 'tpl' },
    { href: '/bgh/notices/cai-dat', label: 'Cài đặt', icon: 'cog' },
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

export default function NoticesLayout({ children }: { children: React.ReactNode }) {
    const path = usePathname() || '';
    const [staff, setStaff] = useState<Staff>(getInitialStaff);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [badge, setBadge] = useState(0);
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
        nt<unknown[]>('?status=pending&per=5').then((r) => setBadge(r.counts?.pending ?? 0)).catch(() => { /* bỏ qua */ });
    }, []);
    useEffect(() => {
        nt<unknown>('meta').then((r) => setMeta(r.data as Meta)).catch(() => { /* trang con sẽ báo lỗi */ });
    }, [staff]);
    useEffect(() => {
        loadBadge();
        const id = setInterval(loadBadge, 60000);
        return () => clearInterval(id);
    }, [staff, loadBadge, version]);

    const canApprove = ['super_admin', 'principal'].includes(staff.role);
    const isActive = (h: string) => (h === '/bgh/notices' ? path === h : path.startsWith(h));

    return (
        <NtContext.Provider value={{ staff, canApprove, meta, toast, refresh, version }}>
            <div className="nt">
                <div className="nt-hero">
                    <div className="nt-hero-in">
                        <div className="nt-hero-ic"><Ico n="mega" size={26} /></div>
                        <div className="nt-hero-tx">
                            <h1>Thông báo nhà trường</h1>
                            <p>Soạn, duyệt và gửi thông báo tới giáo viên, học sinh, phụ huynh · theo dõi ai đã đọc</p>
                        </div>
                        <div className="nt-hero-r">
                            <span className="nt-who"><Avatar name={staff.name} tone="violet" /><span><b>{staff.name}</b><small>{staff.role_label}</small></span></span>
                            <Link href="/bgh/notices/soan" className="nt-btn primary hero"><Ico n="plus" size={16} />Soạn thông báo</Link>
                        </div>
                    </div>
                    <nav className="nt-nav" aria-label="Thông báo">
                        {NAV.map((n) => (
                            <Link key={n.href} href={n.href} className={isActive(n.href) ? 'on' : ''}>
                                <Ico n={n.icon} size={16} />{n.label}
                                {n.badge && badge > 0 && <em>{badge}</em>}
                            </Link>
                        ))}
                    </nav>
                </div>
                <main className="nt-main">{children}</main>
                {toastMsg && <div className={`nt-toast ${toastMsg.k}`} role="status"><Ico n={toastMsg.k === 'ok' ? 'check' : 'alert'} size={18} />{toastMsg.m}</div>}
            </div>
        </NtContext.Provider>
    );
}