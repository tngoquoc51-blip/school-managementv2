'use client';

import GradesScreen from '@/modules/teacher/grades/GradesScreen';

// Cổng Chủ nhiệm: menu "Nhập điểm bộ môn" (/homeroom/grades). Dùng chung màn hình với Cổng Giảng dạy;
// khung giao diện đã do app/homeroom/layout.tsx cung cấp.
export default function HomeroomGradesPage() {
    return <GradesScreen />;
}