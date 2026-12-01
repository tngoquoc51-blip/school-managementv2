'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import '@/modules/accountant/audit/audit.css';
import { auditService, errMsg, isAuthError } from '@/modules/accountant/audit/auditService';
import { DAYS } from '@/modules/accountant/audit/constants';
import type { Filters, Meta, TabProps } from '@/modules/accountant/audit/types';
import { Icon, Skel, UIProvider, useUI } from '@/modules/accountant/audit/ui';
import NotificationCenter, { Notice } from '@/modules/accountant/audit/NotificationCenter';
import OverviewTab from '@/modules/accountant/audit/OverviewTab';
import EventsTab from '@/modules/accountant/audit/EventsTab';
import RiskTab from '@/modules/accountant/audit/RiskTab';
import AlertsTab from '@/modules/accountant/audit/AlertsTab';
import ActorsTab from '@/modules/accountant/audit/ActorsTab';
import IntegrityTab from '@/modules/accountant/audit/IntegrityTab';
import SettingsTab from '@/modules/accountant/audit/SettingsTab';
import EventDrawer from '@/modules/accountant/audit/EventDrawer';

const TABS = [
    { k: 'overview', l: 'Tổng quan', i: 'home' },
    { k: 'events', l: 'Nhật ký', i: 'file' },
    { k: 'risk', l: 'Bất thường', i: 'alert' },
    { k: 'alerts', l: 'Cảnh báo', i: 'bell' },
    { k: 'actors', l: 'Người thực hiện', i: 'users' },
    { k: 'integrity', l: 'Toàn vẹn dữ liệu', i: 'lock' },
    { k: 'settings', l: 'Ngưỡng & truy cập', i: 'gear' },
];

export default function AuditPage() {
    return <UIProvider><Shell /></UIProvider>;
}

