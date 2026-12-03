'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Empty, ErrorBox, Loading, PageHead, Pager, Pill, Toast, useToast } from '../_components/ui';
import { Filters, downloadCsv, hub, initials } from './_hub/hubApi';
import StudentDrawer from './_hub/StudentDrawer';
import { Confirm, CreateModal, TransferModal } from './_hub/Modals';
import './_hub/hub.css';

const EMPTY: Filters = { q: '', grade: '', class_id: '', gender: '', account: '', flag: '', sort: 'code', page: 1, per_page: 20 };
const SORTS: [string, string][] = [['code', 'Theo lớp, mã HS'], ['name', 'Họ tên A → Z'], ['gpa_desc', 'Điểm TB cao → thấp'], ['gpa_asc', 'Điểm TB thấp → cao'], ['absent_desc', 'Vắng không phép nhiều'], ['dob', 'Ngày sinh']];
const gTone = (v: number | null) => (v == null ? '' : v >= 8 ? 'ok' : v >= 6.5 ? 'pri' : v >= 5 ? 'warn' : 'err');

export default function Students() {
    const [f, setF] = useState<Filters>(EMPTY);
    const [q, setQ] = useState('');
    const [data, setData] = useState<any>(null); const [stats, setStats] = useState<any>(null);
    const [err, setErr] = useState(''); const [loading, setLoading] = useState(true); const [tick, setTick] = useState(0);
    const [sel, setSel] = useState<Set<string>>(new Set());
    const [drawer, setDrawer] = useState<string | null>(null); const [menu, setMenu] = useState<string | null>(null);
    const [create, setCreate] = useState(false); const [transfer, setTransfer] = useState<any>(null);
    const [confirm, setConfirm] = useState<null | { title: string; text: string; okText: string; danger?: boolean; run: () => Promise<void> }>(null);
    const toast = useToast(); const reqId = useRef(0);

    const reload = useCallback(() => setTick((t) => t + 1), []);
    const patch = (p: Partial<Filters>) => setF((x) => ({ ...x, page: 1, ...p }));

    useEffect(() => { const id = setTimeout(() => setF((x) => (x.q === q ? x : { ...x, q, page: 1 })), 350); return () => clearTimeout(id); }, [q]);
    useEffect(() => {
        const id = ++reqId.current; setLoading(true); setErr('');
        hub.list(f).then((d) => id === reqId.current && setData(d)).catch((e) => id === reqId.current && setErr(e.message)).finally(() => id === reqId.current && setLoading(false));
    }, [f, tick]);
    useEffect(() => { hub.stats().then(setStats).catch(() => {}); }, [tick]);
    useEffect(() => { const c = () => setMenu(null); window.addEventListener('click', c); return () => window.removeEventListener('click', c); }, []);

    const classes: any[] = stats?.classes ?? [];
    const classOpts = useMemo(() => classes.filter((c) => !f.grade || String(c.grade) === f.grade), [classes, f.grade]);
    const items: any[] = data?.items ?? [];
    const allOnPage = items.length > 0 && items.every((x) => sel.has(x.code));
    const active = !!(f.q || f.grade || f.class_id || f.gender || f.account || f.flag);

    const toggle = (code: string) => setSel((s) => { const n = new Set(s); n.has(code) ? n.delete(code) : n.add(code); return n; });
    const togglePage = () => setSel((s) => { const n = new Set(s); items.forEach((x) => (allOnPage ? n.delete(x.code) : n.add(x.code))); return n; });
    const reset = () => { setQ(''); setF(EMPTY); };

    const runBulk = (action: 'reset_password' | 'lock' | 'unlock') => {
        const codes = Array.from(sel);
        const T = { reset_password: ['Đặt lại mật khẩu hàng loạt', `Đặt mật khẩu mặc định cho ${codes.length} học sinh đã chọn và đăng xuất họ khỏi mọi thiết bị?`, 'Đặt lại'], lock: ['Khóa tài khoản hàng loạt', `Khóa ${codes.length} tài khoản học sinh đã chọn? Các em sẽ không đăng nhập được.`, 'Khóa'], unlock: ['Mở khóa hàng loạt', `Mở khóa ${codes.length} tài khoản học sinh đã chọn?`, 'Mở khóa'] }[action];
        setConfirm({ title: T[0], text: T[1], okText: T[2], danger: action !== 'unlock', run: async () => {
                try { const r = await hub.bulk(action, codes); toast.ok(r.message); setSel(new Set()); reload(); } catch (e: any) { toast.fail(e.message); } finally { setConfirm(null); }
            } });
    };

    const exportCsv = async (onlySelected: boolean) => {
        try {
            const r = await hub.exportAll(onlySelected ? { ...EMPTY } : f);
            let rows: any[] = r.items; if (onlySelected) rows = rows.filter((x) => sel.has(x.code));
            if (!rows.length) return toast.fail('Không có dữ liệu để xuất.');
            downloadCsv(`ho-so-hoc-sinh-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Mã HS', 'Họ và tên', 'Giới tính', 'Ngày sinh', 'Lớp', 'Khối', 'GVCN', `Điểm TB HK${r.semester}`, 'Vắng KP (30 ngày)', 'Đi muộn (30 ngày)', 'Tài khoản', 'Năm nhập học'],
                rows.map((x) => [x.code, x.full_name, x.gender, x.birth_date, x.class_name, x.grade, x.homeroom, x.gpa, x.unexcused, x.late, !x.has_account ? 'Chưa có' : x.account_status !== 'active' ? 'Bị khóa' : x.default_password ? 'Mật khẩu mặc định' : 'Đã đổi mật khẩu', x.admission_year]));
            toast.ok(`Đã xuất ${rows.length} học sinh ra file CSV (mở được bằng Excel).`);
        } catch (e: any) { toast.fail(e.message); }
    };

    const lockOne = (x: any) => setConfirm({ title: x.account_status === 'active' ? 'Khóa tài khoản' : 'Mở khóa tài khoản', okText: x.account_status === 'active' ? 'Khóa' : 'Mở khóa', danger: x.account_status === 'active',
        text: x.account_status === 'active' ? `${x.full_name} sẽ không thể đăng nhập cho đến khi được mở khóa.` : `Cho phép ${x.full_name} đăng nhập trở lại?`,
        run: async () => { try { const r = await hub.lock(x.code, x.account_status === 'active'); toast.ok(r.message); reload(); } catch (e: any) { toast.fail(e.message); } finally { setConfirm(null); } } });
    const resetOne = (x: any) => setConfirm({ title: 'Đặt lại mật khẩu', okText: 'Đặt lại', danger: true, text: `Mật khẩu của ${x.full_name} sẽ về mặc định và học sinh bị đăng xuất khỏi mọi thiết bị.`,
        run: async () => { try { const r = await hub.resetPassword(x.code); toast.ok(r.message || 'Đã đặt lại mật khẩu.'); reload(); } catch (e: any) { toast.fail(e.message); } finally { setConfirm(null); } } });

    const kpis = stats ? [
        { l: 'Tổng học sinh', v: stats.total, m: `Năm học ${stats.school_year}`, on: !active, click: reset, t: 'pri' },
        { l: 'Khối 10', v: stats.by_grade[10], m: 'Bấm để lọc', on: f.grade === '10', click: () => patch({ grade: f.grade === '10' ? '' : '10', class_id: '' }), t: 'pri' },
        { l: 'Khối 11', v: stats.by_grade[11], m: 'Bấm để lọc', on: f.grade === '11', click: () => patch({ grade: f.grade === '11' ? '' : '11', class_id: '' }), t: 'pri' },
        { l: 'Khối 12', v: stats.by_grade[12], m: 'Bấm để lọc', on: f.grade === '12', click: () => patch({ grade: f.grade === '12' ? '' : '12', class_id: '' }), t: 'pri' },
        { l: 'Nam / Nữ', v: `${stats.by_gender['Nam'] ?? 0} / ${stats.by_gender['Nữ'] ?? 0}`, m: 'Theo giới tính', on: false, click: () => {}, t: 'mut' },
        { l: 'Mật khẩu mặc định', v: stats.accounts.default_password, m: 'Chưa đổi mật khẩu', on: f.account === 'default', click: () => patch({ account: f.account === 'default' ? '' : 'default' }), t: 'warn' },
        { l: 'Tài khoản bị khóa', v: stats.accounts.locked, m: stats.accounts.none ? `${stats.accounts.none} chưa có tài khoản` : 'Đang bị khóa', on: f.account === 'locked', click: () => patch({ account: f.account === 'locked' ? '' : 'locked' }), t: 'err' },
        { l: `Điểm TB dưới 5 (HK${stats.semester})`, v: stats.alerts.low_gpa, m: 'Cần hỗ trợ học tập', on: f.flag === 'low_gpa', click: () => patch({ flag: f.flag === 'low_gpa' ? '' : 'low_gpa' }), t: 'err' },
        { l: 'Vắng không phép ≥ 3', v: stats.alerts.absent, m: '30 ngày gần nhất', on: f.flag === 'absent', click: () => patch({ flag: f.flag === 'absent' ? '' : 'absent' }), t: 'warn' },
    ] : [];

    return (
        <>
            <PageHead title="Hồ sơ học sinh" sub="Quản lý toàn bộ học sinh của năm học hiện tại: tra cứu, cập nhật hồ sơ, tài khoản, chuyển lớp và theo dõi học lực – chuyên cần."
                      actions={<>
                          {stats?.alerts.pending_requests > 0 && <Link className="ac-btn ghost" href="/academic/students/requests">Duyệt hồ sơ <span className="sh-badge">{stats.alerts.pending_requests}</span></Link>}
                          <button className="ac-btn ghost" onClick={() => exportCsv(false)}>Xuất danh sách (CSV)</button>
                          <button className="ac-btn" onClick={() => setCreate(true)}>+ Thêm học sinh</button>
                      </>} />

            <div className="sh-kpis9">
                {!stats ? Array.from({ length: 9 }).map((_, i) => <div key={i} className="sh-kpi sk" />) : kpis.map((k) => (
                    <button key={k.l} type="button" className={`sh-kpi ${k.t} ${k.on ? 'on' : ''}`} onClick={k.click}><span>{k.l}</span><b>{k.v}</b><small>{k.m}</small></button>
                ))}
            </div>

            <section className="ac-card sh-main">
                <div className="sh-filters">
                    <div className="sh-search"><input className="ac-in" placeholder="Tìm theo họ tên hoặc mã học sinh…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm học sinh" />{q && <button onClick={() => setQ('')} aria-label="Xóa tìm kiếm">×</button>}</div>
                    <select className="ac-sel" value={f.grade} onChange={(e) => patch({ grade: e.target.value, class_id: '' })}><option value="">Tất cả khối</option><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select>
                    <select className="ac-sel" value={f.class_id} onChange={(e) => patch({ class_id: e.target.value })}><option value="">Tất cả lớp</option>{classOpts.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.count})</option>)}</select>
                    <select className="ac-sel" value={f.gender} onChange={(e) => patch({ gender: e.target.value })}><option value="">Giới tính</option><option>Nam</option><option>Nữ</option></select>
                    <select className="ac-sel" value={f.account} onChange={(e) => patch({ account: e.target.value })}><option value="">Mọi tài khoản</option><option value="default">Mật khẩu mặc định</option><option value="changed">Đã đổi mật khẩu</option><option value="locked">Bị khóa</option><option value="none">Chưa có tài khoản</option></select>
                    <select className="ac-sel" value={f.sort} onChange={(e) => patch({ sort: e.target.value })} aria-label="Sắp xếp">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                    {active && <button className="ac-btn ghost sm" onClick={reset}>Xóa bộ lọc</button>}
                </div>

                {sel.size > 0 && (
                    <div className="sh-bulk" role="region" aria-label="Thao tác hàng loạt">
                        <b>Đã chọn {sel.size} học sinh</b>
                        <button className="ac-btn sm ghost" onClick={() => runBulk('reset_password')}>Đặt lại mật khẩu</button>
                        <button className="ac-btn sm ghost" onClick={() => runBulk('lock')}>Khóa tài khoản</button>
                        <button className="ac-btn sm ghost" onClick={() => runBulk('unlock')}>Mở khóa</button>
                        <button className="ac-btn sm ghost" onClick={() => exportCsv(true)}>Xuất CSV</button>
                        <button className="sh-link" onClick={() => setSel(new Set())}>Bỏ chọn</button>
                    </div>
                )}

                {err ? <div style={{ padding: 16 }}><ErrorBox msg={err} retry={reload} /></div> : loading && !data ? <Loading /> : items.length === 0 ? <Empty text="Không tìm thấy học sinh phù hợp với bộ lọc." /> : (
                    <>
                        <div className={`ac-tw ${loading ? 'sh-dim' : ''}`}>
                            <table className="ac-table sh-table">
                                <thead><tr>
                                    <th style={{ width: 38 }}><input type="checkbox" checked={allOnPage} onChange={togglePage} aria-label="Chọn cả trang" /></th>
                                    <th>Học sinh</th><th>Ngày sinh</th><th>Lớp / GVCN</th><th>Điểm TB HK{data?.semester}</th><th>Vắng KP · muộn (30 ngày)</th><th>Tài khoản</th><th />
                                </tr></thead>
                                <tbody>
                                {items.map((x) => (
                                    <tr key={x.code} className={sel.has(x.code) ? 'sel' : ''}>
                                        <td><input type="checkbox" checked={sel.has(x.code)} onChange={() => toggle(x.code)} aria-label={`Chọn ${x.full_name}`} /></td>
                                        <td><button className="sh-who" onClick={() => setDrawer(x.code)}><span className={`sh-av ${x.gender === 'Nữ' ? 'f' : ''}`}>{initials(x.full_name)}</span><span><b>{x.full_name}</b><small>{x.code} · {x.gender}</small></span></button></td>
                                        <td>{x.birth_date}</td>
                                        <td><Link className="lk" href={`/academic/classes/${x.class_id}`}><b>{x.class_name}</b></Link><small className="sh-sub">{x.homeroom || 'Chưa có GVCN'}</small></td>
                                        <td>{x.gpa == null ? <span className="sh-mut">—</span> : <span className={`sh-score ${gTone(x.gpa)}`}>{x.gpa}</span>}</td>
                                        <td>{x.unexcused > 0 ? <Pill tone={x.unexcused >= 3 ? 'err' : 'warn'}>{x.unexcused} vắng</Pill> : <span className="sh-mut">0</span>}{x.late > 0 && <Pill tone="mut">{x.late} muộn</Pill>}</td>
                                        <td>{!x.has_account ? <Pill tone="mut">Chưa có</Pill> : x.account_status !== 'active' ? <Pill tone="err">Bị khóa</Pill> : x.default_password ? <Pill tone="warn">Mật khẩu mặc định</Pill> : <Pill tone="ok">Đã đổi mật khẩu</Pill>}</td>
                                        <td className="n"><div className="sh-act">
                                            <button className="ac-btn ghost sm" onClick={() => setDrawer(x.code)}>Xem nhanh</button>
                                            <div className="sh-menu" onClick={(e) => e.stopPropagation()}>
                                                <button className="ac-btn ghost sm" aria-label="Thao tác khác" aria-haspopup="menu" onClick={() => setMenu(menu === x.code ? null : x.code)}>⋯</button>
                                                {menu === x.code && (
                                                    <div className="sh-pop" role="menu">
                                                        <Link href={`/academic/students/${x.code}`} role="menuitem">Hồ sơ đầy đủ</Link>
                                                        <button role="menuitem" onClick={() => { setMenu(null); setTransfer({ code: x.code, full_name: x.full_name, class_id: x.class_id, class_name: x.class_name, grade: x.grade }); }}>Chuyển lớp</button>
                                                        {x.has_account && <button role="menuitem" onClick={() => { setMenu(null); resetOne(x); }}>Đặt lại mật khẩu</button>}
                                                        {x.has_account && <button role="menuitem" className={x.account_status === 'active' ? 'bad' : ''} onClick={() => { setMenu(null); lockOne(x); }}>{x.account_status === 'active' ? 'Khóa tài khoản' : 'Mở khóa'}</button>}
                                                    </div>
                                                )}
                                            </div>
                                        </div></td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="sh-foot">
                            <span>Tổng <b>{data.total}</b> học sinh{active ? ' (đã lọc)' : ''}</span>
                            <label className="sh-per">Hiển thị <select className="ac-sel" value={f.per_page} onChange={(e) => patch({ per_page: Number(e.target.value) })}>{[20, 50, 100].map((n) => <option key={n} value={n}>{n} / trang</option>)}</select></label>
                            <Pager page={data.page} pages={data.pages} onChange={(p) => setF({ ...f, page: p })} />
                        </div>
                    </>
                )}
            </section>

            {drawer && <StudentDrawer code={drawer} onClose={() => setDrawer(null)} onChanged={reload} ok={toast.ok} fail={toast.fail} onTransfer={(s) => setTransfer(s)} />}
            {create && <CreateModal classes={classes} onClose={() => setCreate(false)} fail={toast.fail} onDone={(r) => { setCreate(false); toast.ok(`${r.message} Tài khoản: ${r.username} · mật khẩu mặc định: ${r.default_password}`); reload(); setDrawer(r.code); }} />}
            {transfer && <TransferModal student={transfer} classes={classes} onClose={() => setTransfer(null)} fail={toast.fail} onDone={(m) => { setTransfer(null); toast.ok(m); reload(); }} />}
            {confirm && <Confirm title={confirm.title} text={confirm.text} okText={confirm.okText} danger={confirm.danger} onOk={confirm.run} onClose={() => setConfirm(null)} />}
            <Toast t={toast.t} clear={toast.clear} />
        </>
    );
}