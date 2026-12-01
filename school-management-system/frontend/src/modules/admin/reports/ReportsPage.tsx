'use client';

import { useEffect, useMemo, useState } from 'react';
import '../settings/settings.css';
import './reports.css';
import { Btn, ConfirmProvider, Field, Icon, Modal, Skeleton, ToastProvider, useToast } from '../settings/ui';
import { errMsg, reportApi } from './api';
import FilterBar, { Filters } from './FilterBar';
import Overview from './Overview';
import Students from './Students';
import Academic from './Academic';
import Attendance from './Attendance';
import Finance from './Finance';
import Teachers from './Teachers';
import ExportCenter from './ExportCenter';

const TABS = [
    { id: 'overview', label: 'Tổng quan', icon: 'dashboard', desc: 'Chỉ số chính, cảnh báo và xu hướng toàn trường', show: ['year', 'semester'] },
    { id: 'students', label: 'Học sinh', icon: 'school', desc: 'Sĩ số, giới tính, độ tuổi và danh sách theo lớp', show: ['year', 'grade'] },
    { id: 'academic', label: 'Học tập', icon: 'award', desc: 'Điểm số, xếp loại học lực, hạnh kiểm, tiến độ nhập điểm', show: ['year', 'semester', 'grade', 'class_id', 'subject_id'] },
    { id: 'attendance', label: 'Chuyên cần', icon: 'calendar', desc: 'Tỷ lệ có mặt, vắng, đi muộn theo ngày và theo lớp', show: ['year', 'grade', 'class_id', 'from', 'to'] },
    { id: 'finance', label: 'Tài chính', icon: 'database', desc: 'Học phí phải thu, đã thu, công nợ', show: ['year'] },
    { id: 'teachers', label: 'Giáo viên', icon: 'user', desc: 'Phân công giảng dạy và khối lượng tiết dạy', show: ['year'] },
    { id: 'export', label: 'Xuất & đã lưu', icon: 'download', desc: 'Xuất CSV, bộ lọc đã lưu, lịch sử xuất', show: [] },
] as const;

function SaveFilter({ tab, f, onClose }: { tab: string; f: Filters; onClose: () => void }) {
    const toast = useToast();
    const [name, setName] = useState(''); const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try { await reportApi.saveFilter({ name, report_type: tab, params: f }); toast('ok', 'Đã lưu bộ lọc', name); onClose(); }
        catch (e) { toast('err', 'Không lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title="Lưu bộ lọc báo cáo" onClose={onClose} footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="pri" icon="check" busy={busy} disabled={!name.trim()} onClick={save}>Lưu</Btn></>}>
            <Field label="Tên bộ lọc" hint="Ví dụ: Chuyên cần khối 10 – tháng 11"><input className="st-in" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && name.trim() && save()} /></Field>
        </Modal>
    );
}

function Inner() {
    const [tab, setTab] = useState('overview');
    const [meta, setMeta] = useState<any>(null);
    const [metaErr, setMetaErr] = useState<string | null>(null);
    const [f, setFilters] = useState<Filters>({});
    const [tick, setTick] = useState(0);
    const [saving, setSaving] = useState(false);
    const [theme, setTheme] = useState<'light' | 'dark'>('light');
    const toast = useToast();

    useEffect(() => {
        const read = () => { const h = window.location.hash.replace('#', ''); if (TABS.some((t) => t.id === h)) setTab(h); };
        read(); window.addEventListener('hashchange', read);
        try { if (localStorage.getItem('st-theme') === 'dark') setTheme('dark'); } catch {}
        reportApi.meta().then((m) => { setMeta(m); setFilters({ year: String(m.year), semester: String(m.semester) }); }).catch((e) => setMetaErr(errMsg(e)));
        return () => window.removeEventListener('hashchange', read);
    }, []);

    const go = (id: string) => { setTab(id); history.replaceState(null, '', `#${id}`); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    const set = (p: Partial<Filters>) => setFilters((s) => ({ ...s, ...p }));
    const toggleTheme = () => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); try { localStorage.setItem('st-theme', t); } catch {} };
    const tabs = useMemo(() => TABS.filter((t) => t.id !== 'finance' || !meta || meta.can_finance), [meta]);
    const cur = TABS.find((t) => t.id === tab) || TABS[0];

    const exportMap: Record<string, string> = { students: 'students', academic: 'grades', attendance: 'attendance', finance: 'debts' };
    const doExport = async () => {
        try { await reportApi.download(exportMap[tab], f); toast('ok', 'Đã tạo file CSV'); } catch (e) { toast('err', 'Không xuất được', errMsg(e)); }
    };

    const openSaved = (t: string, p: any) => { setFilters({ ...f, ...p }); go(t); };

    const body = () => {
        const p = { f, meta, tick, go };
        switch (tab) {
            case 'students': return <Students {...p} />;
            case 'academic': return <Academic {...p} />;
            case 'attendance': return <Attendance {...p} />;
            case 'finance': return <Finance {...p} />;
            case 'teachers': return <Teachers {...p} />;
            case 'export': return <ExportCenter {...p} onFilters={openSaved} setF={set} />;
            default: return <Overview {...p} />;
        }
    };

    return (
        <div className="st-root" data-theme={theme}>
            <div className="st-top">
                <div className="st-head" style={{ padding: 0 }}>
                    <div><div className="st-crumb">Quản trị › Báo cáo thống kê</div><h1>Báo cáo thống kê</h1><p>{cur.desc}</p></div>
                </div>
                <button className="st-btn rp-noprint" onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />{theme === 'dark' ? 'Sáng' : 'Tối'}</button>
            </div>

            <div className="st-tabs" role="tablist">
                {tabs.map((t) => (
                    <button key={t.id} role="tab" className={`st-tab ${tab === t.id ? 'on' : ''}`} onClick={() => go(t.id)}>
                        <span className="ic"><Icon name={t.icon} size={14} /></span>{t.label}
                    </button>
                ))}
            </div>

            {metaErr && <div className="st-alert bad"><Icon name="alert" /><div><b>Không tải được dữ liệu báo cáo.</b> {metaErr}<br />Chạy <code>php artisan optimize:clear</code> và <code>php artisan route:list --path=statistics</code> trong thư mục backend để kiểm tra route.</div></div>}
            {!meta && !metaErr && <Skeleton rows={3} />}

            {meta && (
                <main className="st-main">
                    {tab !== 'export' && (
                        <div style={{ marginBottom: 18 }}>
                            <FilterBar f={f} set={set} meta={meta} show={cur.show as any} onRefresh={() => setTick((x) => x + 1)}
                                       actions={<>
                                           <Btn icon="star" onClick={() => setSaving(true)}>Lưu bộ lọc</Btn>
                                           {exportMap[tab] && <Btn icon="download" onClick={doExport}>Xuất CSV</Btn>}
                                           <Btn icon="file" onClick={() => window.print()}>In</Btn>
                                       </>} />
                        </div>
                    )}
                    <div className="st-body">{body()}</div>
                </main>
            )}
            {saving && <SaveFilter tab={tab} f={f} onClose={() => setSaving(false)} />}
        </div>
    );
}

export default function ReportsPage() {
    return <ToastProvider><ConfirmProvider><Inner /></ConfirmProvider></ToastProvider>;
}