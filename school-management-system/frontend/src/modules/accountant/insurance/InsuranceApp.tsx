'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import './insurance.css';
import { bApi, errMsg } from './api';
import { BhProvider, Preset, TabId } from './ctx';
import { Empty, Icon, Skeleton, UIProvider, useUI } from './ui';
import OverviewTab from './OverviewTab';
import CampaignsTab from './CampaignsTab';
import EnrollmentsTab from './EnrollmentsTab';
import PaymentsTab from './PaymentsTab';
import SubmissionsTab from './SubmissionsTab';
import CardsTab from './CardsTab';
import SettingsTab from './SettingsTab';
import LogsTab from './LogsTab';
import { RemindModal } from './Modals';
import type { Campaign, ClassRow, Meta, Stats } from './types';

const TABS: { id: TabId; label: string; icon: string }[] = [
    { id: 'overview', label: 'Tổng quan', icon: 'grid' },
    { id: 'campaigns', label: 'Đợt tham gia', icon: 'shield' },
    { id: 'enrollments', label: 'Hồ sơ học sinh', icon: 'users' },
    { id: 'payments', label: 'Thu tiền', icon: 'wallet' },
    { id: 'submissions', label: 'Nộp BHXH', icon: 'send' },
    { id: 'cards', label: 'Thẻ BHYT', icon: 'card' },
    { id: 'settings', label: 'Cấu hình', icon: 'settings' },
    { id: 'logs', label: 'Nhật ký', icon: 'list' },
];
const NEEDS_CAMPAIGN: TabId[] = ['overview', 'enrollments', 'payments', 'submissions', 'cards', 'logs'];

