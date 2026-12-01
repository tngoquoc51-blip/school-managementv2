'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import s from './students.module.css';
import { downloadCsv } from './format';
import { errStatus, errText, hrApi } from './api';
import { NotifyProvider, useNotify } from './notify';
import type { ListQuery, ListResponse, StudentRow, TabKey } from './types';
import { Empty, Icon, Spinner } from './ui';
import StatCards from './components/StatCards';
import Toolbar from './components/Toolbar';
import StudentTable from './components/StudentTable';
import StudentCards from './components/StudentCards';
import StudentDrawer from './components/StudentDrawer';

const DEFAULT_QUERY: ListQuery = { q: '', gender: '', filter: '', rank: '', sort: 'name', page: 1, per_page: 50 };

export default function StudentsApp() {
    return (
        <NotifyProvider>
            <Screen />
        </NotifyProvider>
    );
}

function Screen() {
    const nt = useNotify();
    const [query, setQuery] = useState<ListQuery>(DEFAULT_QUERY);
    const [q, setQ] = useState('');
    const [data, setData] = useState<ListResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<{ text: string; status?: number } | null>(null);
    const [view, setView] = useState<'table' | 'cards'>('table');
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [open, setOpen] = useState<{ id: number; tab: TabKey } | null>(null);
    const [exporting, setExporting] = useState(false);
    const [tick, setTick] = useState(0);
    const seq = useRef(0);

    /* Nhớ kiểu hiển thị (bảng / thẻ) trên máy đang dùng */
    useEffect(() => {
        try {
            const v = localStorage.getItem('hr-students-view');
            if (v === 'table' || v === 'cards') setView(v);
        } catch { /* bỏ qua */ }
    }, []);
    const changeView = (v: 'table' | 'cards') => {
        setView(v);
        try { localStorage.setItem('hr-students-view', v); } catch { /* bỏ qua */ }
    };

    /* Ô tìm kiếm: chờ 300ms sau khi gõ xong mới gọi máy chủ */
    useEffect(() => {
        const t = window.setTimeout(() => setQuery((p) => (p.q === q.trim() ? p : { ...p, q: q.trim(), page: 1 })), 300);
        return () => window.clearTimeout(t);
    }, [q]);

    useEffect(() => {
        const my = ++seq.current;
        setLoading(true);
        hrApi.list(query)
            .then((r) => { if (my === seq.current) { setData(r); setError(null); } })
            .catch((e) => { if (my === seq.current) setError({ text: errText(e), status: errStatus(e) }); })
            .finally(() => { if (my === seq.current) setLoading(false); });
    }, [query, tick]);

    const patch = (p: Partial<ListQuery>) => setQuery((prev) => ({ ...prev, ...p, page: p.page ?? 1 }));
    const reload = useCallback(() => setTick((t) => t + 1), []);
    const reset = () => { setQ(''); setQuery(DEFAULT_QUERY); };

    const rows: StudentRow[] = data?.data ?? [];
    const meta = data?.meta;
    const offset = meta ? (meta.page - 1) * meta.per_page : 0;
    const ids = useMemo(() => rows.map((r) => r.id), [rows]);

    const toggle = (id: number) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const toggleAll = (list: number[], on: boolean) => setSel((p) => { const n = new Set(p); list.forEach((i) => (on ? n.add(i) : n.delete(i))); return n; });

    const doExport = async () => {
        setExporting(true);
        try {
            const full = await hrApi.list({ ...query, page: 1, per_page: 100 });
            const list = sel.size ? full.data.filter((r) => sel.has(r.id)) : full.data;
            if (!list.length) { nt.warn('Không có học sinh nào để xuất.'); return; }
            downloadCsv(`danh-sach-lop-${(data?.class.name || 'chu-nhiem').replace(/\s+/g, '')}.csv`, list);
            nt.success(`Đã xuất ${list.length} học sinh ra file CSV (mở được bằng Excel).`);
        } catch (e) { nt.error(errText(e)); } finally { setExporting(false); }
    };

    /* ===== Lỗi tải lần đầu ===== */
    if (error && !data) {
        const noClass = error.status === 404;
        const noTable = error.status === 503;
        return (
            <div className={s.root}>
                <div className={s.errPage}>
                    <span className={s.errIcon}><Icon name={noClass ? 'users' : 'alert'} size={30} /></span>
                    <h2>{noClass ? 'Bạn chưa chủ nhiệm lớp nào' : noTable ? 'Chưa cài đặt bảng dữ liệu' : 'Không tải được danh sách lớp'}</h2>
                    <p>{error.text}</p>
                    {noTable && <p className={s.dim}>Chạy file <code>backend/database/sql/06_homeroom_students.sql</code> trong HeidiSQL rồi bấm Thử lại.</p>}
                    <div className={s.rowBtns}>
                        <button type="button" className={s.btnPrimary} onClick={reload}><Icon name="refresh" size={16} />Thử lại</button>
                        <Link href="/homeroom/dashboard" className={s.btnGhost}>Về Dashboard</Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={s.root}>
            <header className={s.hero}>
                <div>
                    <p className={s.eyebrow}>Lớp chủ nhiệm</p>
                    <h1>Danh sách học sinh {data ? `lớp ${data.class.name}` : ''}</h1>
                    <p className={s.heroSub}>
                        {data ? `Khối ${data.class.grade} · Năm học ${data.year ?? '—'} · GVCN: ${data.teacher ?? '—'}` : 'Đang tải thông tin lớp…'}
                    </p>
                </div>
                <div className={s.heroActs}>
                    <Link href="/homeroom/dashboard" className={s.heroBtn}><Icon name="grid" size={16} />Dashboard lớp</Link>
                </div>
            </header>

            <StatCards summary={data?.summary ?? null} filter={query.filter} onFilter={(f) => patch({ filter: f })} />

            <Toolbar
                q={q} query={query} view={view} exporting={exporting} selected={sel.size} loading={loading}
                onQ={setQ} onPatch={patch} onView={changeView} onExport={doExport} onReset={reset} onRefresh={reload}
            />

            {sel.size > 0 && (
                <div className={s.bulk} role="status">
                    <b>Đã chọn {sel.size} học sinh</b>
                    <span>
                        <button type="button" onClick={doExport}>Xuất danh sách đã chọn</button>
                        <button type="button" onClick={() => setSel(new Set())}>Bỏ chọn</button>
                    </span>
                </div>
            )}

            <section className={`${s.listBox} ${loading && data ? s.dimmed : ''}`} aria-busy={loading}>
                {!data ? (
                    <Spinner label="Đang tải danh sách học sinh…" />
                ) : rows.length === 0 ? (
                    <Empty
                        icon="search"
                        title="Không tìm thấy học sinh phù hợp"
                        text="Thử bỏ bớt bộ lọc hoặc gõ lại từ khóa tìm kiếm."
                        action={<button type="button" className={s.btnPrimary} onClick={reset}>Xóa bộ lọc</button>}
                    />
                ) : view === 'table' ? (
                    <StudentTable rows={rows} offset={offset} selected={sel} onToggle={toggle} onToggleAll={toggleAll} onOpen={(id, tab) => setOpen({ id, tab: tab ?? 'overview' })} />
                ) : (
                    <StudentCards rows={rows} selected={sel} onToggle={toggle} onOpen={(id, tab) => setOpen({ id, tab: tab ?? 'overview' })} />
                )}

                {meta && meta.total > 0 && (
                    <footer className={s.pager}>
                        <span>Hiển thị {offset + 1}–{Math.min(offset + rows.length, meta.total)} / {meta.total} học sinh</span>
                        <div className={s.pagerBtns}>
                            <select className={s.select} value={query.per_page} onChange={(e) => patch({ per_page: Number(e.target.value) })} aria-label="Số dòng mỗi trang">
                                {[25, 50, 100].map((n) => <option key={n} value={n}>{n} dòng / trang</option>)}
                            </select>
                            <button type="button" className={s.btnGhost} disabled={meta.page <= 1} onClick={() => patch({ page: meta.page - 1 })}><Icon name="chevL" size={16} />Trước</button>
                            <b>{meta.page} / {meta.pages}</b>
                            <button type="button" className={s.btnGhost} disabled={meta.page >= meta.pages} onClick={() => patch({ page: meta.page + 1 })}>Sau<Icon name="chevR" size={16} /></button>
                        </div>
                    </footer>
                )}
            </section>

            {open && (
                <StudentDrawer
                    id={open.id}
                    initialTab={open.tab}
                    ids={ids}
                    onClose={() => setOpen(null)}
                    onNavigate={(id) => setOpen((o) => (o ? { ...o, id } : o))}
                    onChanged={reload}
                />
            )}
        </div>
    );
}