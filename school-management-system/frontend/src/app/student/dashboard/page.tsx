'use client';

/**
 * Trang chủ Cổng Học sinh - "Trung tâm học tập của em".
 * Dữ liệu thật của CHÍNH học sinh đăng nhập, lấy từ GET /api/v1/hs/home/dashboard (Modules/StudentDash).
 * Thao tác: xin nghỉ học (API có sẵn), đặt mục tiêu, giả lập điểm, kế hoạch cá nhân, ghi giờ tự học, xem chi tiết từng môn.
 */
import { useState } from 'react';
import '@/modules/student/dash/sd.css';
import { sd } from '@/modules/student/dash/api';
import { AttendanceCard, LeaveModal } from '@/modules/student/dash/AttendanceCard';
import { GoalModal, GoalsCard, SimModal } from '@/modules/student/dash/GoalsCard';
import { Hero, Insights } from '@/modules/student/dash/Hero';
import { HomeworkCard, FeesCard } from '@/modules/student/dash/HomeworkFeesCards';
import { LearningCard, SubjectDrawer } from '@/modules/student/dash/LearningCard';
import { AchievementsCard, NoticesCard } from '@/modules/student/dash/NoticesCard';
import { PlannerCard, StudyCard, StudyModal, TodoModal } from '@/modules/student/dash/PlannerCard';
import { ExamsCard, ScheduleCard } from '@/modules/student/dash/ScheduleCard';
import { ErrorBox, Loading, UiProvider, useFetch } from '@/modules/student/dash/ui';

export default function StudentDashboardPage() {
    return (
        <UiProvider>
            <Home />
        </UiProvider>
    );
}

type Modal = null | 'leave' | 'goal' | 'sim' | 'study' | { todo: any | null };

function Home() {
    const { data: d, loading, err, reload } = useFetch(() => sd.dashboard(), []);
    const [subject, setSubject] = useState<number | null>(null);
    const [modal, setModal] = useState<Modal>(null);

    if (err && !d) return <div className="sd-root"><ErrorBox msg={err} retry={reload} /></div>;
    if (loading && !d) return <div className="sd-root"><div className="sd-card"><Loading rows={8} /></div></div>;
    if (!d) return null;

    const done = () => { setModal(null); reload(); };
    const p = {
        d, reload, openSubject: setSubject, onLeave: () => setModal('leave'), onGoal: () => setModal('goal'), onSim: () => setModal('sim'),
        onTodo: (todo?: any) => setModal({ todo: todo ?? null }), onStudy: () => setModal('study'),
    };
    return (
        <div className="sd-root">
            <Hero {...p} />
            <Insights {...p} />
            <div className="sd-two"><ScheduleCard {...p} /><ExamsCard {...p} /></div>
            <LearningCard {...p} />
            <div className="sd-two"><GoalsCard {...p} /><AttendanceCard {...p} /></div>
            <div className="sd-two"><HomeworkCard {...p} /><FeesCard {...p} /></div>
            <div className="sd-two"><PlannerCard {...p} /><StudyCard {...p} /></div>
            <div className="sd-two"><NoticesCard {...p} /><AchievementsCard {...p} /></div>

            {subject !== null && <SubjectDrawer id={subject} onClose={() => setSubject(null)} />}
            {modal === 'leave' && <LeaveModal onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'goal' && <GoalModal d={d} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'sim' && <SimModal d={d} onClose={() => setModal(null)} />}
            {modal === 'study' && <StudyModal onClose={() => setModal(null)} onSaved={done} />}
            {modal && typeof modal === 'object' && <TodoModal todo={modal.todo} onClose={() => setModal(null)} onSaved={done} />}
        </div>
    );
}