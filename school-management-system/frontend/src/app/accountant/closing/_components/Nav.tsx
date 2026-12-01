'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';

const ITEMS: [string, string][] = [['/accountant/closing', 'Tổng quan'], ['/accountant/closing/dieu-chinh', 'Bút toán điều chỉnh'], ['/accountant/closing/nhat-ky', 'Nhật ký khóa sổ'], ['/accountant/closing/cai-dat', 'Cấu hình']];

export function ClosingNav() {
    const path = usePathname() || '';
    return (
        <nav className="cs-nav" aria-label="Khóa sổ kế toán">
            {ITEMS.map(([href, label]) => {
                const on = href === '/accountant/closing' ? path === href || /\/closing\/\d{4}-\d{2}/.test(path) : path.startsWith(href);
                return <Link key={href} href={href} className={on ? 'on' : ''}>{label}</Link>;
            })}
        </nav>
    );
}

export function Crumb({ items }: { items: (string | [string, string])[] }) {
    return (
        <nav className="pd-crumb" aria-label="Đường dẫn">
            {items.map((it, i) => (
                <React.Fragment key={i}>{i > 0 && <i>›</i>}{Array.isArray(it) ? <Link href={it[1]}>{it[0]}</Link> : i === items.length - 1 ? <b>{it}</b> : <span>{it}</span>}</React.Fragment>
            ))}
        </nav>
    );
}