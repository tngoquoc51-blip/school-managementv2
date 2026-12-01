'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import '@/modules/accountant/assets/assets.css';
import { api } from '@/modules/accountant/assets/api';
import AssetsTab from '@/modules/accountant/assets/AssetsTab';
import CatalogTab from '@/modules/accountant/assets/CatalogTab';
import DepreciationTab from '@/modules/accountant/assets/DepreciationTab';
import LogsTab from '@/modules/accountant/assets/LogsTab';
import MaintenanceTab from '@/modules/accountant/assets/MaintenanceTab';
import OverviewTab from '@/modules/accountant/assets/OverviewTab';
import ProcurementTab from '@/modules/accountant/assets/ProcurementTab';
import StocktakeTab from '@/modules/accountant/assets/StocktakeTab';
import SuppliesTab from '@/modules/accountant/assets/SuppliesTab';
import type { Alert, Meta, TabId } from '@/modules/accountant/assets/types';
import { ErrorBox, Icon, IconName, UiProvider, useUi } from '@/modules/accountant/assets/ui';

const TABS: { id: TabId; label: string; icon: IconName }[] = [
    { id: 'overview', label: 'Tổng quan', icon: 'chart' },
    { id: 'assets', label: 'Sổ tài sản', icon: 'box' },
    { id: 'supplies', label: 'Vật tư & kho', icon: 'layers' },
    { id: 'maintenance', label: 'Bảo trì & sửa chữa', icon: 'wrench' },
    { id: 'depreciation', label: 'Khấu hao', icon: 'trend' },
    { id: 'stocktake', label: 'Kiểm kê', icon: 'clipboard' },
    { id: 'procurement', label: 'Mua sắm & thanh lý', icon: 'cart' },
    { id: 'catalog', label: 'Danh mục', icon: 'tag' },
    { id: 'logs', label: 'Nhật ký', icon: 'clock' },
];

export default function AssetsPage() {
    return (
        <UiProvider>
            <Workspace />
        </UiProvider>
    );
}

function Workspace() {
    const { toast } = useUi();
    const [tab, setTab] = useState<TabId>('overview');
    const [preset, setPreset] = useState<Record<string, any> | undefined>();
    const [version, setVersion] = useState(0);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [metaErr, setMetaErr] = useState<string | null>(null);
    const [alerts, setAlerts] = useState<Alert[]>([]);
    const [bell, setBell] = useState(false);
    const bellRef = useRef<HTMLDivElement>(null);
    const welcomed = useRef(false);

    const loadMeta = useCallback(() => {
        api.get<Meta>('meta').then((m) => { setMeta(m); setMetaErr(null); }).catch((e) => setMetaErr(e.message));
    }, []);
    const loadAlerts = useCallback(() => {
        api.get<Alert[]>('alerts').then((a) => {
            setAlerts(a);
            if (!welcomed.current) {
                welcomed.current = true;
                const high = a.filter((x) => x.level === 'high');
                if (high.length) toast('warn', `${high.length} việc cần xử lý gấp`, high[0].title);
            }
        }).catch(() => undefined);
    }, [toast]);

    useEffect(() => { loadMeta(); }, [loadMeta]);
    useEffect(() => { loadAlerts(); }, [loadAlerts, version]);
    useEffect(() => {
        const t = setInterval(loadAlerts, 120000);
        return () => clearInterval(t);
    }, [loadAlerts]);
    useEffect(() => {
        const h = (e: MouseEvent) => bellRef.current && !bellRef.current.contains(e.target as Node) && setBell(false);
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);

    const go = useCallback((t: TabId, opts?: Record<string, any>) => { setPreset(opts); setTab(t); setBell(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);
    const bump = useCallback(() => setVersion((v) => v + 1), []);
    const badge = (id: TabId) => (id === 'maintenance' ? alerts.filter((a) => a.tab === 'maintenance' && a.level === 'high').length : id === 'supplies' ? alerts.filter((a) => a.tab === 'supplies').length : 0);

    const props = meta ? { meta, go, reloadMeta: loadMeta, bump, version, preset } : null;

    return (
        <div className="as-root">
            <section className="as-hero">
                <div>
                    <h1><Icon name="box" size={26} />Tài sản & Vật tư</h1>
                    <p>Quản lý tài sản cố định, công cụ dụng cụ, vật tư và kho của nhà trường: từ mua sắm, cấp phát, bảo trì đến khấu hao, kiểm kê, thanh lý.</p>
                </div>
                <div className="as-hero-actions">
                    <button className="as-btn as-btn-ghost" onClick={bump}><Icon name="refresh" size={16} />Làm mới</button>
                    <div className="as-bell" ref={bellRef}>
                        <button onClick={() => setBell((b) => !b)} aria-label="Cảnh báo" aria-expanded={bell}><Icon name="bell" />{alerts.length > 0 && <b>{alerts.length}</b>}</button>
                        {bell && (
                            <div className="as-alerts">
                                <header><span>Cảnh báo hệ thống</span><span className="as-muted">{alerts.length}</span></header>
                                {alerts.length === 0 ? <div className="as-alert-empty">Không có cảnh báo nào.</div> : alerts.map((a, i) => (
                                    <button key={i} className={`as-alert ${a.level}`} onClick={() => go(a.tab as TabId)}>
                                        <span className="as-ai"><Icon name={a.level === 'high' ? 'alert' : a.level === 'medium' ? 'clock' : 'info'} size={16} /></span>
                                        <span><b>{a.title}</b><small>{a.detail}</small></span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <nav className="as-tabs" aria-label="Chức năng">
                {TABS.map((t) => (
                    <button key={t.id} className={`as-tab ${tab === t.id ? 'on' : ''}`} onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
                        <Icon name={t.icon} size={17} />{t.label}{badge(t.id) > 0 && <i>{badge(t.id)}</i>}
                    </button>
                ))}
            </nav>

            <main className="as-main" key={tab}>
                {metaErr ? <ErrorBox msg={metaErr} retry={loadMeta} /> : !props ? <div className="as-card"><div className="as-skel">{[0, 1, 2, 3].map((i) => <div key={i} />)}</div></div> : (
                    <>
                        {tab === 'overview' && <OverviewTab {...props} />}
                        {tab === 'assets' && <AssetsTab {...props} />}
                        {tab === 'supplies' && <SuppliesTab {...props} />}
                        {tab === 'maintenance' && <MaintenanceTab {...props} />}
                        {tab === 'depreciation' && <DepreciationTab {...props} />}
                        {tab === 'stocktake' && <StocktakeTab {...props} />}
                        {tab === 'procurement' && <ProcurementTab {...props} />}
                        {tab === 'catalog' && <CatalogTab {...props} />}
                        {tab === 'logs' && <LogsTab {...props} />}
                    </>
                )}
            </main>
        </div>
    );
}