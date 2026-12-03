'use client';
// Lịch học – Cổng Học sinh  (/student/schedule)
import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import './_sl/sl.css';
import { ErrorBox, Ico, Loading, Meta, NoteRow, Prefs, SlContext, SlCtx, longDate, sl, useLoad, useNow, useToast } from './_sl/lib';
import { SlotDrawer } from './_sl/drawer';
import { LeaveModal, NoteModal, ReportModal, SettingsModal } from './_sl/forms';
import { TabToday } from './_sl/tab-today';
import { TabWeek } from './_sl/tab-week';
import { TabMonth } from './_sl/tab-month';
import { TabSubjects } from './_sl/tab-subjects';
import { TabHomework } from './_sl/tab-homework';
import { TabExams } from './_sl/tab-exams';
import { TabAttendance } from './_sl/tab-attendance';
import { TabNotes } from './_sl/tab-notes';
import { TabReports } from './_sl/tab-reports';

const TABS = [
    { id: 'homnay', t: 'Hôm nay', i: 'home' }, { id: 'tuan', t: 'Lịch tuần', i: 'cal' }, { id: 'thang', t: 'Lịch tháng', i: 'grid' }, { id: 'mon', t: 'Môn học', i: 'book' },
    { id: 'baitap', t: 'Bài tập', i: 'clip' }, { id: 'thi', t: 'Kiểm tra', i: 'file' }, { id: 'chuyencan', t: 'Chuyên cần', i: 'check' }, { id: 'ghichu', t: 'Ghi chú', i: 'edit' }, { id: 'baosai', t: 'Báo sai lịch', i: 'flag' },
];
const VIEW_TAB: Record<string, string> = { today: 'homnay', week: 'tuan', month: 'thang', subjects: 'mon' };

