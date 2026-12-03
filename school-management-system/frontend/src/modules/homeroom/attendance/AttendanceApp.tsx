'use client';

import { useCallback, useEffect, useState } from 'react';
import a from './attendance.module.css';
import { Empty, Spinner } from '../students/ui';
import { NotifyProvider, useNotify } from '../students/notify';
import { attApi, errStatus, errText } from './api';
import { addDays, parse, ymd } from './format';
import { Ico, type IconName } from './ui';
import type { Overview, StudentStat } from './types';
import TodayTab from './tabs/TodayTab';
import MonthTab from './tabs/MonthTab';
import StudentsTab from './tabs/StudentsTab';
import LeavesTab from './tabs/LeavesTab';
import AlertsTab from './tabs/AlertsTab';
import CasesTab from './tabs/CasesTab';
import ToolsTab from './tabs/ToolsTab';
import StudentDrawer from './components/StudentDrawer';
import { CaseDialog, ContactDialog, LockDialog } from './components/dialogs';

type TabKey = 'today' | 'month' | 'students' | 'leaves' | 'alerts' | 'cases' | 'tools';

function Inner() {
    const n = useNotify();
    const todayLocal = ymd(new Date());
    const [date, setDate] = useState(todayLocal);
    const [tab, setTab] = useState<TabKey>('today');
    const [ov, setOv] = useState<Overview | null>(null);
    const [err, setErr] = useState<{ status?: number; text: string } | null>(null);
    const [alerts, setAlerts] = useState(0);
    const [version, setVersion] = useState(0);
    const [drawer, setDrawer] = useState<number | null>(null);
    const [lock, setLock] = useState<'lock' | 'reopen' | null>(null);
    const [students, setStudents] = useState<{ id: number; name: string; code: string }[]>([]);
    const [caseFor, setCaseFor] = useState<{ studentId: number; suggest: { title: string; reason_type: string } } | null>(null);
    const [contactFor, setContactFor] = useState<number | null>(null);
    const [newCase, setNewCase] = useState(0);

    const loadOv = useCallback(async () => {
        try {
            const [o, al] = await Promise.all([attApi.overview(date), attApi.alerts().catch(() => ({ count: 0 }))]);
            setOv(o); setAlerts((al as any).count || 0); setErr(null);
        } catch (e) {
            setErr({ status: errStatus(e), text: errText(e) });
        }
    }, [date]);
    useEffect(() => { setOv((p) => (p && p.date === date ? p : null)); loadOv(); }, [date, loadOv]);

    /* danh sách học sinh cho các hộp thoại */
    useEffect(() => {
        attApi.students().then((r) => setStudents(r.data.map((s) => ({ id: s.id, name: s.name, code: s.code })))).catch(() => undefined);
    }, []);

    const bump = useCallback(() => { setVersion((v) => v + 1); loadOv(); }, [loadOv]);
    const onStudents = useCallback((s: StudentStat[]) => setStudents(s.map((x) => ({ id: x.id, name: x.name, code: x.code }))), []);

    const go = (d: string) => { setDate(d); setTab('today'); };
    const dow = ov?.dow || ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][parse(date).getDay()];
    const prettyDate = parse(date).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

    if (err && !ov) {
        return (
            <div className={a.root}>
                <Empty icon="alert" title={err.status === 404 ? 'Bạn chưa là giáo viên chủ nhiệm' : err.status === 503 ? 'Cần cập nhật cơ sở dữ liệu' : 'Không tải được dữ liệu'} text={err.text}
                       action={<button type="button" className={a.btnPrimary} onClick={loadOv}>Thử lại</button>} />
            </div>
        );
    }
    if (!ov) return <div className={a.root}><Spinner label="Đang tải điểm danh lớp…" /></div>;

    const tabs: { k: TabKey; label: string; icon: IconName; badge?: number }[] = [
        { k: 'today', label: 'Điểm danh', icon: 'checkAll' },
        { k: 'month', label: 'Lịch tháng', icon: 'calendar' },
        { k: 'students', label: 'Theo học sinh', icon: 'users' },
        { k: 'leaves', label: 'Đơn xin nghỉ', icon: 'leave', badge: ov.pending_leaves },
        { k: 'alerts', label: 'Cảnh báo', icon: 'bell', badge: alerts },
        { k: 'cases', label: 'Hồ sơ theo dõi', icon: 'archive', badge: ov.open_cases },
        { k: 'tools', label: 'Báo cáo & cài đặt', icon: 'gear' },
    ];

    return (
        <div className={a.root}>
            <header className={a.hero}>
                <div>
                    <div className={a.eyebrow}>Giáo viên chủ nhiệm · Năm học {ov.year}</div>
                    <h1>Điểm danh lớp {ov.class.name}</h1>
                    <div className={a.heroSub}>
                        <span className={a.pill}><Ico name="users" size={13} /> Sĩ số {ov.total}</span>
                        {ov.class.room && <span className={a.pill}>Phòng {ov.class.room}</span>}
                        {ov.year_rate != null && <span className={a.pill}><Ico name="trend" size={13} /> Chuyên cần cả năm {ov.year_rate}%</span>}
                        {ov.locked ? <span className={`${a.pill} ${a.pillLock}`}><Ico name="lock" size={13} /> Ngày này đã chốt sổ</span>
                            : <span className={`${a.pill} ${a.pillOpen}`}><Ico name="unlock" size={13} /> Chưa chốt sổ</span>}
                    </div>
                </div>
                <div className={a.heroActs}>
                    <button type="button" className={a.heroBtn} onClick={() => { bump(); n.info('Đã làm mới dữ liệu.'); }}><Ico name="refresh" size={16} /> Làm mới</button>
                    <button type="button" className={a.heroBtn} onClick={() => setTab('tools')}><Ico name="download" size={16} /> Xuất sổ</button>
                    {ov.locked
                        ? <button type="button" className={a.heroBtn} onClick={() => setLock('reopen')}><Ico name="unlock" size={16} /> Mở khóa</button>
                        : <button type="button" className={a.heroBtn} disabled={ov.is_future || ov.summary.unmarked > 0} onClick={() => setLock('lock')} title={ov.summary.unmarked ? 'Cần điểm danh đủ học sinh' : ''}><Ico name="lock" size={16} /> Chốt sổ</button>}
                </div>
            </header>

            <div className={a.dateBar}>
                <div className={a.dateNav}>
                    <button type="button" className={a.iconBtn} onClick={() => setDate(addDays(date, -1))} aria-label="Ngày trước"><Ico name="chevL" /></button>
                    <input type="date" className={a.dateInput} value={date} max={ymd(new Date(Date.now() + 86400000 * 30))} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Chọn ngày" />
                    <button type="button" className={a.iconBtn} onClick={() => setDate(addDays(date, 1))} aria-label="Ngày sau"><Ico name="chevR" /></button>
                </div>
                <div className={a.dateTitle}><b>{dow}, {prettyDate}</b><span className={a.dim} style={{ fontSize: 12 }}>{date === todayLocal ? 'Hôm nay' : ov.is_future ? 'Ngày sắp tới' : 'Ngày đã qua'}</span></div>
                <span className={a.spacer} />
                {date !== todayLocal && <button type="button" className={a.chip} onClick={() => setDate(todayLocal)}><Ico name="calendar" size={14} /> Về hôm nay</button>}
                {ov.pending_leaves > 0 && <button type="button" className={a.chip} onClick={() => setTab('leaves')} style={{ borderColor: '#fcd34d', color: '#b45309' }}><Ico name="leave" size={14} /> {ov.pending_leaves} đơn chờ duyệt</button>}
                {alerts > 0 && <button type="button" className={a.chip} onClick={() => setTab('alerts')} style={{ borderColor: '#fecaca', color: '#b91c1c' }}><Ico name="bell" size={14} /> {alerts} cảnh báo</button>}
            </div>

            <nav className={a.tabs} aria-label="Chức năng điểm danh lớp">
                {tabs.map((t) => (
                    <button key={t.k} type="button" className={`${a.tab} ${tab === t.k ? a.tabOn : ''}`} onClick={() => setTab(t.k)} aria-current={tab === t.k}>
                        <Ico name={t.icon} size={16} /> {t.label}{!!t.badge && <span className={a.tabCount}>{t.badge}</span>}
                    </button>
                ))}
            </nav>

            {tab === 'today' && <TodayTab date={date} ov={ov} reloadOv={bump} onOpenStudent={setDrawer} onLock={setLock} />}
            {tab === 'month' && <MonthTab date={date} today={todayLocal} onPick={go} />}
            {tab === 'students' && <StudentsTab version={version} onOpen={setDrawer} onData={onStudents} />}
            {tab === 'leaves' && <LeavesTab version={version} onChanged={bump} onOpen={setDrawer} />}
            {tab === 'alerts' && <AlertsTab version={version} onOpen={setDrawer} onPickDate={go} onCase={(id, sg) => setCaseFor({ studentId: id, suggest: sg })} onContact={setContactFor} />}
            {tab === 'cases' && <CasesTab version={version} students={students} onChanged={bump} onOpen={setDrawer} openNew={newCase} />}
            {tab === 'tools' && <ToolsTab today={todayLocal} version={version} onSaved={bump} />}

            {drawer !== null && <StudentDrawer id={drawer} students={students} onClose={() => setDrawer(null)} onChanged={bump} />}
            {lock && <LockDialog mode={lock} date={date} onClose={() => setLock(null)} onDone={bump} />}
            {caseFor && <CaseDialog students={students} studentId={caseFor.studentId} suggest={caseFor.suggest} onClose={() => setCaseFor(null)} onSaved={() => { bump(); setTab('cases'); }} />}
            {contactFor !== null && <ContactDialog student={{ id: contactFor, name: students.find((s) => s.id === contactFor)?.name || 'Học sinh' }} onClose={() => setContactFor(null)} onSaved={bump} />}
        </div>
    );
}

export default function AttendanceApp() {
    return (
        <NotifyProvider>
            <Inner />
        </NotifyProvider>
    );
}