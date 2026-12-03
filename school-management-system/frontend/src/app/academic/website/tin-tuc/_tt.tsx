'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { api } from '@/app/academic/_lib/api';
import '@/app/academic/website/website.css';
import './tin-tuc.css';

/* Phần dùng chung của module Tin tức & Sự kiện. */
export const BASE = '/academic/website/tin-tuc';
export const NH = 'website/news-hub';

export const STATE: Record<string, { t: string; c: string }> = {
    published: { t: 'Đang hiển thị', c: 'ok' },
    scheduled: { t: 'Hẹn giờ đăng', c: 'sch' },
    draft: { t: 'Bản nháp', c: 'dr' },
    trash: { t: 'Thùng rác', c: 'tr' },
};
export const REG: Record<string, string> = { registered: 'Đã đăng ký', attended: 'Đã tham dự', cancelled: 'Đã hủy' };
const ACT: Record<string, string> = {
    create: 'Tạo bài viết', update: 'Chỉnh sửa bài', publish: 'Đăng bài', unpublish: 'Ẩn bài', schedule: 'Hẹn giờ đăng', feature: 'Đặt nổi bật', unfeature: 'Bỏ nổi bật',
    duplicate: 'Nhân bản', trash: 'Chuyển thùng rác', restore: 'Khôi phục', purge: 'Xóa vĩnh viễn', revert: 'Khôi phục phiên bản', notify: 'Gửi thông báo', reg_add: 'Thêm người tham gia', settings: 'Đổi cài đặt',
};
export const actLabel = (a: string) => (a.startsWith('bulk_') ? `Hàng loạt: ${ACT[a.slice(5)] ?? a.slice(5)}` : ACT[a] ?? a);

export const StatePill = ({ s }: { s: string }) => <span className={`tt-pill ${STATE[s]?.c ?? 'tr'}`}>{STATE[s]?.t ?? s}</span>;

/** "5 phút trước", "3 giờ trước"... */
export function ago(s?: string | null): string {
    if (!s) return '';
    const t = new Date(s.replace(' ', 'T')).getTime();
    if (isNaN(t)) return s;
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 0) return new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    if (m < 1) return 'vừa xong';
    if (m < 60) return `${m} phút trước`;
    if (m < 1440) return `${Math.floor(m / 60)} giờ trước`;
    if (m < 43200) return `${Math.floor(m / 1440)} ngày trước`;
    return new Date(t).toLocaleDateString('vi-VN');
}
export const dmy = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
export const hm = (s?: string | null) => (s ? s.slice(11, 16) : '');
/** 'YYYY-MM-DD HH:MM:SS' → 'YYYY-MM-DDTHH:MM' cho ô datetime-local. */
export const toInput = (s?: string | null) => (s ? s.replace(' ', 'T').slice(0, 16) : '');
export const nowInput = (addMin = 0) => { const d = new Date(Date.now() + addMin * 60000 - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
export const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
export const paras = (s: string) => s.replace(/\\n/g, '\n').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);

export function Thumb({ row, big }: { row: { cover?: string | null; tone?: string; kind?: string }; big?: boolean }) {
    const st: any = row.cover ? { backgroundImage: `url(${row.cover})` } : undefined;
    return <span className={`${big ? 'cv' : 'tt-thumb'} ${row.cover ? '' : `tt-tone-${row.tone || 'a'}`}`} style={st}>{!row.cover && !big ? (row.kind === 'event' ? 'SỰ KIỆN' : 'TIN') : null}</span>;
}

const TABS = [
    { href: BASE, t: 'Tổng quan', exact: true },
    { href: `${BASE}/bai-viet`, t: 'Bài viết', key: 'posts' },
    { href: `${BASE}/su-kien`, t: 'Sự kiện & Đăng ký', key: 'events' },
    { href: `${BASE}/nhat-ky`, t: 'Nhật ký' },
    { href: `${BASE}/cai-dat`, t: 'Cài đặt' },
];

export function SubNav() {
    const path = usePathname() || '';
    const [b, setB] = useState<Record<string, number>>({});
    useEffect(() => {
        api<any>(`${NH}/overview`).then((d) => setB({ posts: (d?.counts?.draft ?? 0) + (d?.counts?.scheduled ?? 0), events: d?.soon?.length ?? 0 })).catch(() => {});
    }, [path]);
    return (
        <nav className="tt-tabs" aria-label="Chức năng của Tin tức và Sự kiện">
            {TABS.map((x) => {
                const on = x.exact ? path === x.href : path === x.href || path.startsWith(x.href + '/');
                const n = x.key ? b[x.key] : 0;
                return <Link key={x.href} href={x.href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{x.t}{n > 0 && <em>{n}</em>}</Link>;
            })}
        </nav>
    );
}

export function Empty({ children }: { children: ReactNode }) { return <div className="wm-state">{children}</div>; }

export function Progress({ n, max }: { n: number; max?: number | null }) {
    const pct = max ? Math.min(100, Math.round((n / max) * 100)) : 0;
    return <div className={`tt-prog ${max && n >= max ? 'full' : ''}`} aria-label={`${n}${max ? ` / ${max}` : ''} đăng ký`}><i style={{ width: `${max ? pct : Math.min(100, n)}%` }} /></div>;
}