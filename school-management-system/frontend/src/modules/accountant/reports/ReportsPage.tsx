// Đặt tại: frontend/src/modules/accountant/reports/ReportsPage.tsx
'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import './reports.css';
import { Filters, rp, errMsg } from './api';
import { Modal, ToastMsg, Toasts } from './ui';
import { TERM } from './format';
import OverviewView from './views/OverviewView';
import FeesView from './views/FeesView';
import ClassesView from './views/ClassesView';
import StudentsView from './views/StudentsView';
import DebtView from './views/DebtView';
import CashflowView from './views/CashflowView';
import TransactionsView from './views/TransactionsView';

const TABS = [
    { k: 'overview', l: 'Tổng quan', i: '📊', exp: 'classes' },
    { k: 'fees', l: 'Khoản thu', i: '🧾', exp: 'fees' },
    { k: 'classes', l: 'Theo lớp', i: '🏫', exp: 'classes' },
    { k: 'students', l: 'Học sinh', i: '🎓', exp: 'students' },
    { k: 'debt', l: 'Công nợ', i: '⏳', exp: 'debtors' },
    { k: 'cashflow', l: 'Dòng tiền', i: '💹', exp: 'cashflow' },
    { k: 'transactions', l: 'Giao dịch', i: '💳', exp: 'transactions' },
] as const;

