'use client';
import '../../../admin/exams/exams.css';
import './contact.css';
import LienHeApp from '@/modules/academic/contact/LienHeApp';

/** Trang Liên hệ & Hỗ trợ (Giáo vụ) – thay thế giao diện cũ; các trang con cũ (hop-thu, mau-tra-loi…) vẫn truy cập được qua đường dẫn trực tiếp. */
export default function LienHePage() {
    return <LienHeApp />;
}