function Shell() {
    const { toast } = useUI();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [tab, setTab] = useState('overview');
    const [days, setDays] = useState(365);
    const [tick, setTick] = useState(0);
    const [filter, setFilter] = useState<Filters | undefined>();
    const [uid, setUid] = useState<string | null>(null);
    const [fresh, setFresh] = useState(0);
    const [openAlerts, setOpenAlerts] = useState(0);
    const [issues, setIssues] = useState({ critical: 0, warning: 0, total: 0 });
    const since = useRef<string | null>(null);
    const [authErr, setAuthErr] = useState(false);

    useEffect(() => {
        auditService.meta().then((m) => { setMeta(m); setDays(m.settings.window_days); })
            .catch((e) => {
                if (isAuthError(e)) setAuthErr(true);
                else toast('error', 'Không kết nối được máy chủ', errMsg(e));
            });
    }, []);

    // Thăm dò hoạt động mới theo chu kỳ cấu hình
    const poll = useCallback(async () => {
        try {
            const r = await auditService.live(since.current ?? undefined);
            if (since.current && r.count > 0) {
                setFresh((n) => n + r.count);
                toast(r.critical ? 'warn' : 'info', `${r.count} hoạt động mới`, r.items[0]?.summary);
            }
            if (r.latest_at) since.current = r.latest_at;
        } catch { /* bỏ qua lỗi mạng tạm thời */ }
    }, []);
    useEffect(() => {
        if (!meta) return;
        poll();
        const t = setInterval(poll, Math.max(10, meta.settings.poll_sec) * 1000);
        return () => clearInterval(t);
    }, [meta, poll]);

    // Số liệu cho chuông và huy hiệu tab
    const loadBadges = useCallback(() => {
        auditService.alerts({ status: 'open', per_page: 1 }).then((a) => setOpenAlerts(a.counts.open)).catch(() => {});
        auditService.anomalies({ days }).then((a) => setIssues({ critical: a.totals.critical, warning: a.totals.warning, total: a.issues })).catch(() => {});
    }, [days]);
    useEffect(() => { if (meta) loadBadges(); }, [meta, loadBadges, tick]);

    const refresh = useCallback(() => setTick((t) => t + 1), []);
    const goTab = (t: string, f?: Filters) => { if (t === 'events') setFilter({ ...(f ?? {}) }); setTab(t); };

    if (authErr) return (
        <div className="au-app" style={{ alignItems: 'center', justifyContent: 'center', padding: 48, textAlign: 'center', gap: 14 }}>
            <Icon n="lock" className="" />
            <h3>Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập</h3>
            <p style={{ color: 'var(--muted)' }}>Vui lòng đăng nhập lại bằng tài khoản Kế toán hoặc Ban giám hiệu.</p>
            <a className="au-btn primary" href="/login">Đăng nhập lại</a>
        </div>
    );

    if (!meta) return (
        <div className="au-app" style={{ alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ width: 320, display: 'flex', flexDirection: 'column', gap: 12, padding: 40 }}><Skel h={24} /><Skel h={90} /><Skel h={24} w="60%" /></div>
        </div>
    );

    const badge: Record<string, number> = { events: fresh, risk: issues.total, alerts: openAlerts };
    const notices: Notice[] = [
        openAlerts > 0 && { key: 'alerts', level: 'danger', tab: 'alerts', count: openAlerts, title: `${openAlerts} cảnh báo chưa xử lý`, message: 'Cần tiếp nhận và đóng sau khi xử lý.' },
        issues.critical > 0 && { key: 'crit', level: 'danger', tab: 'risk', count: issues.critical, title: `${issues.critical} dạng bất thường nghiêm trọng`, message: 'Thu vượt hóa đơn hoặc trùng mã giao dịch.' },
        issues.warning > 0 && { key: 'warn', level: 'warn', tab: 'risk', count: issues.warning, title: `${issues.warning} dạng bất thường cần xem`, message: 'Ngoài giờ, phiếu bị hủy, chờ xác nhận quá hạn…' },
        meta.marks.flagged > 0 && { key: 'flag', level: 'warn', tab: 'events', count: Number(meta.marks.flagged), title: `${meta.marks.flagged} hoạt động đang cần theo dõi`, message: 'Do kiểm toán viên đánh dấu.', filter: { mark: 'flagged' } },
        fresh > 0 && { key: 'fresh', level: 'info', tab: 'events', count: fresh, title: `${fresh} hoạt động mới`, message: 'Phát sinh từ lần xem gần nhất.' },
    ].filter(Boolean) as Notice[];

    const props: TabProps = { meta, days, tick, refresh, goTab, openEvent: setUid, filter, fresh, clearFresh: () => setFresh(0) };

    return (
        <div className="au-app">
            <div className="au-bar">
                <nav className="au-nav" aria-label="Chức năng nhật ký hoạt động">
                    {TABS.map((t) => {
                        const n = badge[t.k] ?? 0;
                        return <button key={t.k} className={tab === t.k ? 'on' : ''} onClick={() => goTab(t.k)}><Icon n={t.i} />{t.l}{n > 0 && <span className="cnt">{n}</span>}</button>;
                    })}
                </nav>
                <div className="au-tools">
                    <select className="au-select inline" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Khoảng thời gian">
                        {DAYS.map((d) => <option key={d.v} value={d.v}>{d.l}</option>)}
                    </select>
                    <NotificationCenter items={notices} onPick={(n) => goTab(n.tab, n.filter)} />
                    <button className="au-btn" onClick={() => { refresh(); toast('info', 'Đã làm mới dữ liệu'); }}><Icon n="refresh" />Làm mới</button>
                </div>
            </div>

            <main className="au-content">
                {tab === 'overview' && <OverviewTab {...props} />}
                {tab === 'events' && <EventsTab {...props} />}
                {tab === 'risk' && <RiskTab {...props} />}
                {tab === 'alerts' && <AlertsTab {...props} />}
                {tab === 'actors' && <ActorsTab {...props} />}
                {tab === 'integrity' && <IntegrityTab {...props} />}
                {tab === 'settings' && <SettingsTab {...props} />}
            </main>

            {uid && <EventDrawer uid={uid} meta={meta} onClose={() => setUid(null)} onChanged={refresh} openEvent={setUid} goTab={goTab} />}
        </div>
    );
}