export default function ReportsPage() {
    const [tab, setTab] = useState<string>('overview');
    const [nav, setNav] = useState<Record<string, any>>({});
    const [f, setF] = useState<Filters>({});
    const [meta, setMeta] = useState<any>(null);
    const [toasts, setToasts] = useState<ToastMsg[]>([]);
    const [saved, setSaved] = useState<any[]>([]);
    const [saveOpen, setSaveOpen] = useState(false);
    const [saveName, setSaveName] = useState('');
    const [loadOpen, setLoadOpen] = useState(false);
    const [rev, setRev] = useState(0);
    const [exporting, setExporting] = useState(false);

    const notify = useCallback((type: 'ok' | 'err' | 'info', text: string) => setToasts((t) => [...t, { id: Date.now() + Math.random(), type, text }]), []);
    const closeToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

    useEffect(() => {
        rp.meta(f).then((m) => { setMeta(m); if (!f.year) setF((p) => ({ ...p, year: m.year })); }).catch((e) => notify('err', errMsg(e)));
    }, [f.year]); // eslint-disable-line
    useEffect(() => { rp.saved().then(setSaved).catch(() => {}); }, [rev]);

    const classes = useMemo(() => (meta?.classes ?? []).filter((c: any) => !f.grade || c.grade === f.grade), [meta, f.grade]);
    const set = (patch: Partial<Filters>) => setF((p) => ({ ...p, ...patch }));
    const go = (t: string, extra?: Record<string, any>) => {
        if (extra?.class_id) set({ class_id: extra.class_id });
        setNav(extra ?? {}); setTab(t);
    };
    const ready = !!f.year && !!meta;
    const exportType = TABS.find((t) => t.k === tab)?.exp ?? 'classes';

    const doExport = async () => {
        setExporting(true);
        try { await rp.exportCsv(exportType, { ...f, ...(tab === 'transactions' ? { status: nav.status } : {}) }); notify('ok', 'Đã xuất file CSV (mở được bằng Excel)'); }
        catch (e) { notify('err', errMsg(e)); } finally { setExporting(false); }
    };
    const saveFilter = async () => {
        if (!saveName.trim()) return notify('err', 'Nhập tên bộ lọc');
        try { await rp.save({ name: saveName.trim(), type: tab, params: { ...f, tab } }); notify('ok', 'Đã lưu bộ lọc'); setSaveOpen(false); setSaveName(''); setRev((r) => r + 1); }
        catch (e) { notify('err', errMsg(e)); }
    };
    const applySaved = (s: any) => {
        try { const p = typeof s.params === 'string' ? JSON.parse(s.params) : s.params; const { tab: t, ...rest } = p ?? {}; setF(rest); setTab(t ?? 'overview'); setNav({}); setLoadOpen(false); notify('info', `Đã áp dụng “${s.name}”`); }
        catch { notify('err', 'Bộ lọc lưu bị lỗi'); }
    };

    return (
        <div className="rp">
            <div className="rp-hero">
                <div>
                    <h1>Báo cáo thu chi</h1>
                    <p>Số liệu thật từ hệ thống · {meta?.years?.find((y: any) => y.id === f.year)?.label ?? '…'}{f.term ? ` · ${TERM[f.term]}` : ''}</p>
                </div>
                <div className="rp-actions">
                    <button className="rp-btn" onClick={() => setLoadOpen(true)}>⭐ Bộ lọc đã lưu{saved.length ? ` (${saved.length})` : ''}</button>
                    <button className="rp-btn" onClick={() => setSaveOpen(true)}>Lưu bộ lọc</button>
                    <button className="rp-btn" onClick={() => setRev((r) => r + 1)} title="Tải lại dữ liệu">↻ Làm mới</button>
                    <button className="rp-btn" onClick={() => window.print()}>🖨 In / PDF</button>
                    <button className="rp-btn pri" disabled={exporting} onClick={doExport}>{exporting ? 'Đang xuất…' : '⬇ Xuất Excel (CSV)'}</button>
                </div>
            </div>

            <div className="rp-filters">
                <label>Năm học<select value={f.year ?? ''} onChange={(e) => set({ year: Number(e.target.value), class_id: '' })}>
                    {(meta?.years ?? []).map((y: any) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}</select></label>
                <label>Đợt thu<select value={f.term ?? ''} onChange={(e) => set({ term: e.target.value })}><option value="">Tất cả</option>{Object.entries(TERM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label>Khối<select value={f.grade ?? ''} onChange={(e) => set({ grade: e.target.value ? Number(e.target.value) : '', class_id: '' })}><option value="">Tất cả</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select></label>
                <label>Lớp (GVCN)<select value={f.class_id ?? ''} onChange={(e) => set({ class_id: e.target.value ? Number(e.target.value) : '' })}><option value="">Toàn trường</option>
                    {classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}{c.teacher ? ` – ${c.teacher}` : ''}</option>)}</select></label>
                <span className="rp-fill" />
                {(f.term || f.grade || f.class_id) && <button className="rp-btn sm" onClick={() => set({ term: '', grade: '', class_id: '' })}>Xóa bộ lọc</button>}
            </div>

            <nav className="rp-tabs" role="tablist">
                {TABS.map((t) => <button key={t.k} role="tab" aria-selected={tab === t.k} className={`rp-tab ${tab === t.k ? 'on' : ''}`} onClick={() => { setNav({}); setTab(t.k); }}><span>{t.i}</span>{t.l}</button>)}
            </nav>

            {ready && (() => {
                const p = { f, meta, notify, go, nav };
                const key = `${tab}-${rev}-${nav.status ?? ''}`;
                return tab === 'overview' ? <OverviewView key={key} {...p} /> : tab === 'fees' ? <FeesView key={key} {...p} /> : tab === 'classes' ? <ClassesView key={key} {...p} />
                    : tab === 'students' ? <StudentsView key={key} {...p} /> : tab === 'debt' ? <DebtView key={key} {...p} /> : tab === 'cashflow' ? <CashflowView key={key} {...p} /> : <TransactionsView key={key} {...p} />;
            })()}

            {saveOpen && (
                <Modal title="Lưu bộ lọc báo cáo" onClose={() => setSaveOpen(false)} foot={<><button className="rp-btn" onClick={() => setSaveOpen(false)}>Hủy</button><button className="rp-btn pri" onClick={saveFilter}>Lưu</button></>}>
                    <label className="rp-field"><span>Tên bộ lọc</span><input type="text" autoFocus value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Ví dụ: Nợ khối 12 học kỳ 1" /></label>
                </Modal>
            )}
            {loadOpen && (
                <Modal title="Bộ lọc đã lưu" onClose={() => setLoadOpen(false)}>
                    {saved.length === 0 && <div className="rp-empty">Chưa có bộ lọc nào</div>}
                    {saved.map((s) => (
                        <div key={s.id} className="rp-line" style={{ padding: '8px 0' }}>
                            <button className="rp-btn sm" onClick={() => applySaved(s)}>{s.name}</button>
                            <button className="rp-btn sm bad" onClick={async () => { await rp.removeSaved(s.id).catch((e) => notify('err', errMsg(e))); setRev((r) => r + 1); }}>Xóa</button>
                        </div>
                    ))}
                </Modal>
            )}
            <Toasts items={toasts} onClose={closeToast} />
        </div>
    );
}