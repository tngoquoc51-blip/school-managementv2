'use client';
import './contact.css';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect } from 'react';
import { useHc } from '@/lib/hr-contact';
import { ContactProvider, useHc2 } from './_ctx';
import { GlobalModals } from './_components/Modals';
import { StudentDrawer } from './_components/StudentDrawer';
import { ErrorBox } from './_components/ui';

const NAV: [string, string][] = [['', 'Tổng quan'], ['danh-ba', 'Danh bạ phụ huynh'], ['so-lien-lac', 'Sổ liên lạc'], ['lich-hen', 'Lịch hẹn'], ['tin-nhan', 'Gửi thông báo'], ['bao-cao', 'Báo cáo']];

function Frame({ children }: { children: React.ReactNode }) {
    const path = usePathname() || ''; const { classId, setClassId, q, toasts, openModal } = useHc2();
    const { data: meta, error, reload } = useHc<any>('meta', q);
    useEffect(() => { if (meta && classId === null && meta.context.is_manager) setClassId(meta.context.class?.id ?? null); }, [meta]); // eslint-disable-line
    return (
        <div className="hc">
            <header className="hc-top">
                <div><span className="eyebrow">Giáo viên chủ nhiệm</span><h1>Liên hệ phụ huynh{meta?.context.class ? <small> · Lớp {meta.context.class.name}</small> : null}</h1></div>
                <div className="acts">
                    {meta?.context.is_manager && <select className="hc-in" value={classId ?? ''} onChange={(e) => setClassId(Number(e.target.value))} aria-label="Chọn lớp">{meta.context.classes.map((c: any) => <option key={c.id} value={c.id}>Lớp {c.name}</option>)}</select>}
                    <button className="hc-btn ghost" onClick={() => openModal({ kind: 'appt' })}>+ Hẹn gặp</button><button className="hc-btn" onClick={() => openModal({ kind: 'log' })}>+ Ghi liên hệ</button>
                </div>
            </header>
            <nav className="hc-nav" aria-label="Liên hệ phụ huynh">{NAV.map(([slug, label]) => { const href = '/homeroom/contact' + (slug ? '/' + slug : ''); const on = slug ? path.startsWith(href) : path === href; return <Link key={slug} href={href} className={on ? 'on' : ''}>{label}</Link>; })}</nav>
            {error ? <ErrorBox msg={error} retry={reload} /> : meta ? children : null}
            <GlobalModals /><StudentDrawer />
            <div className="hc-toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`hc-toast ${t.k}`}>{t.t}</div>)}</div>
        </div>
    );
}
export default function ContactLayout({ children }: { children: React.ReactNode }) { return <ContactProvider><Frame>{children}</Frame></ContactProvider>; }