function Schedule() {
    const router = useRouter(); const path = usePathname(); const sp = useSearchParams(); const { toast, node } = useToast();
    const [tick, setTick] = useState(0); const bump = useCallback(() => setTick((n) => n + 1), []);
    const M = useLoad<Meta>(() => sl<Meta>('meta'), [tick]); const meta = M.data;
    const [prefs, setPrefs] = useState<Prefs | null>(null); useEffect(() => { if (meta) setPrefs(meta.prefs); }, [meta]);
    const [slot, setSlot] = useState<{ date: string; period: number } | null>(null); const [leave, setLeave] = useState(false); const [settings, setSettings] = useState(false);
    const [note, setNote] = useState<{ open: boolean; init: Partial<NoteRow> | null }>({ open: false, init: null }); const [rep, setRep] = useState<{ open: boolean; init: { weekday?: number; period?: number } | null }>({ open: false, init: null });
    const reqTab = sp.get('tab'); const tab = TABS.some((t) => t.id === reqTab) ? (reqTab as string) : prefs ? VIEW_TAB[prefs.default_view] || 'homnay' : 'homnay';
    const go = useCallback((t: string, extra: Record<string, string> = {}) => { router.replace(`${path}?${new URLSearchParams({ tab: t, ...extra }).toString()}`, { scroll: false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }, [router, path]);
    // làm mới tự động mỗi 2 phút khi đang xem trang
    useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible' && !slot && !leave && !note.open && !rep.open && !settings) bump(); }, 120000); return () => clearInterval(t); }, [bump, slot, leave, note.open, rep.open, settings]);
    // nhắc trước giờ học
    const notified = useRef<Set<string>>(new Set()); const clock = useNow(30000);
    const T = useLoad<{ next: { date: string; period: number; start: string; subject: string; room: string | null } | null; current: unknown }>(() => sl('today'), [tick]);
    useEffect(() => {
        const n = T.data?.next; if (!n || !prefs || !prefs.remind_min || n.date !== meta?.today) return; const key = `${n.date}-${n.period}`; if (notified.current.has(key)) return;
        const [h, m] = n.start.split(':').map(Number); const d = new Date(); const diff = (h * 60 + m) - (d.getHours() * 60 + d.getMinutes());
        if (diff >= 0 && diff <= prefs.remind_min) { notified.current.add(key); const msg = `Sắp vào tiết ${n.period}: ${n.subject} lúc ${n.start}${n.room ? ` · phòng ${n.room}` : ''}`; toast(msg); try { if ('Notification' in window && Notification.permission === 'granted') new Notification('Sắp đến giờ học', { body: msg }); } catch { /* ignore */ } }
    }, [clock, T.data, prefs, meta, toast]);

    const ctx = useMemo<SlCtx | null>(() => (meta && prefs ? { meta, prefs, setPrefs, toast, openSlot: setSlot, go, tick, bump, openLeave: () => setLeave(true), openNote: (n) => setNote({ open: true, init: n || null }), openReport: (w) => setRep({ open: true, init: w || null }) } : null), [meta, prefs, toast, go, tick, bump]);
    if (M.err && !meta) return <div className="sl"><ErrorBox msg={M.err} retry={() => M.reload()} /></div>;
    if (!meta || !ctx) return <div className="sl"><Loading rows={6} /></div>;
    const c = meta.class; const h = new Date().getHours(); const hello = h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    const last = meta.student.name.trim().split(/\s+/).slice(-1)[0];
    return (
        <SlContext.Provider value={ctx}>
            <div className="sl">
                <header className="sl-hero">
                    <div className="l"><span className="sl-hero-ic"><Ico n="cal" s={26} /></span>
                        <div><small>{longDate(meta.today)}</small><h1>{hello}, {last}</h1><p>{c ? `Lớp ${c.name}${c.room ? ` · Phòng ${c.room}` : ''}${c.homeroom ? ` · GVCN ${c.homeroom}` : ''} · Năm học ${meta.year.label}` : 'Bạn chưa được xếp lớp – liên hệ Giáo vụ'}</p></div></div>
                    <div className="r">
                        <button type="button" className="sl-btn hero" onClick={() => setNote({ open: true, init: { note_date: meta.today } })}><Ico n="plus" s={15} />Ghi chú</button>
                        <button type="button" className="sl-btn hero" onClick={() => setLeave(true)}><Ico n="send" s={15} />Xin nghỉ học</button>
                        <button type="button" className="sl-btn hero" onClick={() => { bump(); toast('Đã làm mới dữ liệu.'); }} aria-label="Làm mới"><Ico n="refresh" s={15} /></button>
                        <button type="button" className="sl-btn hero" onClick={() => setSettings(true)} aria-label="Tùy chọn hiển thị"><Ico n="gear" s={15} /></button>
                    </div>
                </header>
                <nav className="sl-tabs" role="tablist" aria-label="Các mục lịch học">
                    {TABS.map((t) => <button type="button" role="tab" aria-selected={tab === t.id} key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}><Ico n={t.i} s={16} />{t.t}</button>)}
                </nav>
                <main>
                    {tab === 'homnay' && <TabToday />}{tab === 'tuan' && <TabWeek />}{tab === 'thang' && <TabMonth />}{tab === 'mon' && <TabSubjects />}{tab === 'baitap' && <TabHomework />}
                    {tab === 'thi' && <TabExams />}{tab === 'chuyencan' && <TabAttendance />}{tab === 'ghichu' && <TabNotes />}{tab === 'baosai' && <TabReports />}
                </main>
                <SlotDrawer at={slot} onClose={() => setSlot(null)} />
                <LeaveModal open={leave} onClose={() => setLeave(false)} />
                <NoteModal open={note.open} init={note.init} onClose={() => setNote({ open: false, init: null })} />
                <ReportModal open={rep.open} init={rep.init} onClose={() => setRep({ open: false, init: null })} />
                <SettingsModal open={settings} onClose={() => setSettings(false)} />
                {node}
            </div>
        </SlContext.Provider>
    );
}
export default function SchedulePage() { return <Suspense fallback={<div className="sl"><Loading rows={6} /></div>}><Schedule /></Suspense>; }