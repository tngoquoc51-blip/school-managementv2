'use client';

import './dashboard.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect } from 'react';
import { DashProvider, useDash } from './_lib/ctx';
import { useDx } from './_lib/api';
import { Bell, Palette, StudentDrawer, TeacherDrawer, Toasts } from './_ui/Chrome';
import { ErrorBox } from './_ui/kit';

const IC: Record<string, string> = {
    '': 'M3 12l9-8 9 8M5 10v10h14V10', 'phe-duyet': 'M9 12l2 2 4-4M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'giao-vien': 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
    'chuyen-mon': 'M4 5a2 2 0 012-2h12v16H6a2 2 0 00-2 2zM8 7h6M8 11h6', lop: 'M3 5h18v14H3zM3 10h18M9 5v14', gvcn: 'M3 9l9-5 9 5-9 5zM7 12v4c0 1.5 2.5 3 5 3s5-1.5 5-3v-4',
    'hoc-sinh': 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5', 'hoc-luc': 'M4 20V10M10 20V4M16 20v-7M22 20H2', 'diem-danh': 'M9 12l2 2 4-4M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2z',
    'hoc-phi': 'M12 3v18M16 7c0-1.5-1.8-2.5-4-2.5S8 5.5 8 7s1.8 2.5 4 2.5S16 11 16 12.5 14.2 15 12 15s-4-1-4-2.5', 'ky-luat': 'M12 3l9 16H3zM12 10v4M12 17v1',
};
const NAV = [
    ['', 'Điều hành'], ['phe-duyet', 'Phê duyệt'], ['giao-vien', 'Giáo viên'], ['chuyen-mon', 'Chuyên môn'], ['lop', 'Lớp học'], ['gvcn', 'GVCN'],
    ['hoc-sinh', 'Học sinh'], ['hoc-luc', 'Học lực'], ['diem-danh', 'Chuyên cần'], ['hoc-phi', 'Học phí'], ['ky-luat', 'Kỷ luật & thi đua'],
];

function Frame({ children }: { children: React.ReactNode }) {
    const path = usePathname() || '';
    const { year, setYear, semester, setSemester, openSearch, q } = useDash();
    const { data: meta, error: metaErr, reload: metaReload } = useDx<any>('meta', q);
    const { data: feed } = useDx<any>('feed', q, { every: 60000 });
    const alerts = (feed?.items || []).find((i: any) => i.key === 'apv_overdue')?.count || 0;

    useEffect(() => { if (meta && year === null) { setYear(meta.context.year); setSemester(meta.context.semester); } }, [meta]); // eslint-disable-line
    useEffect(() => {
        const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); } };
        document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
    }, [openSearch]);

    return (
        <div className="dx dx-bgh">
            <div className="dx-top">
                <div className="dx-top-row">
                    <nav className="dx-nav" aria-label="Chức năng Dashboard Ban giám hiệu">
                        {NAV.map(([slug, label]) => {
                            const href = '/bgh/dashboard' + (slug ? '/' + slug : ''); const on = slug ? path.startsWith(href) : path === href;
                            return <Link key={slug} href={href} className={on ? 'on' : ''}><svg viewBox="0 0 24 24"><path d={IC[slug]} /></svg>{label}{slug === 'phe-duyet' && alerts > 0 && <span className="b">{alerts > 99 ? '99+' : alerts}</span>}</Link>;
                        })}
                    </nav>
                    <div className="dx-tools">
                        <button className="dx-iconbtn" onClick={openSearch} aria-label="Tìm nhanh"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>Tìm nhanh <kbd>Ctrl K</kbd></button>
                        <select className="dx-sel" value={year ?? ''} onChange={(e) => setYear(Number(e.target.value))} aria-label="Năm học">
                            {(meta?.years || []).map((y: any) => <option key={y.id} value={y.id}>Năm {y.label}{y.is_current ? ' (hiện hành)' : ''}{y.is_current ? '' : ` · #${y.id}`}</option>)}
                        </select>
                        <select className="dx-sel" value={semester ?? ''} onChange={(e) => setSemester(Number(e.target.value))} aria-label="Học kỳ"><option value={1}>Học kỳ 1</option><option value={2}>Học kỳ 2</option></select>
                        <Bell />
                    </div>
                </div>
            </div>
            {year === null ? (metaErr ? <ErrorBox msg={metaErr} retry={metaReload} /> : null) : children}
            <Palette /><StudentDrawer /><TeacherDrawer /><Toasts />
        </div>
    );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    return <DashProvider><Frame>{children}</Frame></DashProvider>;
}