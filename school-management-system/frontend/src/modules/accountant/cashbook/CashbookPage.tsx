'use client';

import { useCallback, useEffect, useState } from 'react';
import cat from '@/modules/admin/categories/categories.module.css';
import { FeedbackProvider } from '@/modules/admin/categories/components/Feedback';
import { ErrorState } from '@/modules/admin/categories/components/ui';
import s from './cashbook.module.css';
import { cashApi, errorMessage } from './cashApi';
import type { Lookups, Overview, Voucher } from './types';
import CIcon from './components/CIcon';
import VoucherForm from './components/VoucherForm';
import VoucherDrawer from './components/VoucherDrawer';
import OverviewView, { type CashView } from './views/OverviewView';
import LedgerView from './views/LedgerView';
import VouchersView from './views/VouchersView';
import PaymentsView from './views/PaymentsView';
import ShiftsView from './views/ShiftsView';
import ReportsView from './views/ReportsView';
import MastersView from './views/MastersView';
import AuditView from './views/AuditView';

const NAV: { v: CashView; label: string; icon: string }[] = [
    { v: 'overview', label: 'Tổng quan', icon: 'dashboard' },
    { v: 'ledger', label: 'Sổ quỹ', icon: 'book' },
    { v: 'vouchers', label: 'Phiếu thu – chi', icon: 'receipt' },
    { v: 'payments', label: 'Học phí chờ xác nhận', icon: 'wallet' },
    { v: 'shifts', label: 'Ca thu & kiểm kê', icon: 'calc' },
    { v: 'reports', label: 'Báo cáo', icon: 'scale' },
    { v: 'masters', label: 'Danh mục quỹ', icon: 'layers' },
    { v: 'audit', label: 'Nhật ký', icon: 'history' },
];

export default function CashbookPage() {
    return (
        <FeedbackProvider>
            <Inner />
        </FeedbackProvider>
    );
}

function Inner() {
    const [lookups, setLookups] = useState<Lookups | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [view, setView] = useState<CashView>('overview');
    const [key, setKey] = useState(0);
    const [full, setFull] = useState(false);
    const [accountId, setAccountId] = useState<number | undefined>();
    const [status, setStatus] = useState<string | undefined>();
    const [form, setForm] = useState<{ editing: Voucher | null; dir: 'in' | 'out' | 'transfer' } | null>(null);
    const [openId, setOpenId] = useState<number | null>(null);
    const [badges, setBadges] = useState<{ pay: number; vou: number }>({ pay: 0, vou: 0 });

    const loadLookups = useCallback(() => {
        setErr(null);
        cashApi.lookups().then(setLookups).catch((e) => setErr(errorMessage(e)));
    }, []);
    useEffect(() => loadLookups(), [loadLookups]);

    useEffect(() => {
        cashApi.overview().then((o: Overview) => setBadges({ pay: o.pending_payments.count, vou: o.pending_vouchers.count })).catch(() => undefined);
    }, [key]);

    useEffect(() => {
        const onFs = () => { if (!document.fullscreenElement) setFull(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) setFull(false); };
        document.addEventListener('fullscreenchange', onFs);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('keydown', onKey); };
    }, []);
    const toggleFull = () => {
        const next = !full;
        setFull(next);
        try {
            if (next) void document.documentElement.requestFullscreen?.();
            else if (document.fullscreenElement) void document.exitFullscreen();
        } catch { /* bỏ qua */ }
    };

    const refresh = () => setKey((k) => k + 1);
    const changed = () => { refresh(); loadLookups(); };
    const go = (v: CashView, o?: { accountId?: number; status?: string }) => { setAccountId(o?.accountId); setStatus(o?.status); setView(v); };
    const newVoucher = (dir: 'in' | 'out' | 'transfer' = 'in') => setForm({ editing: null, dir });

    if (err) return <ErrorState message={err} onRetry={loadLookups} />;
    if (!lookups) return <div className={s.empty}>Đang tải sổ quỹ…</div>;

    const badge = (v: CashView) => (v === 'payments' ? badges.pay : v === 'vouchers' ? badges.vou : 0);

    return (
        <div className={`${cat.root} ${s.shell} ${full ? s.fs : ''}`}>
            <div className={s.main}>
                <header className={s.topbar}>
                    <div className={s.topTitle}>
                        <h1><CIcon name="wallet" size={28} /> Sổ quỹ tiền</h1>
                        <p>Thu – chi – tồn quỹ, ca thu, kiểm kê và đối soát học phí</p>
                    </div>
                    <button className={s.ghostW} onClick={refresh}><CIcon name="refresh" size={16} /> Làm mới</button>
                    <button className={s.ghostW} onClick={toggleFull}>{full ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
                    <button className={s.solidW} onClick={() => newVoucher('in')}><CIcon name="plus" size={16} /> Lập phiếu</button>
                </header>
                <nav className={s.tabs} aria-label="Chức năng sổ quỹ">
                    {NAV.map((n) => (
                        <button key={n.v} type="button" className={`${s.tab} ${view === n.v ? s.tabOn : ''}`} onClick={() => go(n.v)}>
                            <CIcon name={n.icon} size={18} />{n.label}
                            {badge(n.v) > 0 && <span className={s.badge}>{badge(n.v)}</span>}
                        </button>
                    ))}
                </nav>
                <div className={s.pageBody}>
                    {view === 'overview' && <OverviewView refreshKey={key} onGo={go} onNewVoucher={newVoucher} />}
                    {view === 'ledger' && <LedgerView lookups={lookups} refreshKey={key} accountId={accountId} onOpenVoucher={setOpenId} />}
                    {view === 'vouchers' && <VouchersView lookups={lookups} refreshKey={key} initialStatus={status} onOpen={setOpenId} onNew={() => newVoucher('in')} />}
                    {view === 'payments' && <PaymentsView lookups={lookups} refreshKey={key} onChanged={changed} />}
                    {view === 'shifts' && <ShiftsView lookups={lookups} refreshKey={key} onChanged={changed} onOpenVoucher={setOpenId} />}
                    {view === 'reports' && <ReportsView lookups={lookups} refreshKey={key} />}
                    {view === 'masters' && <MastersView lookups={lookups} refreshKey={key} onChanged={changed} />}
                    {view === 'audit' && <AuditView refreshKey={key} />}
                </div>
            </div>
            <VoucherForm open={!!form} lookups={lookups} editing={form?.editing ?? null} initialDirection={form?.dir} onClose={() => setForm(null)} onSaved={(v) => { setForm(null); changed(); setOpenId(v.id); }} />
            <VoucherDrawer voucherId={openId} onClose={() => setOpenId(null)} onChanged={changed} onEdit={(v) => { setOpenId(null); setForm({ editing: v, dir: v.direction }); }} />
        </div>
    );
}