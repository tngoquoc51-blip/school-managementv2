'use client';

import '@/app/teacher/lesson-notes/lesson-notes.css';
import './ledger.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Btn, cx, Icon, IconName, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { FeedbackProvider, useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import Overview from './Overview';
import Statement from './Statement';
import TxDrawer from './TxDrawer';
import TxList from './TxList';
import { api, Filters, LgError, Overview as OV, Row, Status, vnd } from './lib';

type Tab = 'overview' | 'list' | 'statement';
const TABS: { k: Tab; label: string; icon: IconName }[] = [{ k: 'overview', label: 'Tổng quan', icon: 'chart' }, { k: 'list', label: 'Tất cả giao dịch', icon: 'list' }, { k: 'statement', label: 'Sao kê', icon: 'file' }];

function Inner() {
    const { toast } = useFeedback();
    const [tab, setTab] = useState<Tab>('overview');
    const [ov, setOv] = useState<OV | null>(null);
    const [end, setEnd] = useState<string | null>(null);
    const [err, setErr] = useState<{ msg: string; status: number } | null>(null);
    const [rk, setRk] = useState(0);
    const [preset, setPreset] = useState<Partial<Filters>>({});
    const [open, setOpen] = useState<{ source: 'payment' | 'wallet'; id: number } | null>(null);
    const seen = useRef<Map<string, Status> | null>(null);

    const loadOv = useCallback(() => {
        api.overview(end).then((o) => { setOv(o); setErr(null); }).catch((e) => setErr({ msg: e instanceof LgError ? e.message : 'Không tải được dữ liệu.', status: e instanceof LgError ? e.status : 0 }));
    }, [end]);
    useEffect(() => { loadOv(); }, [loadOv]);
    const bump = useCallback(() => { setRk((x) => x + 1); loadOv(); }, [loadOv]);

    // Hỏi máy chủ mỗi 30 giây: giao dịch nào vừa đổi trạng thái (kế toán xác nhận/từ chối, cổng thanh toán báo kết quả) thì báo ngay.
    useEffect(() => {
        let alive = true;
        const tick = async () => {
            if (document.hidden) return;
            try {
                const p = await api.pulse();
                if (!alive) return;
                const prev = seen.current;
                const next = new Map(p.items.map((i) => [i.key, i.status] as [string, Status]));
                if (prev) {
                    let changed = false;
                    p.items.forEach((i) => {
                        const was = prev.get(i.key);
                        if (was && was !== i.status) {
                            changed = true;
                            toast({ tone: i.status === 'success' ? 'success' : i.status === 'failed' ? 'error' : 'info', title: i.status === 'success' ? 'Giao dịch đã được xác nhận' : i.status === 'failed' ? 'Giao dịch không thành công' : 'Giao dịch có cập nhật', text: `${i.title} · ${vnd(i.amount)}`, ms: 9000 });
                        } else if (!was && i.status === 'success' && i.direction === 'in') {
                            changed = true;
                            toast({ tone: 'success', title: 'Ví vừa nhận tiền', text: `${i.title} · +${vnd(i.amount)}`, ms: 9000 });
                        }
                    });
                    if (changed) bump();
                }
                seen.current = next;
            } catch { /* mất mạng tạm thời: bỏ qua, lần sau thử lại */ }
        };
        void tick();
        const t = setInterval(tick, 30000);
        const vis = () => { if (!document.hidden) void tick(); };
        document.addEventListener('visibilitychange', vis);
        return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', vis); };
    }, [toast, bump]);

    const shiftRange = (dir: -1 | 1) => {
        if (!ov) return;
        const [y, m] = ov.range.end.split('-').map(Number);
        const d = new Date(y, m - 1 + dir * 12, 1);
        setEnd(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    };
    const goList = (p: Partial<Filters>) => { setPreset(p); setRk((x) => x + 1); setTab('list'); };
    const openRow = (r: Row) => setOpen({ source: r.source, id: r.id });

    if (err && !ov) {
        return (
            <div className="gn-wrap"><div className="gn-fail"><span className="gn-empty-ic"><Icon n="alert" s={28} /></span><h2>Chưa tải được Lịch sử giao dịch</h2><p>{err.msg}</p>
                {err.status === 404 || err.status >= 500 ? <ol><li>Import file <code>backend/database/sql/student_ledger_module.sql</code> vào <code>school_db</code>.</li><li>Dán dòng route <code>v1/hs/ledger</code> vào <code>backend/routes/api.php</code>.</li><li>Chạy <code>php artisan route:clear</code>.</li></ol> : null}
                <Btn kind="primary" icon="refresh" onClick={loadOv}>Thử lại</Btn></div></div>
        );
    }
    if (!ov) return <div className="gn-wrap"><Skeleton rows={4} h={90} /></div>;

    return (
        <div className="gn-wrap lg-app">
            <header className="lg-head"><div><h1>Lịch sử giao dịch</h1><p>Theo dõi nạp ví, nộp học phí, hoàn tiền và trạng thái từng giao dịch. Số liệu lấy trực tiếp từ hệ thống kế toán của trường.</p></div>
                <Btn icon="refresh" onClick={bump}>Làm mới</Btn></header>
            <nav className="gn-nav" role="tablist" aria-label="Chức năng lịch sử giao dịch">
                {TABS.map((t) => (
                    <button key={t.k} role="tab" aria-selected={tab === t.k} className={cx(tab === t.k && 'on')} onClick={() => { if (t.k === 'list') goList({}); else setTab(t.k); }}>
                        <Icon n={t.icon} s={17} />{t.label}{t.k === 'overview' && ov.fee.pending_count > 0 ? <em className="lg-dot">{ov.fee.pending_count}</em> : null}
                    </button>
                ))}
            </nav>
            <section className="gn-view" key={tab}>
                {tab === 'overview' && <Overview ov={ov} onOpen={openRow} goList={(p) => goList(p as Partial<Filters>)} onShift={shiftRange} />}
                {tab === 'list' && <TxList rk={rk} preset={preset} onOpen={openRow} />}
                {tab === 'statement' && <Statement />}
            </section>
            {open && <TxDrawer source={open.source} id={open.id} onClose={() => setOpen(null)} onChanged={bump} />}
        </div>
    );
}

export default function LedgerApp() {
    return <FeedbackProvider><Inner /></FeedbackProvider>;
}