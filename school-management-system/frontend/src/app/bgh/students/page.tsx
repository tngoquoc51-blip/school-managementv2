'use client';
import './students.css';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, Cls, getToken, Hub } from './_lib/api';
import AlumniTab from './_components/AlumniTab';
import ClassesTab from './_components/ClassesTab';
import StudentsTab from './_components/StudentsTab';

type T = { id: number; m: string; k: 'ok' | 'err'; t?: string };

export default function BghStudentsPage() {
    const [hub, setHub] = useState<Hub | null>(null);
    const [err, setErr] = useState('');
    const [tab, setTab] = useState<'classes' | 'students' | 'alumni'>('classes');
    const [classId, setClassId] = useState<number | null>(null);
    const [toasts, setToasts] = useState<T[]>([]);

    const toast = useCallback((m: string, k: 'ok' | 'err' = 'ok', t?: string) => {
        const id = Date.now() + Math.random();
        setToasts((l) => [...l.slice(-3), { id, m, k, t }]);
        setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), k === 'err' ? 6500 : 4000);
    }, []);

    const reload = useCallback(() => { api<Hub>('meta').then((r) => { setHub(r.data); setErr(''); }).catch((e) => setErr(e.message)); }, []);
    useEffect(() => {
        const token = getToken() || localStorage.getItem('token') || localStorage.getItem('staff_token');
        if (token) reload();
        else setErr('NOLOGIN');
    }, [reload]);

    if (err === 'NOLOGIN') return <div className="sh"><div className="sh-main"><div className="sh-empty">Bạn chưa đăng nhập Ban Giám hiệu. <Link href="/bgh/attendance">Đăng nhập tại đây</Link> rồi quay lại trang này.</div></div></div>;
    if (err && !hub) return <div className="sh"><div className="sh-main"><div className="sh-empty">{err}<br /><br /><button className="sh-btn pri" onClick={reload}>Thử lại</button></div></div></div>;
    if (!hub) return <div className="sh"><div className="sh-main"><div className="sh-empty">Đang tải dữ liệu học sinh…</div></div></div>;

    const k = hub.kpi;
    const openClass = (c: Cls) => { setClassId(c.id); setTab('students'); };

    return (
        <div className="sh">
            <header className="sh-hero">
                <h1>Quản lý học sinh</h1>
                <p>Năm học {hub.year.label} · {hub.classes.filter((c) => !c.reserve).length} lớp chính + {hub.classes.filter((c) => c.reserve).length} lớp dự phòng · mỗi lớp tối đa {hub.rules.cap} học sinh</p>
                <div className="sh-kpis">
                    <div className="sh-kpi"><b>{k.students}</b><span>Học sinh đang học</span></div>
                    <div className="sh-kpi"><b>{k.main_students}/{k.main_capacity}</b><span>Sĩ số lớp chính</span></div>
                    <div className="sh-kpi"><b>{k.reserve_students}</b><span>Ở lớp dự phòng</span></div>
                    <div className="sh-kpi"><b>{k.total_capacity - k.students}</b><span>Chỗ còn trống toàn trường</span></div>
                    <div className="sh-kpi"><b>{k.alumni}</b><span>Đã ra trường</span></div>
                </div>
                <nav className="sh-tabs">
                    <button className={tab === 'classes' ? 'on' : ''} onClick={() => setTab('classes')}>Lớp học</button>
                    <button className={tab === 'students' ? 'on' : ''} onClick={() => setTab('students')}>Danh sách học sinh</button>
                    <button className={tab === 'alumni' ? 'on' : ''} onClick={() => setTab('alumni')}>Đã ra trường</button>
                </nav>
            </header>
            <main className="sh-main">
                {tab === 'classes' && <ClassesTab hub={hub} onOpen={openClass} />}
                {tab === 'students' && <StudentsTab hub={hub} classId={classId} onClearClass={() => setClassId(null)} reload={reload} toast={toast} />}
                {tab === 'alumni' && <AlumniTab hub={hub} reload={reload} toast={toast} />}
            </main>
            <div className="sh-toasts">{toasts.map((t) => <div key={t.id} className={`sh-toast ${t.k === 'err' ? 'err' : ''}`}>{t.t && <b>{t.t}</b>}{t.m}</div>)}</div>
        </div>
    );
}