'use client';

import { useCallback, useEffect, useState } from 'react';
import './grades.css';
import EntryView, { type Sel } from './components/EntryView';
import HistoryView from './components/HistoryView';
import HomeroomView from './components/HomeroomView';
import OverviewView from './components/OverviewView';
import RequestsView, { UnlockModal } from './components/RequestsView';
import StudentDrawer from './components/StudentDrawer';
import { errMsg, gradeApi } from './gradesService';
import type { Meta } from './types';
import { Empty, Ic, Modal, Skeleton, ToastProvider, cx, type IcName } from './ui';

type Tab = 'overview' | 'entry' | 'homeroom' | 'history' | 'requests';

function Screen() {
    const [meta, setMeta] = useState<Meta | null>(null);
    const [err, setErr] = useState('');
    const [tab, setTab] = useState<Tab>('overview');
    const [sem, setSem] = useState(1);
    const [sel, setSel] = useState<Sel | null>(null);
    const [hrClass, setHrClass] = useState<number | null>(null);
    const [student, setStudent] = useState<number | null>(null);
    const [dirty, setDirty] = useState(false);
    const [pendingTab, setPendingTab] = useState<Tab | null>(null);
    const [unlock, setUnlock] = useState<Sel | 'new' | null>(null);
    const [reqKey, setReqKey] = useState(0);

    const loadMeta = useCallback(() => gradeApi.meta().then((m) => { setMeta(m); setSem(m.current_semester); setHrClass((c) => c ?? m.homeroom[0]?.class_id ?? null); }).catch((e) => setErr(errMsg(e))), []);
    useEffect(() => { loadMeta(); }, [loadMeta]);

    const go = (t: Tab) => { if (dirty && tab === 'entry' && t !== 'entry') setPendingTab(t); else setTab(t); };
    const openSheet = (classId: number, subjectId: number, s: number) => { setSel({ class_id: classId, subject_id: subjectId, semester: s }); setTab('entry'); };

    if (err) return <div className="gr"><div className="gr-card"><Empty icon="alert" title="Không tải được trang Nhập điểm" text={err} action={<button className="gr-btn primary" onClick={() => { setErr(''); loadMeta(); }}><Ic n="refresh" s={16} />Thử lại</button>} /></div></div>;
    if (!meta) return <div className="gr"><Skeleton h={96} /><Skeleton h={54} /><Skeleton h={180} n={2} /></div>;

    const tabs: { k: Tab; l: string; i: IcName; hide?: boolean }[] = [
        { k: 'overview', l: 'Tổng quan', i: 'grid' },
        { k: 'entry', l: 'Nhập điểm', i: 'edit' },
        { k: 'homeroom', l: 'Lớp chủ nhiệm', i: 'home', hide: !meta.homeroom.length && !meta.is_admin },
        { k: 'history', l: 'Lịch sử sửa điểm', i: 'history' },
        { k: 'requests', l: 'Yêu cầu mở khóa', i: 'key' },
    ];
    const cur = meta.windows.find((w) => w.semester === sem);

    return (
        <div className="gr">
            <div className="gr-hero">
                <div className="gr-hero-ic"><Ic n="edit" s={26} /></div>
                <div><h1>Nhập điểm</h1><p>{meta.teacher.full_name}{meta.teacher.main_subject ? ` · ${meta.teacher.main_subject}` : ''} · Năm học {meta.school_year.label}</p></div>
                <div className="gr-hero-r">
                    <span className="gr-pill"><Ic n={cur?.open ? 'unlock' : 'lock'} s={14} />HK{sem}: {cur?.open ? 'đang mở nhập điểm' : 'đang khóa'}</span>
                    <span className="gr-pill"><Ic n="book" s={14} />{meta.assignments.length} lớp-môn</span>
                    {meta.homeroom.length > 0 && <span className="gr-pill"><Ic n="home" s={14} />Chủ nhiệm {meta.homeroom.map((h) => h.class_name).join(', ')}</span>}
                </div>
            </div>

            {meta.read_only && <div className="gr-lock view"><Ic n="shield" /><span>Bạn đang xem dữ liệu của giáo viên <b>{meta.teacher.full_name}</b> với quyền quản trị: chỉ xem, không sửa được.</span></div>}

            <nav className="gr-tabs" aria-label="Chức năng nhập điểm">
                {tabs.filter((t) => !t.hide).map((t) => (
                    <button key={t.k} className={cx('gr-tab', tab === t.k && 'on')} onClick={() => go(t.k)} aria-current={tab === t.k}><Ic n={t.i} s={16} />{t.l}{t.k === 'entry' && dirty && <span className="gr-badge">!</span>}</button>
                ))}
            </nav>

            {tab === 'overview' && <OverviewView meta={meta} semester={sem} onSemester={setSem} onOpen={openSheet} onRequests={() => go('requests')} onHomeroom={(id) => { setHrClass(id); setTab('homeroom'); }} />}
            {tab === 'entry' && <EntryView meta={meta} sel={sel} onSel={(s) => { setSel(s); setSem(s.semester); }} onOpenStudent={setStudent} onUnlock={(s) => setUnlock(s)} onDirty={setDirty} onHistory={(s) => { setSel(s); setTab('history'); }} />}
            {tab === 'homeroom' && <HomeroomView meta={meta} classId={hrClass} onClass={setHrClass} onStudent={setStudent} onSheet={openSheet} />}
            {tab === 'history' && <HistoryView meta={meta} sel={sel} onSel={setSel} />}
            {tab === 'requests' && <RequestsView key={reqKey} meta={meta} onNew={() => setUnlock('new')} />}

            {student !== null && <StudentDrawer id={student} onClose={() => setStudent(null)} />}
            {unlock && <UnlockModal meta={meta} preset={unlock === 'new' ? null : unlock} onClose={() => setUnlock(null)} onDone={() => { setUnlock(null); setReqKey((k) => k + 1); setTab('requests'); }} />}
            {pendingTab && (
                <Modal title="Điểm chưa được lưu" icon="alert" onClose={() => setPendingTab(null)}
                       footer={<><button className="gr-btn" onClick={() => setPendingTab(null)}>Ở lại nhập tiếp</button><button className="gr-btn danger" onClick={() => { setDirty(false); setTab(pendingTab); setPendingTab(null); }}>Bỏ thay đổi và rời đi</button></>}>
                    <p style={{ margin: 0 }}>Bạn còn điểm đã sửa nhưng chưa bấm <b>Lưu điểm</b>. Rời khỏi đây, các thay đổi đó sẽ mất.</p>
                </Modal>
            )}
        </div>
    );
}

export default function GradesScreen() {
    return <ToastProvider><Screen /></ToastProvider>;
}