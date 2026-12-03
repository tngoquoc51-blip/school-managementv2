'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { academicContact } from '@/services/academicContact';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Empty, Spinner } from '@/modules/admin/exams/ui';
import OverviewTab from './OverviewTab';
import InboxTab from './InboxTab';
import TemplatesTab from './TemplatesTab';
import ReportTab from './ReportTab';
import SettingsTab from './SettingsTab';
import { NotifyProvider, useNotify } from './ui';
import { errMsg } from './lib';
import type { CtCtx, CtTab } from './lib';

const TABS: { key: CtTab; label: string; icon: string }[] = [
    { key: 'overview', label: 'Tổng quan', icon: 'grid' },
    { key: 'inbox', label: 'Hộp thư', icon: 'list' },
    { key: 'templates', label: 'Mẫu trả lời', icon: 'edit' },
    { key: 'report', label: 'Báo cáo', icon: 'chart' },
    { key: 'settings', label: 'Cài đặt & kiểm tra', icon: 'history' },
];
const POLL_MS = 30000;

/** Liên hệ & Hỗ trợ (Giáo vụ): dữ liệu thật từ sm_contacts / sm_contact_events / sm_contact_templates, tự cập nhật mỗi 30 giây. */
export default function LienHeApp() {
    return <NotifyProvider><Inner /></NotifyProvider>;
}

function Inner() {
    const notify = useNotify();
    const [tab, setTab] = useState<CtTab>('overview');
    const [staff, setStaff] = useState<any[] | null>(null);
    const [directory, setDirectory] = useState<any[]>([]);
    const [err, setErr] = useState('');
    const [tick, setTick] = useState(0);
    const [filter, setFilter] = useState<Record<string, any> | null>(null);
    const [openId, setOpenId] = useState<number | null>(null);
    const [auto, setAuto] = useState(true);
    const [last, setLast] = useState<Date | null>(null);
    const base = useRef<{ total: number; sig: string } | null>(null);
    const bump = useCallback(() => setTick((t) => t + 1), []);

    useEffect(() => {
        setErr('');
        academicContact.staff().then((r) => setStaff(r.data)).catch((e) => setErr(errMsg(e)));
        academicContact.directory().then((r) => setDirectory(r.data)).catch(() => setDirectory([]));
    }, []);

    // Tự động cập nhật: hỏi nhanh số liệu mỗi 30 giây (và khi quay lại tab trình duyệt); có thay đổi thì tải lại danh sách.
    useEffect(() => {
        if (!auto) return;
        const poll = () => {
            if (document.hidden) return;
            academicContact.overview().then((r) => {
                const c = r.data.counts; const sig = JSON.stringify(c);
                setLast(new Date());
                const b = base.current;
                if (b && sig !== b.sig) {
                    if (c.total > b.total) notify('info', `Có ${c.total - b.total} tin nhắn mới`, 'Danh sách đã được cập nhật tự động.');
                    bump();
                }
                base.current = { total: c.total, sig };
            }).catch(() => { /* lần sau thử lại */ });
        };
        poll();
        const t = setInterval(poll, POLL_MS);
        const vis = () => { if (!document.hidden) poll(); };
        document.addEventListener('visibilitychange', vis);
        return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
    }, [auto, bump, notify]);

    const go: CtCtx['go'] = (t, o) => { setFilter(o?.filter ?? null); setOpenId(o?.open ?? null); setTab(t); };

    if (err) return <div className="ex"><div className="ex-card"><Empty icon="alert" title="Không tải được dữ liệu Liên hệ & Hỗ trợ" text={err} action={<button className="ex-btn pri" onClick={() => location.reload()}>Tải lại trang</button>} /></div></div>;
    if (!staff) return <div className="ex"><Spinner /></div>;
    const ctx: CtCtx = { staff, directory, tick, bump, go, filter, openId };

    return (
        <div className="ex">
            <header className="ex-hero">
                <div>
                    <h1>Liên hệ & Hỗ trợ</h1>
                    <p>Tiếp nhận, phân công và trả lời tin nhắn từ phụ huynh, học sinh gửi qua website. Chuyển tin cho giáo viên chủ nhiệm, gắn với học sinh và theo dõi thời hạn phản hồi.</p>
                </div>
                <div className="ex-hero-r">
                    <label className="ex-check" style={{ color: '#fff' }} title="Tự động tải lại dữ liệu mỗi 30 giây"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />Tự cập nhật</label>
                    {auto && last && <small style={{ color: 'rgba(255,255,255,.85)' }}>Lần cuối {last.toLocaleTimeString('vi-VN')}</small>}
                    <button className="ex-btn glass" onClick={bump}><Icon name="history" size={15} />Làm mới</button>
                </div>
            </header>
            <nav className="ex-tabs" role="tablist">{TABS.map((t) => <button key={t.key} role="tab" aria-selected={tab === t.key} className={`ex-tab ${tab === t.key ? 'on' : ''}`} onClick={() => go(t.key)}><Icon name={t.icon} size={16} />{t.label}</button>)}</nav>
            {tab === 'overview' && <OverviewTab ctx={ctx} />}
            {tab === 'inbox' && <InboxTab ctx={ctx} />}
            {tab === 'templates' && <TemplatesTab ctx={ctx} />}
            {tab === 'report' && <ReportTab ctx={ctx} />}
            {tab === 'settings' && <SettingsTab ctx={ctx} />}
        </div>
    );
}