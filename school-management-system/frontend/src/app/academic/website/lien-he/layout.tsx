'use client';
import { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { SubNav } from './_lh';

/** Trang chính /academic/website/lien-he dùng giao diện mới (tự có tiêu đề + tab); các trang con cũ giữ khung cũ. */
export default function LienHeLayout({ children }: { children: ReactNode }) {
    const path = usePathname();
    if (path === '/academic/website/lien-he') return <>{children}</>;
    return (
        <div className="wm lh">
            <div className="lh-top">
                <div><h1>Liên hệ & Hỗ trợ</h1><p>Tiếp nhận, phân công và trả lời tin nhắn từ phụ huynh, học sinh gửi qua website.</p></div>
            </div>
            <SubNav />
            {children}
        </div>
    );
}