'use client';
// Khung chung của module Phiếu chi (/accountant/payments/*): tiêu đề, thanh điều hướng, năm học, thông báo nổi.
import '../../teacher/attendance/attendance.css';
import './pv.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Badges, Btn, Ico, Meta, PvContext, PvCtx, TaContext, longDate, todayStr, vc } from './_pv';

const B = '/accountant/payments';
const NAV = [
    { href: B, label: 'Tổng quan', icon: 'home' },
    { href: `${B}/danh-sach`, label: 'Phiếu chi', icon: 'doc' },
    { href: `${B}/can-duyet`, label: 'Cần duyệt & chi', icon: 'clock', badge: 'todo' },
    { href: `${B}/hoan-tra`, label: 'Hoàn trả học phí', icon: 'coin', badge: 'refundables' },
    { href: `${B}/doi-tuong`, label: 'Đối tượng nhận', icon: 'school' },
    { href: `${B}/danh-muc`, label: 'Danh mục chi', icon: 'tpl' },
    { href: `${B}/ngan-sach`, label: 'Ngân sách', icon: 'shield', badge: 'overdue' },
    { href: `${B}/so-chi`, label: 'Sổ chi', icon: 'archive' },
    { href: `${B}/bao-cao`, label: 'Báo cáo', icon: 'stats' },
    { href: `${B}/cai-dat`, label: 'Cài đặt', icon: 'cog' },
];
const SETTINGS = { lock_days: 7, good_rate: 95, warn_rate: 85, alert_absent: 3 };

export default function PaymentsLayout({ children }: { children: React.ReactNode }) {
    const path = usePathname() || '';
    const [ready, setReady] = useState(false); const [expired, setExpired] = useState(false);
    const [meta, setMeta] = useState<Meta | null>(null); const [yearId, setYearId] = useState(0); const [version, setVersion] = useState(0);
    const [badges, setBadges] = useState<Badges>({ pending: 0, approved: 0, drafts: 0, overdue: 0, refundables: 0 }); const [err, setErr] = useState('');
    const [toastMsg, setToastMsg] = useState<{ m: string; k: 'ok' | 'err' } | null>(null); const tt = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => { setReady(true); const f = () => setExpired(true); window.addEventListener('ta-auth', f); return () => window.removeEventListener('ta-auth', f); }, []);
    const toast = useCallback((m: string, k: 'ok' | 'err' = 'ok') => { setToastMsg({ m, k }); if (tt.current) clearTimeout(tt.current); tt.current = setTimeout(() => setToastMsg(null), 5200); }, []);
    const refresh = useCallback(() => setVersion((v) => v + 1), []);

    useEffect(() => {
        if (!ready || expired) return;
        vc<Meta>(yearId ? `meta?year_id=${yearId}` : 'meta').then((m) => { setMeta(m); if (!yearId) setYearId(m.year_id); setErr(''); }).catch((e: Error) => setErr(e.message));
    }, [ready, expired, yearId]);
    useEffect(() => {
        if (!ready || expired || !meta) return;
        const load = () => vc<Badges>('badges').then(setBadges).catch(() => { /* trang con sẽ báo lỗi */ });
        load(); const t = setInterval(load, 60000); return () => clearInterval(t); // thông báo tự cập nhật mỗi phút
    }, [ready, expired, meta, version]);

    if (!ready) return <div className="ta pv ta-boot"><div className="ta-spin" /></div>;
    if (expired) {
        return (
            <div className="ta pv"><div className="ta-gate"><div className="ta-gate-c"><div className="ta-gate-ic"><Ico n="lock" size={26} /></div>
                <h2>Phiên đăng nhập đã hết hạn</h2><p>Vui lòng đăng nhập lại bằng tài khoản kế toán.</p><Btn tone="primary" onClick={() => { window.location.href = '/login'; }}>Đăng nhập lại</Btn></div></div></div>
        );
    }
    const isActive = (h: string) => path === h || (h !== B && path.startsWith(h + '/'));
    const badge = (k?: string) => (k === 'todo' ? badges.pending + badges.approved : k === 'refundables' ? badges.refundables : k === 'overdue' ? badges.overdue : 0);

    return (
        <TaContext.Provider value={{ staff: { name: meta?.me.name || 'Kế toán', role: 'accountant' }, settings: SETTINGS, toast, refresh, version }}>
            <PvContext.Provider value={(meta && yearId ? { meta, yearId, setYearId, badges } : null) as unknown as PvCtx}>
                <div className="ta pv">
                    <div className="ta-hero">
                        <div className="ta-hero-in">
                            <div className="ta-hero-ic"><Ico n="coin" size={26} /></div>
                            <div className="ta-hero-tx"><h1>Phiếu chi</h1><p>Lập – duyệt – chi tiền, ngân sách và sổ chi của nhà trường · {longDate(todayStr())}</p></div>
                            <div className="ta-hero-r">
                                {meta && <label className="pv-year"><Ico n="cal" size={15} /><select value={yearId} onChange={(e) => setYearId(Number(e.target.value))} aria-label="Năm học">{meta.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}</option>)}</select></label>}
                                <Link href={`${B}/tao-moi`} className="ta-btn primary hero"><Ico n="doc" size={16} />Lập phiếu chi</Link>
                            </div>
                        </div>
                        <nav className="ta-nav" aria-label="Phiếu chi">
                            {NAV.map((n) => <Link key={n.href} href={n.href} className={isActive(n.href) ? 'on' : ''}><Ico n={n.icon} size={16} />{n.label}{badge(n.badge) > 0 && <em>{badge(n.badge)}</em>}</Link>)}
                        </nav>
                    </div>
                    <main className="ta-main">{err ? <div className="ta-err"><Ico n="alert" size={20} /><div><b>Không tải được dữ liệu</b><p>{err}</p></div><button className="ta-btn sm" onClick={() => setYearId(0)}>Thử lại</button></div> : meta && yearId ? children : <div className="ta-loading"><div className="ta-spin" />Đang tải…</div>}</main>
                    {toastMsg && <div className={`ta-toast ${toastMsg.k}`} role="status"><Ico n={toastMsg.k === 'ok' ? 'check' : 'alert'} size={18} />{toastMsg.m}</div>}
                </div>
            </PvContext.Provider>
        </TaContext.Provider>
    );
}