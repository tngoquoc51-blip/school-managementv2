'use client';
import Link from 'next/link';
import { ReactNode } from 'react';
import { BASE, SubNav } from './_tt';

/** Khung chung của module Tin tức & Sự kiện: ảnh bìa tiêu đề + thanh chức năng con. Mỗi chức năng là một trang riêng trong thư mục này. */
export default function TinTucLayout({ children }: { children: ReactNode }) {
    return (
        <div className="wm tt">
            <header className="tt-hero">
                <div className="tt-hero-top">
                    <div>
                        <h1>📰 Tin tức & Sự kiện</h1>
                        <p>Soạn, hẹn giờ và đăng tin lên website trường; quản lý lịch sự kiện, danh sách học sinh đăng ký và gửi thông báo tới học sinh, giáo viên.</p>
                    </div>
                    <div className="tt-hero-act">
                        <a className="tt-btn-w" href="/tin-tuc" target="_blank" rel="noopener noreferrer">Xem website ↗</a>
                        <Link className="tt-btn-w" href={`${BASE}/soan-bai?kind=event`}>+ Tạo sự kiện</Link>
                        <Link className="tt-btn-w solid" href={`${BASE}/soan-bai`}>+ Soạn tin mới</Link>
                    </div>
                </div>
                <SubNav />
            </header>
            {children}
        </div>
    );
}