function App() {
    const { toast } = useUI();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [campaignId, setCampaignId] = useState(0);
    const [classes, setClasses] = useState<ClassRow[]>([]);
    const [tab, setTab] = useState<TabId>('overview');
    const [tick, setTick] = useState(0);
    const [preset, setPreset] = useState<Preset | null>(null);
    const [remind, setRemind] = useState(false);
    const [fail, setFail] = useState('');
    const [pills, setPills] = useState<Stats | null>(null);

    const refresh = useCallback(() => setTick((t) => t + 1), []);

    const reloadCampaigns = useCallback(async () => {
        const list = await bApi.campaigns();
        setCampaigns(list);
        setCampaignId((cur) => (cur && list.some((c) => c.id === cur) ? cur : (list.find((c) => c.status === 'open') || list[0])?.id || 0));
    }, []);
    const reloadMeta = useCallback(async () => { setMeta(await bApi.meta()); }, []);

    useEffect(() => {
        (async () => {
            try { const m = await bApi.meta(); setMeta(m); await reloadCampaigns(); }
            catch (e) { setFail(errMsg(e)); toast('error', 'Không kết nối được máy chủ', errMsg(e)); }
        })();
    }, [reloadCampaigns, toast]);

    const campaign = useMemo(() => campaigns.find((c) => c.id === campaignId) || null, [campaigns, campaignId]);

    useEffect(() => {
        if (!campaign) { setClasses([]); setPills(null); return; }
        bApi.classes(campaign.id).then(setClasses).catch(() => setClasses([]));
    }, [campaign]);
    useEffect(() => {
        if (!campaign) return;
        bApi.stats(campaign.id).then(setPills).catch(() => setPills(null));
    }, [campaign, tick]);

    const go = useCallback((t: TabId, filters?: Record<string, string | boolean>) => {
        setTab(t);
        if (filters) setPreset({ nonce: Date.now(), filters });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    if (fail) {
        return <div className="bh"><div className="bh-wrap"><div className="bh-card"><div className="bh-callout bad"><Icon n="alert" /><div><b>Không kết nối được API Bảo hiểm y tế.</b> {fail}<br />Kiểm tra: máy chủ Laravel đang chạy, đã chạy file SQL hoặc <span className="bh-code">php artisan migrate</span>, và InsuranceServiceProvider đã được thêm vào bootstrap/providers.php.</div></div></div></div></div>;
    }
    if (!meta) return <div className="bh"><div className="bh-wrap"><div className="bh-card"><Skeleton rows={9} /></div></div></div>;

    const years = meta.years.filter((y) => campaigns.some((c) => c.school_year_id === y.id));
    const yearOptions = years.length ? years : meta.years.filter((y) => y.id === meta.current_year_id);
    const yearCampaigns = campaigns.filter((c) => c.school_year_id === (campaign?.school_year_id ?? meta.current_year_id));

    const pill = (id: TabId) => {
        if (!pills) return 0;
        if (id === 'enrollments') return pills.alerts.pending;
        if (id === 'submissions') return pills.cards.ready;
        if (id === 'cards') return pills.cards.expiring + pills.cards.expired;
        return 0;
    };

    return (
        <BhProvider value={{ meta, campaign, campaigns, classes, tick, refresh, reloadCampaigns, reloadMeta, selectCampaign: setCampaignId, go, preset, canWrite: meta.can_write, openRemind: () => setRemind(true) }}>
            <div className="bh">
                <div className="bh-wrap">
                    <header className="bh-mast">
                        <div>
                            <h1><span className="mk"><Icon n="shield" size={22} /></span>Bảo hiểm y tế học sinh</h1>
                            <p>Theo dõi từ lúc đăng ký, thu tiền, nộp danh sách cho BHXH đến khi học sinh nhận thẻ. Mọi thao tác đều được ghi nhật ký.</p>
                        </div>
                        <div className="bh-pick">
                            <select className="bh-sel" aria-label="Năm học" value={campaign?.school_year_id ?? meta.current_year_id} onChange={(e) => { const y = Number(e.target.value); const c = campaigns.find((x) => x.school_year_id === y); if (c) setCampaignId(c.id); }}>
                                {yearOptions.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}
                            </select>
                            {yearCampaigns.length > 0 && (
                                <select className="bh-sel" aria-label="Đợt tham gia" value={campaignId} onChange={(e) => setCampaignId(Number(e.target.value))}>
                                    {yearCampaigns.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name.length > 34 ? c.name.slice(0, 34) + '…' : c.name}</option>)}
                                </select>
                            )}
                            <button className="bh-btn" onClick={refresh} title="Tải lại số liệu"><Icon n="refresh" /> Làm mới</button>
                        </div>
                    </header>

                    {!meta.can_write && <div className="bh-callout"><Icon n="info" /><div>Tài khoản của bạn có quyền <b>xem</b> và xuất báo cáo. Các thao tác thu tiền, sửa hồ sơ, nộp BHXH dành cho Kế toán.</div></div>}

                    <nav className="bh-tabs" role="tablist" aria-label="Chức năng bảo hiểm y tế">
                        {TABS.map((t) => (
                            <button key={t.id} role="tab" aria-selected={tab === t.id} className="bh-tab" onClick={() => setTab(t.id)}>
                                <Icon n={t.icon} />{t.label}{pill(t.id) > 0 && <span className="bh-pill">{pill(t.id)}</span>}
                            </button>
                        ))}
                    </nav>

                    {!campaign && NEEDS_CAMPAIGN.includes(tab) ? (
                        <div className="bh-card"><Empty icon="shield" title="Chưa có đợt tham gia BHYT" hint="Tạo đợt đầu tiên cho năm học để bắt đầu quản lý hồ sơ, thu tiền và nộp BHXH."
                                                        action={<button className="bh-btn pri" onClick={() => setTab('campaigns')}><Icon n="plus" /> Đi tới Đợt tham gia</button>} /></div>
                    ) : (
                        <>
                            {tab === 'overview' && <OverviewTab />}
                            {tab === 'campaigns' && <CampaignsTab />}
                            {tab === 'enrollments' && <EnrollmentsTab />}
                            {tab === 'payments' && <PaymentsTab />}
                            {tab === 'submissions' && <SubmissionsTab />}
                            {tab === 'cards' && <CardsTab />}
                            {tab === 'settings' && <SettingsTab />}
                            {tab === 'logs' && <LogsTab />}
                        </>
                    )}
                    {remind && <RemindModal onClose={() => setRemind(false)} />}
                </div>
            </div>
        </BhProvider>
    );
}

export default function InsuranceApp() {
    return <UIProvider><App /></UIProvider>;
}