'use client';

import { useEffect, useState } from 'react';
import '../../admin/settings/settings.css';
import '../../admin/reports/reports.css';
import './teacher-reports.css';
import { Btn, ConfirmProvider, Icon, Skeleton, ToastProvider, useToast } from '../../admin/settings/ui';
import { errMsg, Filters, trApi } from './api';
import Overview from './Overview';
import Results from './Results';
import Attendance from './Attendance';
import Homework from './Homework';
import Plans from './Plans';
import Documents from './Documents';

const TABS = [
    { id: 'overview', label: 'Tổng quan', icon: 'dashboard', desc: 'Chỉ số chuyên môn, cảnh báo và lịch dạy hôm nay' },
    { id: 'results', label: 'Kết quả học tập', icon: 'award', desc: 'Điểm số, phổ điểm, xếp loại và bảng điểm từng lớp', exp: 'summary' },
    { id: 'attendance', label: 'Chuyên cần', icon: 'calendar', desc: 'Điểm danh theo tiết, học sinh vắng nhiều' },
    { id: 'homework', label: 'Bài tập & chấm bài', icon: 'clipboard', desc: 'Tiến độ nộp bài, bài chưa chấm' },
    { id: 'plans', label: 'Giáo án', icon: 'file', desc: 'Trạng thái giáo án đã nộp và kết quả duyệt' },
    { id: 'documents', label: 'Báo cáo chuyên môn', icon: 'send', desc: 'Soạn, nộp và duyệt báo cáo định kỳ' },
] as const;

function Inner() {
    const [tab, setTab] = useState('overview');
    const [focus, setFocus] = useState<any>(null);
    const [meta, setMeta] = useState<any>(null);
    const [metaErr, setMetaErr] = useState<string | null>(null);
    const [f, setF] = useState<Filters>({});
    const [tick, setTick] = useState(0);
    const [theme, setTheme] = useState<'light' | 'dark'>('light');
    const toast = useToast();

    const loadMeta = (p: any = {}) => trApi.meta(p).then((m) => {
        setMeta(m); setMetaErr(null);
        setF((s) => ({ ...s, year: String(m.year), semester: String(m.semester), teacher_id: m.teacher ? String(m.teacher.id) : '' }));
    }).catch((e) => setMetaErr(errMsg(e)));

    useEffect(() => {
        const read = () => { const h = window.location.hash.replace('#', ''); if (TABS.some((t) => t.id === h)) setTab(h); };
        read(); window.addEventListener('hashchange', read);
        try { if (localStorage.getItem('st-theme') === 'dark') setTheme('dark'); } catch {}
        loadMeta();
        return () => window.removeEventListener('hashchange', read);
    }, []);

    const go = (id: string, extra?: any) => { setFocus(extra ? { ...extra, n: Date.now() } : null); setTab(id); history.replaceState(null, '', `#${id}`); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    const toggleTheme = () => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); try { localStorage.setItem('st-theme', t); } catch {} };
    const cur = TABS.find((t) => t.id === tab) || TABS[0];
    const t = meta?.teacher;
    const needsTeacher = !['documents'].includes(tab) && meta && !t;

    return (
        <div className="st-root" data-theme={theme}>
            <div className="st-top">
                <div className="st-head" style={{ padding: 0 }}>
                    <div><div className="st-crumb">Giáo viên › Báo cáo chuyên môn</div><h1>Báo cáo chuyên môn</h1><p>{cur.desc}</p></div>
                </div>
                <button className="st-btn rp-noprint" onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />{theme === 'dark' ? 'Sáng' : 'Tối'}</button>
            </div>

            {metaErr && <div className="st-alert bad"><Icon name="alert" /><div><b>Không tải được dữ liệu báo cáo.</b> {metaErr}<br />Trong thư mục backend chạy <code>php artisan optimize:clear</code> rồi <code>php artisan route:list --path=teacher-report</code> để kiểm tra route.</div></div>}
            {!meta && !metaErr && <Skeleton rows={3} />}

            {meta && (
                <>
                    <div className="tr-hero rp-noprint">
                        <div className="av">{(t?.name || '?').trim().split(' ').pop()?.[0] || '?'}</div>
                        <div className="grow">
                            <h2>{t ? t.name : 'Chưa chọn giáo viên'}</h2>
                            <p>{t ? `Mã ${t.code} · Bộ môn ${t.subject || '—'} · ${meta.classes.length} lớp-môn được phân công` : 'Tài khoản chưa liên kết hồ sơ giáo viên.'}</p>
                        </div>
                        {meta.can_review && meta.teachers.length > 0 && (
                            <select value={f.teacher_id || ''} onChange={(e) => { const id = e.target.value; setF((s) => ({ ...s, teacher_id: id })); setMeta((m: any) => ({ ...m, teacher: m.teachers.find((x: any) => String(x.id) === id) || m.teacher })); setTick((x) => x + 1); }}>
                                {meta.teachers.map((x: any) => <option key={x.id} value={x.id}>{x.name} — {x.subject}</option>)}
                            </select>
                        )}
                        <select value={f.year || ''} onChange={(e) => { setF((s) => ({ ...s, year: e.target.value })); setTick((x) => x + 1); }}>
                            {meta.years.map((y: any) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? ' (hiện hành)' : ''}</option>)}
                        </select>
                        <select value={f.semester || '1'} onChange={(e) => setF((s) => ({ ...s, semester: e.target.value }))}><option value="1">Học kỳ 1</option><option value="2">Học kỳ 2</option></select>
                        <Btn icon="refresh" onClick={() => setTick((x) => x + 1)}>Làm mới</Btn>
                        {'exp' in cur && <Btn icon="download" onClick={async () => { try { await trApi.download(cur.exp, f); toast('ok', 'Đã tạo file CSV'); } catch (e) { toast('err', 'Không xuất được', errMsg(e)); } }}>Xuất tổng hợp</Btn>}
                        <Btn icon="file" onClick={() => window.print()}>In</Btn>
                    </div>

                    <div className="st-tabs" role="tablist">
                        {TABS.map((x) => (
                            <button key={x.id} role="tab" className={`st-tab ${tab === x.id ? 'on' : ''}`} onClick={() => go(x.id)}>
                                <span className="ic"><Icon name={x.icon} size={14} /></span>{x.label}
                            </button>
                        ))}
                    </div>

                    <main className="st-main">
                        <div className="st-body">
                            {needsTeacher ? <div className="st-alert bad"><Icon name="alert" /> Tài khoản chưa liên kết hồ sơ giáo viên (bảng <code>sm_teacher_users</code>) nên chưa có số liệu giảng dạy.</div> : (() => {
                                const p = { f, meta, tick, go, focus };
                                switch (tab) {
                                    case 'results': return <Results key={`r${focus?.n}`} {...p} />;
                                    case 'attendance': return <Attendance key={`a${focus?.n}`} {...p} />;
                                    case 'homework': return <Homework key={`h${focus?.n}`} {...p} />;
                                    case 'plans': return <Plans {...p} />;
                                    case 'documents': return <Documents {...p} />;
                                    default: return <Overview {...p} />;
                                }
                            })()}
                        </div>
                    </main>
                </>
            )}
        </div>
    );
}

export default function TeacherReportsPage() {
    return <ToastProvider><ConfirmProvider><Inner /></ConfirmProvider></ToastProvider>;
}