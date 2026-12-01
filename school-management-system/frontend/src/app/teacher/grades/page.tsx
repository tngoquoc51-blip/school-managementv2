'use client';

import GradesScreen from '@/modules/teacher/grades/GradesScreen';

// Khung giao diện (sidebar, thanh trên) đã do app/teacher/layout.tsx cung cấp,
// nên không bọc thêm TeacherLayout ở đây nữa (trước đây gây hiện 2 sidebar).
export default function GradesPage() {
    return <GradesScreen />;
}