'use client';

import '@/app/teacher/lesson-notes/lesson-notes.css';
import BghLessonNotes from './_components/BghLessonNotes';

/** Trang Ban giám hiệu: /bgh/lesson-notes – xem và duyệt giáo án toàn trường. */
export default function BghLessonNotesPage() {
    return <div className="gn"><BghLessonNotes /></div>;
}