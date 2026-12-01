'use client';

import '@/app/bgh/rewards/rewards.css';
import './progress.css';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { errMsg, getToken, trackApi } from '@/modules/homeroom/progress/service';
import type { Meta, Sem, View, ViewProps } from '@/modules/homeroom/progress/types';
import { SEMS } from '@/modules/homeroom/progress/util';
import { Icon, Skeleton, UIProvider } from '@/app/bgh/rewards/ui';
import Overview from './views/Overview';
import Gradebook from './views/Gradebook';
import Subjects from './views/Subjects';
import Alerts from './views/Alerts';
import Integrity from './views/Integrity';
import Logs from './views/Logs';
import StudentDrawer from './StudentDrawer';

const TAB: Record<View, { i: string; l: string; t: string }> = {
    overview: { i: 'home', l: 'Tổng quan', t: 'Tổng quan học lực lớp' },
    gradebook: { i: 'list', l: 'Bảng điểm lớp', t: 'Bảng điểm và xếp loại học sinh' },
    subjects: { i: 'flag', l: 'Phân tích môn', t: 'Phân tích kết quả từng môn' },
    alerts: { i: 'alert', l: 'Cảnh báo & hỗ trợ', t: 'Cảnh báo sớm và kế hoạch hỗ trợ' },
    integrity: { i: 'check', l: 'Kiểm tra dữ liệu', t: 'Kiểm tra tính toàn vẹn của dữ liệu điểm' },
    logs: { i: 'log', l: 'Nhật ký', t: 'Nhật ký thao tác' },
};
const TABS: View[] = ['overview', 'gradebook', 'subjects', 'alerts', 'integrity', 'logs'];

function Shell() {
    const router = useRouter();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [err, setErr] = useState('');
    const [yearId, setYearId] = useState<number | undefined>();
    const [classId, setClassId] = useState(0);
    const [sem, setSem] = useState<Sem | ''>('');
    const [view, setView] = useState<View>('overview');
    const [rev, setRev] = useState(0);
    const [student, setStudent] = useState<number | null>(null);

    useEffect(() => {
        if (!getToken()) { router.replace('/login'); return; }
        setErr('');
        trackApi.meta(yearId).then((m) => {
            setMeta(m);
            setClassId((c) => (c && m.classes.some((x) => x.id === c) ? c : (m.classes.find((x) => x.is_mine) ?? m.classes[0])?.id ?? 0));
            setSem((s) => s || (String(m.default_semester) as Sem));
        }).catch((e) => {
            if (e?.response?.status === 401) router.replace('/login'); else setErr(errMsg(e));
        });
    }, [yearId, router]);

    const changed = useCallback(() => setRev((r) => r + 1), []);
    const wrap = (c: React.ReactNode) => <div className="rw"><div className="rw-main"><main className="rw-content">{c}</main></div></div>;
    if (err) return wrap(<div className="rw-err"><Icon n="alert" />{err}</div>);
    if (!meta || !sem) return wrap(<Skeleton h={300} />);

    const cls = meta.classes.find((c) => c.id === classId);
    const props: ViewProps = { meta, classId, sem, rev, isMine: !!cls?.is_mine && meta.me.can_write, openStudent: setStudent, go: setView, changed };

    return (
        <div className="rw">
            <div className="rw-main">
                <header className="rw-top">
                    <div>
                        <h1>{TAB[view].t}</h1>
                        <div className="hint">{cls ? <>Lớp {cls.name}{cls.homeroom_name ? ` · GVCN ${cls.homeroom_name}` : ''} · </> : null}Năm học {meta.year.label}</div>
                    </div>
                    <span className="spacer" />
                    <div className="pt-ctl">
                        {meta.classes.length > 0 && (
                            <select value={classId} onChange={(e) => setClassId(Number(e.target.value))} aria-label="Chọn lớp">
                                {meta.classes.map((c) => <option key={c.id} value={c.id}>Lớp {c.name}{c.is_mine ? ' (chủ nhiệm)' : ''}</option>)}
                            </select>
                        )}
                        {meta.years.length > 1 && (
                            <select value={yearId ?? meta.year.id} onChange={(e) => { setYearId(Number(e.target.value)); setClassId(0); setSem(''); }} aria-label="Năm học">
                                {meta.years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
                            </select>
                        )}
                        {view !== 'integrity' && view !== 'logs' && (
                            <div className="seg">{SEMS.map((s) => <button key={s.k} className={sem === s.k ? 'on' : ''} onClick={() => setSem(s.k)}>{s.l}</button>)}</div>
                        )}
                        <button className="icon-btn" onClick={changed} title="Tải lại" aria-label="Tải lại"><Icon n="refresh" /></button>
                    </div>
                </header>

                <nav className="rw-tabs" aria-label="Chức năng theo dõi học lực">
                    {TABS.map((k) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)} aria-current={view === k ? 'page' : undefined}><Icon n={TAB[k].i} s={17} />{TAB[k].l}</button>)}
                </nav>

                <main className="rw-content">
                    {!classId ? (
                        <div className="rw-err"><Icon n="info" />Tài khoản của bạn chưa được phân công chủ nhiệm lớp nào trong năm học này.</div>
                    ) : (
                        <>
                            {view === 'overview' && <Overview {...props} />}
                            {view === 'gradebook' && <Gradebook {...props} />}
                            {view === 'subjects' && <Subjects {...props} />}
                            {view === 'alerts' && <Alerts {...props} />}
                            {view === 'integrity' && <Integrity {...props} />}
                            {view === 'logs' && <Logs {...props} />}
                        </>
                    )}
                </main>
            </div>
            {student && <StudentDrawer id={student} meta={meta} sem={sem} yearId={meta.year.id} onClose={() => setStudent(null)} changed={changed} />}
        </div>
    );
}

export default function ProgressApp() {
    return (
        <UIProvider>
            <Shell />
        </UIProvider>
    );
}