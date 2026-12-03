'use client';

import { useCallback, useEffect, useState } from 'react';
import s from './wallet.module.css';
import { api, errorMessage } from './api';
import { initials, money } from './format';
import { ReceiptModal } from './parts';
import type { OrderView, Summary, TabKey } from './types';
import { ErrorBox, FbProvider, Ico, Modal, Skeleton } from './ui';
import GuideView from './views/GuideView';
import HistoryView from './views/HistoryView';
import OverviewView from './views/OverviewView';
import PayView from './views/PayView';
import TopupView from './views/TopupView';

const TABS: { k: TabKey; label: string; icon: string }[] = [
    { k: 'overview', label: 'Tổng quan', icon: 'home' },
    { k: 'topup', label: 'Nạp tiền', icon: 'plus' },
    { k: 'pay', label: 'Đóng học phí', icon: 'receipt' },
    { k: 'history', label: 'Lịch sử giao dịch', icon: 'history' },
    { k: 'guide', label: 'Hướng dẫn', icon: 'info' },
];

export default function WalletPage() {
    return <FbProvider><Inner /></FbProvider>;
}

function Inner() {
    const [sum, setSum] = useState<Summary | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [tab, setTab] = useState<TabKey>('overview');
    const [key, setKey] = useState(0);
    const [full, setFull] = useState(false);
    const [txId, setTxId] = useState<number | null>(null);
    const [result, setResult] = useState<{ order: OrderView | null; flag: string; error?: string } | null>(null);

    const load = useCallback(() => {
        setErr(null);
        api.summary().then(setSum).catch((e) => setErr(errorMessage(e)));
    }, []);
    useEffect(() => load(), [load, key]);

    // Quay về từ MoMo (?orderId=…&resultCode=…) hoặc VNPay (?pay=…&order=…): hỏi lại máy chủ rồi báo kết quả
    useEffect(() => {
        const p = new URLSearchParams(window.location.search);
        const ref = p.get('order') || p.get('orderId');
        const flag = p.get('pay') || (p.get('resultCode') !== null ? (p.get('resultCode') === '0' ? 'success' : 'failed') : '');
        if (!ref && !flag) return;
        window.history.replaceState(null, '', window.location.pathname);
        if (!ref) { setResult({ order: null, flag }); return; }
        api.order(ref).then((o) => { setResult({ order: o, flag }); setKey((k) => k + 1); }).catch((e) => setResult({ order: null, flag, error: errorMessage(e) }));
    }, []);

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
        try { if (next) void document.documentElement.requestFullscreen?.(); else if (document.fullscreenElement) void document.exitFullscreen(); } catch { /* bỏ qua */ }
    };
    const changed = () => { setKey((k) => k + 1); };

    if (err) return <div className={s.shell}><ErrorBox message={err} onRetry={load} /></div>;
    if (!sum) return <div className={s.shell}><Skeleton rows={8} /></div>;
    const o = result?.order;
    const ok = o?.status === 'paid';
    const waiting = o?.status === 'pending';

    return (
        <div className={`${s.shell} ${full ? s.fs : ''}`}>
            <header className={s.top}>
                <span className={s.avatar}>{initials(sum.student.name)}</span>
                <div className={s.topTitle}>
                    <p>Cổng học sinh · Tài chính</p>
                    <h1>Ví học phí</h1>
                    <span>{sum.student.name} · {sum.student.code}{sum.student.class ? ` · Lớp ${sum.student.class}` : ''}</span>
                </div>
                <span className={s.topBtn} style={{ cursor: 'default' }}><Ico name="wallet" size={17} /> Số dư {money(sum.balance)}</span>
                <button className={s.topBtn} onClick={changed}><Ico name="refresh" size={17} /> Làm mới</button>
                <button className={s.topBtn} onClick={toggleFull}><Ico name={full ? 'shrink' : 'expand'} size={17} /> {full ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
            </header>

            <nav className={s.tabs} aria-label="Chức năng ví học phí">
                {TABS.map((t) => (
                    <button key={t.k} className={`${s.tab} ${tab === t.k ? s.tabOn : ''}`} onClick={() => setTab(t.k)}>
                        <Ico name={t.icon} size={18} />{t.label}
                        {t.k === 'topup' && sum.pending_orders.length > 0 && <span className={s.badge}>{sum.pending_orders.length}</span>}
                        {t.k === 'pay' && sum.fees.overdue > 0 && <span className={s.badge}>{sum.fees.overdue}</span>}
                    </button>
                ))}
            </nav>

            <main className={s.content}>
                {tab === 'overview' && <OverviewView refreshKey={key} go={setTab} openTx={setTxId} />}
                {tab === 'topup' && <TopupView refreshKey={key} onChanged={changed} />}
                {tab === 'pay' && <PayView refreshKey={key} onChanged={changed} go={setTab} />}
                {tab === 'history' && <HistoryView refreshKey={key} openTx={setTxId} />}
                {tab === 'guide' && <GuideView />}
            </main>

            {txId !== null && <ReceiptModal id={txId} onClose={() => setTxId(null)} />}
            {result && (
                <Modal title="Kết quả thanh toán" onClose={() => setResult(null)} small>
                    <div className={`${s.bannerWarn} ${ok ? s.bannerOk : waiting ? '' : s.bannerBad}`}>
                        <Ico name={ok ? 'success' : waiting ? 'clock' : 'alert'} size={26} />
                        <span><b>{ok ? `Nạp thành công ${money(o!.amount)}` : waiting ? 'Giao dịch đang chờ xác nhận' : result.error ? 'Không kiểm tra được giao dịch' : result.flag === 'invalid' ? 'Dữ liệu trả về không hợp lệ' : result.flag === 'cancelled' || o?.status === 'cancelled' ? 'Bạn đã hủy thanh toán' : o?.status === 'mismatch' ? 'Số tiền không khớp – cần kế toán kiểm tra' : 'Thanh toán không thành công'}</b>
              <small>{ok ? `Số dư hiện tại ${money(o!.balance)}.` : waiting ? 'Cổng chưa báo kết quả. Vào tab Nạp tiền và bấm “Kiểm tra lại” sau ít phút.' : result.error ?? 'Không có khoản tiền nào bị trừ trong ví của bạn.'}</small></span>
                    </div>
                    <div className={s.actions}><button className={s.btnPrimary} onClick={() => { setResult(null); if (ok) setTab('overview'); }}>Đã hiểu</button></div>
                </Modal>
            )}
        </div>
    );
}