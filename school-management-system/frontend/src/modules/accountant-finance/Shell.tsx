'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { get } from './api';
import { ago, initials } from './format';
import { useSession } from './session';
import type { Notices } from './types';
import { Icon } from './ui';

/** Đổi đường dẫn này nếu trang tổng quan Kế toán của bạn nằm ở địa chỉ khác. */
export const ACCOUNTANT_HOME = '/accountant/dashboard';
export const BASE = '/accountant/student-finance';
export const REFUNDS = '/accountant/refunds';
export const notifyChanged = () => window.dispatchEvent(new Event('fx:changed'));

const NOTE_ICON: Record<string, [string, string, string]> = {
    payment: ['wallet', 'var(--warn-bg)', 'var(--warn)'], dispute: ['chat', 'var(--info-bg)', 'var(--info)'],
    refund: ['refund', 'var(--info-bg)', 'var(--info)'],
    promise: ['clock', 'var(--bad-bg)', 'var(--bad)'], overdue: ['alert', 'var(--bad-bg)', 'var(--bad)'],
};

export default function Shell({ children }: { children: ReactNode }) {
    const { user, logout } = useSession();
    const path = usePathname();
    const router = useRouter();
    const sp = useSearchParams();
    const status = sp.get('status') || '';
    const [open, setOpen] = useState(false);
    const [bell, setBell] = useState(false);
    const [notices, setNotices] = useState<Notices | null>(null);
    const [dark, setDark] = useState(false);
    const popRef = useRef<HTMLDivElement>(null);

    const load = useCallback(() => { get<Notices>('/notifications').then(setNotices).catch(() => undefined); }, []);
    useEffect(() => {
        load();
        const t = setInterval(load, 60000);
        window.addEventListener('fx:changed', load);
        return () => { clearInterval(t); window.removeEventListener('fx:changed', load); };
    }, [load]);

    useEffect(() => {
        try { const v = localStorage.getItem('fx_theme') === 'dark'; setDark(v); } catch { /* bỏ qua */ }
    }, []);
    useEffect(() => {
        const root = document.querySelector('.fx-root') as HTMLElement | null;
        if (root) root.dataset.theme = dark ? 'dark' : 'light';
        try { localStorage.setItem('fx_theme', dark ? 'dark' : 'light'); } catch { /* bỏ qua */ }
    }, [dark]);
    useEffect(() => {
        const h = (e: MouseEvent) => { if (popRef.current && !popRef.current.contains(e.target as Node)) setBell(false); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);
    useEffect(() => setOpen(false), [path, status]);

    const c = notices?.counts;
    const onList = path === BASE;
    const onRefunds = path === REFUNDS;
    const isDetail = path.startsWith(BASE + '/');
    const nav: { label: string; icon: string; status: string; cnt?: number; hot?: boolean }[] = [
        { label: 'Tất cả học sinh', icon: 'users', status: '' },
        { label: 'Nợ quá hạn', icon: 'alert', status: 'overdue', cnt: c?.overdue_students, hot: true },
        { label: 'Còn nợ chưa đến hạn', icon: 'clock', status: 'debt' },
        { label: 'Chờ xác nhận thu', icon: 'wallet', status: 'pending', cnt: c?.pending_payments },
        { label: 'Có lịch hẹn trả', icon: 'note', status: 'promise', cnt: c?.late_promises, hot: true },
        { label: 'Được miễn giảm', icon: 'gift', status: 'waiver' },
        { label: 'Đã đóng đủ', icon: 'check', status: 'paid' },
    ];
    const rnav: typeof nav = [
        { label: 'Tất cả yêu cầu hoàn trả', icon: 'refund', status: '' },
        { label: 'Chờ duyệt', icon: 'clock', status: 'pending', cnt: c?.refunds_pending, hot: true },
        { label: 'Đã duyệt, chờ chi tiền', icon: 'wallet', status: 'approved', cnt: c?.refunds_approved },
        { label: 'Đã chi tiền', icon: 'check', status: 'paid' },
        { label: 'Bị từ chối', icon: 'x', status: 'rejected' },
        { label: 'Đã hủy', icon: 'trash', status: 'cancelled' },
    ];

    return (
        <>
            <aside className={`fx-side ${open ? 'open' : ''}`}>
                <div className="fx-brand">
                    <div className="fx-logo"><Icon name="wallet" size={22} /></div>
                    <div><b>Phòng Kế toán</b><small>Hồ sơ tài chính học sinh</small></div>
                </div>
                <nav className="fx-nav">
                    <a href={ACCOUNTANT_HOME}><Icon name="home" /> Trang Kế toán</a>
                    <div className="fx-nav-title">Danh sách học sinh</div>
                    {nav.map((n) => (
                        <Link key={n.status || 'all'} href={n.status ? `${BASE}?status=${n.status}` : BASE}
                              className={onList && status === n.status ? 'on' : ''}>
                            <Icon name={n.icon} /> {n.label}
                            {!!n.cnt && <span className={`cnt ${n.hot ? 'hot' : ''}`}>{n.cnt}</span>}
                        </Link>
                    ))}
                    <div className="fx-nav-title">Hoàn trả</div>
                    {rnav.map((n) => (
                        <Link key={'r' + (n.status || 'all')} href={n.status ? `${REFUNDS}?status=${n.status}` : REFUNDS}
                              className={onRefunds && status === n.status ? 'on' : ''}>
                            <Icon name={n.icon} /> {n.label}
                            {!!n.cnt && <span className={`cnt ${n.hot ? 'hot' : ''}`}>{n.cnt}</span>}
                        </Link>
                    ))}
                </nav>
                <div className="fx-side-foot">
                    Đăng nhập: <b style={{ color: '#fff' }}>{user.username}</b><br />
                    Quyền: {user.can_write ? 'Thu chi, chỉnh sửa' : 'Chỉ xem'}
                </div>
            </aside>

            <section className="fx-main">
                <header className="fx-top">
                    <button className="fx-iconbtn fx-burger" onClick={() => setOpen(true)} aria-label="Menu"><Icon name="menu" /></button>
                    <div className="fx-crumb">
                        <a href={ACCOUNTANT_HOME}>Kế toán</a> <span>/</span>
                        {onRefunds ? <b>Hoàn trả</b> : isDetail ? (<><Link href={BASE}>Hồ sơ tài chính học sinh</Link><span>/</span><b>Chi tiết</b></>) : <b>Hồ sơ tài chính học sinh</b>}
                    </div>
                    <div className="fx-grow" />
                    <button className="fx-iconbtn" onClick={() => setDark((d) => !d)} title="Đổi giao diện sáng / tối"><Icon name={dark ? 'sun' : 'moon'} /></button>
                    <div style={{ position: 'relative' }} ref={popRef}>
                        <button className="fx-iconbtn" onClick={() => { setBell((b) => !b); load(); }} title="Thông báo"><Icon name="bell" />
                            {!!c?.total && <span className="fx-dot">{c.total > 99 ? '99+' : c.total}</span>}
                        </button>
                        {bell && (
                            <div className="fx-pop">
                                <h4><span>Việc cần xử lý</span><span className="fx-muted fx-small">{c?.total ?? 0} mục</span></h4>
                                <div className="fx-pop-list">
                                    {!notices?.items.length && <div className="fx-empty">Không có việc tồn đọng 🎉</div>}
                                    {notices?.items.map((n) => {
                                        const [ic, bg, col] = NOTE_ICON[n.type] || NOTE_ICON.payment;
                                        return (
                                            <div key={n.key} className="fx-note" onClick={() => { setBell(false); router.push(n.link || `${BASE}/${n.student_id}?tab=${n.tab}`); }}>
                                                <i style={{ background: bg, color: col }}><Icon name={ic} /></i>
                                                <div><b>{n.title}</b><span>{n.desc}</span>{n.at && <span style={{ display: 'block' }}>{ago(n.at)}</span>}</div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="fx-user"><div className="fx-ava">{initials(user.full_name)}</div><span className="fx-strong">{user.full_name}</span></div>
                    <button className="fx-iconbtn" onClick={logout} title="Đăng xuất"><Icon name="logout" /></button>
                </header>
                <main className="fx-content"><div className="fx-wrap">{children}</div></main>
            </section>
        </>
    );
}