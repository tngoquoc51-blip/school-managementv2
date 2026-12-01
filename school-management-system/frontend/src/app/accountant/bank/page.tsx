'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { downloadCsv, errMsg, get, send } from '@/modules/accountant-finance/api';
import { ImportModal, MatchModal, ReasonModal, StatementDrawer, StudentLink } from '@/modules/accountant-finance/bank';
import type { BankLine, BankLog, BankOverview, BankPayment, LineList, LogList, PayList, Statement } from '@/modules/accountant-finance/bankTypes';
import FinanceFrame from '@/modules/accountant-finance/FinanceFrame';
import { fdate, fdt, num, vnd, vndShort } from '@/modules/accountant-finance/format';
import { useSession } from '@/modules/accountant-finance/session';
import { BASE, notifyChanged, REFUNDS } from '@/modules/accountant-finance/Shell';
import { useToast } from '@/modules/accountant-finance/Toast';
import { Empty, Icon, PayChip, Skeleton } from '@/modules/accountant-finance/ui';

type Tab = 'statements' | 'lines' | 'payments' | 'logs';
const LINE_PILLS = [{ v: '', l: 'Tất cả' }, { v: 'unmatched', l: 'Chưa khớp' }, { v: 'matched', l: 'Đã khớp' }, { v: 'ignored', l: 'Bỏ qua' }];
const PAY_SCOPES = [{ v: 'missing', l: 'Chưa lên sao kê' }, { v: 'pending', l: 'Chờ xác nhận' }, { v: 'marked', l: 'Đã đánh dấu tay' }];
const LINE_LABEL: Record<string, string> = { unmatched: 'Chưa khớp', matched: 'Đã khớp', ignored: 'Bỏ qua' };

function Pager({ m, onPage }: { m: { total: number; page: number; per_page: number; last_page: number }; onPage: (p: number) => void }) {
    if (m.total <= 0) return null;
    return (
        <div className="fx-pager">
            <span>Hiển thị {(m.page - 1) * m.per_page + 1}–{Math.min(m.page * m.per_page, m.total)} / {num(m.total)}</span>
            <div className="fx-pages">
                <button disabled={m.page <= 1} onClick={() => onPage(m.page - 1)}>‹</button>
                <button className="on">{m.page} / {m.last_page}</button>
                <button disabled={m.page >= m.last_page} onClick={() => onPage(m.page + 1)}>›</button>
            </div>
        </div>
    );
}

function BankPageInner() {
    const { canWrite, user } = useSession();
    const toast = useToast();
    const canApprove = ['principal', 'vice_principal', 'super_admin', 'admin'].includes(String(user?.role));

    const [tab, setTab] = useState<Tab>('statements');
    const [ov, setOv] = useState<BankOverview | null>(null);
    const [stmts, setStmts] = useState<Statement[] | null>(null);
    const [error, setError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);

    // modal / drawer
    const [importing, setImporting] = useState(false);
    const [drawer, setDrawer] = useState<number | null>(null);
    const [matching, setMatching] = useState<BankLine | null>(null);
    const [reason, setReason] = useState<null | { kind: 'ignore' | 'close' | 'reopen' | 'delete' | 'mark'; id: number; label?: string; unmatched?: number }>(null);
    const [busy, setBusy] = useState<string>('');

    // lines
    const [sid, setSid] = useState('');
    const [lStatus, setLStatus] = useState('');
    const [lDir, setLDir] = useState('');
    const [lq, setLq] = useState('');
    const [lText, setLText] = useState('');
    const [lPage, setLPage] = useState(1);
    const [lines, setLines] = useState<LineList | null>(null);
    const [lLoading, setLLoading] = useState(false);
    // payments
    const [scope, setScope] = useState('missing');
    const [pq, setPq] = useState('');
    const [pText, setPText] = useState('');
    const [pPage, setPPage] = useState(1);
    const [pays, setPays] = useState<PayList | null>(null);
    const [pLoading, setPLoading] = useState(false);
    // logs
    const [logPage, setLogPage] = useState(1);
    const [logs, setLogs] = useState<LogList | null>(null);

    const refresh = () => { setReloadKey((k) => k + 1); notifyChanged(); };

    useEffect(() => {
        setError('');
        get<BankOverview>('/bank/overview').then(setOv).catch((e) => setError(errMsg(e)));
        get<Statement[]>('/bank/statements').then(setStmts).catch((e) => setError(errMsg(e)));
    }, [reloadKey]);

    const t1 = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => { clearTimeout(t1.current); t1.current = setTimeout(() => { setLq(lText.trim()); setLPage(1); }, 350); return () => clearTimeout(t1.current); }, [lText]);
    const t2 = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    useEffect(() => { clearTimeout(t2.current); t2.current = setTimeout(() => { setPq(pText.trim()); setPPage(1); }, 350); return () => clearTimeout(t2.current); }, [pText]);

    useEffect(() => {
        if (tab !== 'lines') return;
        setLLoading(true);
        get<LineList>('/bank/lines', { statement_id: sid, status: lStatus, direction: lDir, q: lq, page: lPage, per_page: 20 }).then(setLines).catch((e) => toast.error('Không tải được dòng sao kê', errMsg(e))).finally(() => setLLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, sid, lStatus, lDir, lq, lPage, reloadKey]);
    useEffect(() => {
        if (tab !== 'payments') return;
        setPLoading(true);
        get<PayList>('/bank/unmatched-payments', { scope, q: pq, page: pPage, per_page: 20 }).then(setPays).catch((e) => toast.error('Không tải được phiếu thu', errMsg(e))).finally(() => setPLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, scope, pq, pPage, reloadKey]);
    useEffect(() => {
        if (tab !== 'logs') return;
        get<LogList>('/bank/logs', { page: logPage, per_page: 30 }).then(setLogs).catch((e) => toast.error('Không tải được nhật ký', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, logPage, reloadKey]);

    const act = async (key: string, fn: () => Promise<{ message: string }>, title: string) => {
        setBusy(key);
        try { const r = await fn(); toast.success(title, r.message); refresh(); }
        catch (e) { toast.error('Không thực hiện được', errMsg(e)); }
        finally { setBusy(''); }
    };
    const autoMatch = (s: Statement) => act(`a${s.id}`, () => send('post', `/bank/statements/${s.id}/auto-match`), 'Tự động khớp');
    const confirmPayment = (p: BankPayment) => act(`c${p.id}`, () => send('post', `/payments/${p.id}/confirm`), 'Đã xác nhận phiếu thu');
    const unmatch = (l: BankLine) => act(`u${l.id}`, () => send('post', `/bank/lines/${l.id}/unmatch`), 'Hủy khớp');
    const restore = (l: BankLine) => act(`r${l.id}`, () => send('post', `/bank/lines/${l.id}/restore`), 'Khôi phục dòng');
    const unmark = (p: BankPayment) => act(`m${p.id}`, () => send('post', `/bank/payments/${p.id}/unmark`), 'Bỏ đánh dấu');

    const goLines = (id: number, status = '') => { setSid(String(id)); setLStatus(status); setLPage(1); setTab('lines'); };
    const doExport = async () => {
        try { await downloadCsv({ statement_id: sid, status: lStatus, direction: lDir, q: lq }, 'doi-soat-ngan-hang.csv', '/bank/lines/export'); toast.success('Đã xuất file đối soát'); }
        catch (e) { toast.error('Không xuất được file', errMsg(e)); }
    };

    const L = ov?.lines;
    const maxDay = Math.max(1, ...(ov?.daily.map((d) => d.credit) || [0]));
    const stmtMap = useMemo(() => new Map((stmts || []).map((s) => [s.id, s])), [stmts]);
    const curStmt = sid ? stmtMap.get(Number(sid)) : undefined;

    return (
        <>
            <div className="fx-between">
                <div>
                    <h1 className="fx-h1">Ngân hàng đối soát</h1>
                    <p className="fx-sub">Nhập sao kê ngân hàng · tự động khớp với phiếu thu và hoàn trả · chốt đối soát và lưu nhật ký</p>
                </div>
                <div className="fx-row">
                    <button className="fx-btn" onClick={refresh}><Icon name="refresh" /> Làm mới</button>
                    <Link className="fx-btn" href={REFUNDS}><Icon name="refund" /> Hoàn trả</Link>
                    <Link className="fx-btn" href={BASE}><Icon name="users" /> Hồ sơ tài chính</Link>
                    {canWrite && <button className="fx-btn pri" onClick={() => setImporting(true)}><Icon name="plus" /> Nhập sao kê</button>}
                </div>
            </div>

            {error && <div className="fx-alert bad"><Icon name="alert" /><div className="grow"><b>Không tải được dữ liệu.</b> {error}</div><button className="fx-btn sm" onClick={refresh}>Thử lại</button></div>}

            <div className="fx-kpis">
                {[
                    { l: 'Đợt đang mở', v: ov ? String(ov.statements.open) : '', s: ov ? `${ov.statements.closed} đợt đã chốt · ${ov.statements.total} tổng` : '', i: 'bank', c: '#0a7ea4', t: 'rgba(10,126,164,.13)', go: () => setTab('statements') },
                    { l: 'Dòng chưa khớp', v: L ? num(L.unmatched) : '', s: L ? `vào ${vnd(L.credit_unmatched)} · ra ${vnd(L.debit_unmatched)}` : '', i: 'alert', c: '#d97706', t: 'rgba(217,119,6,.14)', go: () => { setSid(''); setLStatus('unmatched'); setLPage(1); setTab('lines'); } },
                    { l: 'Phiếu CK chưa lên sao kê', v: ov ? num(ov.payments_missing.count) : '', s: ov ? `${vnd(ov.payments_missing.amount)} · ${ov.payments_pending} chờ xác nhận` : '', i: 'clock', c: '#e11d48', t: 'rgba(225,29,72,.12)', go: () => { setScope('missing'); setPPage(1); setTab('payments'); } },
                    { l: 'Tiền vào tháng này', v: ov ? vnd(ov.credit_month) : '', s: L ? `tỉ lệ đã xử lý ${L.rate}%` : '', i: 'trend', c: '#059669', t: 'rgba(5,150,105,.14)', go: () => setTab('lines') },
                ].map((x) => (
                    <div key={x.l} className="fx-card fx-kpi lift" style={{ ['--tint' as string]: x.t, ['--c' as string]: x.c, cursor: 'pointer' }} onClick={x.go}>
                        <small><span className="ic"><Icon name={x.i} size={16} /></span>{x.l}</small>
                        {ov ? <div className="v">{x.v}</div> : <Skeleton h={30} w="60%" style={{ margin: '10px 0' }} />}
                        <div className="s">{x.s}</div>
                    </div>
                ))}
            </div>

            {ov && (
                <div className="fx-grid fx-g2">
                    <div className="fx-card fx-pad">
                        <div className="fx-between"><span className="fx-h2">Tiền vào 14 ngày gần nhất</span><span className="fx-muted fx-small">phần đậm = đã khớp</span></div>
                        <div className="fx-bars">{ov.daily.map((d) => (
                            <div key={d.date} title={`${fdate(d.date)}: ${vnd(d.credit)} (đã khớp ${vnd(d.matched)})`}>
                                <b>{d.credit ? vndShort(d.credit) : ''}</b>
                                <i style={{ height: `${Math.max(3, (d.credit / maxDay) * 78)}%`, opacity: d.credit && d.matched < d.credit ? 0.45 : 1 }} />
                                <small>{d.label}</small>
                            </div>
                        ))}</div>
                    </div>
                    <div className="fx-card fx-pad fx-col">
                        <span className="fx-h2">Cảnh báo cần xử lý</span>
                        {(ov.payments_missing.count === 0 && (L?.unmatched || 0) === 0 && ov.payments_pending === 0 && (L?.diff_lines || 0) === 0)
                            ? <span className="fx-muted">Mọi thứ đã khớp. Không có cảnh báo.</span> : (
                                <div className="fx-alerts">
                                    {(L?.unmatched || 0) > 0 && <div className="fx-alert warn"><Icon name="alert" /><div className="grow"><b>{L!.unmatched}</b> dòng sao kê chưa khớp</div><button className="fx-btn sm" onClick={() => { setSid(''); setLStatus('unmatched'); setTab('lines'); }}>Xử lý</button></div>}
                                    {ov.payments_missing.count > 0 && <div className="fx-alert bad"><Icon name="clock" /><div className="grow"><b>{ov.payments_missing.count}</b> phiếu CK đã xác nhận nhưng chưa lên sao kê</div><button className="fx-btn sm" onClick={() => { setScope('missing'); setTab('payments'); }}>Xem</button></div>}
                                    {ov.payments_pending > 0 && <div className="fx-alert info"><Icon name="bell" /><div className="grow"><b>{ov.payments_pending}</b> phiếu CK đang chờ xác nhận</div><button className="fx-btn sm" onClick={() => { setScope('pending'); setTab('payments'); }}>Xem</button></div>}
                                    {(L?.diff_lines || 0) > 0 && <div className="fx-alert warn"><Icon name="alert" /><div className="grow"><b>{L!.diff_lines}</b> dòng đã khớp nhưng lệch số tiền</div></div>}
                                </div>
                            )}
                    </div>
                </div>
            )}

            <div className="fx-tabs">
                {([['statements', 'Đợt sao kê', ov?.statements.open], ['lines', 'Dòng giao dịch', L?.unmatched], ['payments', 'Phiếu thu chưa lên sao kê', ov?.payments_missing.count], ['logs', 'Nhật ký', undefined]] as [Tab, string, number | undefined][]).map(([k, l, n]) => (
                    <button key={k} className={`fx-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}{n ? <b className={k !== 'statements' ? 'hot' : ''}>{n}</b> : null}</button>
                ))}
            </div>

            {/* ------------------------------------------------ ĐỢT SAO KÊ */}
            {tab === 'statements' && (
                <div className="fx-card" style={{ overflow: 'hidden' }}>
                    <div className="fx-tw"><table className="fx-table">
                        <thead><tr><th>Đợt</th><th>Ngân hàng / Kỳ</th><th className="fx-r">Tiền vào</th><th className="fx-r">Tiền ra</th><th style={{ minWidth: 170 }}>Tiến độ</th><th>Trạng thái</th><th /></tr></thead>
                        <tbody>
                        {!stmts && Array.from({ length: 4 }).map((_, i) => <tr key={i}><td colSpan={7}><Skeleton h={34} /></td></tr>)}
                        {stmts?.map((s) => (
                            <tr key={s.id} className="click" onClick={() => setDrawer(s.id)}>
                                <td><b>{s.code}</b><div className="fx-muted fx-small">{s.note || '—'}</div></td>
                                <td>{s.bank_name}<div className="fx-muted fx-small">{fdate(s.period_from)} → {fdate(s.period_to)}</div></td>
                                <td className="fx-r fx-num" style={{ color: 'var(--ok)' }}>{vnd(s.summary?.credit)}</td>
                                <td className="fx-r fx-num" style={{ color: 'var(--bad)' }}>{vnd(s.summary?.debit)}</td>
                                <td><div className="fx-bar"><i style={{ width: `${s.summary?.rate || 0}%` }} /></div><div className="fx-muted fx-small">{s.summary?.matched}/{s.summary?.lines} khớp · {s.summary?.unmatched} chưa</div></td>
                                <td><span className={`fx-chip ${s.status === 'open' ? 'open' : 'confirmed'}`}>{s.status === 'open' ? 'Đang mở' : 'Đã chốt'}</span></td>
                                <td className="fx-r" onClick={(e) => e.stopPropagation()}>
                                    <div className="fx-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                                        <button className="fx-btn sm" onClick={() => goLines(s.id)}>Dòng</button>
                                        {canWrite && s.status === 'open' && <>
                                            <button className="fx-btn sm ok" disabled={busy === `a${s.id}`} onClick={() => autoMatch(s)}>Tự động khớp</button>
                                            <button className="fx-btn sm pri" onClick={() => setReason({ kind: 'close', id: s.id, label: s.code, unmatched: s.summary?.unmatched })}>Chốt</button>
                                            <button className="fx-iconbtn" style={{ width: 34, height: 34 }} title="Xóa đợt" onClick={() => setReason({ kind: 'delete', id: s.id, label: s.code })}><Icon name="trash" size={16} /></button>
                                        </>}
                                        {canWrite && canApprove && s.status === 'closed' && <button className="fx-btn sm" onClick={() => setReason({ kind: 'reopen', id: s.id, label: s.code })}>Mở lại</button>}
                                    </div>
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                        {stmts && stmts.length === 0 && <Empty icon="bank" title="Chưa có đợt sao kê nào" text="Tải sao kê từ Internet Banking (CSV) rồi bấm “Nhập sao kê”. Hệ thống sẽ tự khớp với phiếu thu."
                                                               action={canWrite ? <button className="fx-btn pri" onClick={() => setImporting(true)}>Nhập sao kê</button> : undefined} />}
                    </div>
                </div>
            )}

            {/* ------------------------------------------------ DÒNG GIAO DỊCH */}
            {tab === 'lines' && (
                <>
                    <div className="fx-card fx-pad fx-col">
                        <div className="fx-row">
                            <div className="fx-search"><Icon name="search" /><input className="fx-in" placeholder="Tìm mã GD, nội dung, học sinh, mã phiếu, số tiền…" value={lText} onChange={(e) => setLText(e.target.value)} /></div>
                            <select className="fx-sel" style={{ width: 230 }} value={sid} onChange={(e) => { setSid(e.target.value); setLPage(1); }}>
                                <option value="">Mọi đợt sao kê</option>{stmts?.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.bank_name}</option>)}
                            </select>
                            <select className="fx-sel" style={{ width: 160 }} value={lDir} onChange={(e) => { setLDir(e.target.value); setLPage(1); }}>
                                <option value="">Vào + ra</option><option value="credit">Tiền vào</option><option value="debit">Tiền ra</option>
                            </select>
                            <button className="fx-btn" onClick={doExport}><Icon name="download" /> Xuất Excel</button>
                            {canWrite && curStmt?.status === 'open' && <button className="fx-btn ok" onClick={() => autoMatch(curStmt)}>Tự động khớp</button>}
                        </div>
                        <div className="fx-seg">{LINE_PILLS.map((p) => (
                            <button key={p.v} className={`fx-pill ${lStatus === p.v ? 'on' : ''}`} onClick={() => { setLStatus(p.v); setLPage(1); }}>{p.l}{lines?.summary && p.v ? <b>{p.v === 'matched' ? lines.summary.matched : p.v === 'unmatched' ? lines.summary.unmatched : lines.summary.ignored}</b> : null}</button>
                        ))}</div>
                    </div>
                    <div className="fx-card" style={{ overflow: 'hidden' }}>
                        <div className="fx-tw"><table className="fx-table">
                            <thead><tr><th>Ngày / Mã GD</th><th>Nội dung</th><th className="fx-r">Tiền vào</th><th className="fx-r">Tiền ra</th><th>Đối chiếu với</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {lLoading && !lines && Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={7}><Skeleton h={34} /></td></tr>)}
                            {lines?.items.map((l) => (
                                <tr key={l.id} style={{ opacity: lLoading ? 0.55 : 1 }}>
                                    <td><b>{fdate(l.txn_date)}</b><div className="fx-muted fx-small">{l.txn_ref || '—'} · {l.statement_code}</div></td>
                                    <td style={{ maxWidth: 260 }}>{l.description || '—'}{l.ignore_reason && <div className="fx-muted fx-small">Bỏ qua: {l.ignore_reason}</div>}</td>
                                    <td className="fx-r fx-num fx-strong" style={{ color: 'var(--ok)' }}>{l.credit ? vnd(l.credit) : ''}</td>
                                    <td className="fx-r fx-num fx-strong" style={{ color: 'var(--bad)' }}>{l.debit ? vnd(l.debit) : ''}</td>
                                    <td>
                                        {l.payment && <><StudentLink id={l.payment.student_id} name={l.payment.student_name} code={`${l.payment.student_code} · ${l.payment.receipt_code}`} /></>}
                                        {l.refund && <><StudentLink id={l.refund.student_id} name={l.refund.student_name} code={`${l.refund.student_code} · ${l.refund.code}`} /></>}
                                        {!l.payment && !l.refund && <span className="fx-muted">—</span>}
                                        {l.diff_amount !== 0 && <div className="fx-small" style={{ color: 'var(--warn)', fontWeight: 700 }}>Lệch {vnd(l.diff_amount)}{l.match_note ? ` · ${l.match_note}` : ''}</div>}
                                        {l.match_type && l.diff_amount === 0 && <div className="fx-muted fx-small">{l.match_type === 'auto' ? 'Tự động' : 'Thủ công'}</div>}
                                    </td>
                                    <td><span className={`fx-chip ${l.status === 'matched' ? 'confirmed' : l.status === 'unmatched' ? 'pending' : 'none'}`}>{LINE_LABEL[l.status]}</span></td>
                                    <td className="fx-r">
                                        {canWrite && l.statement_status === 'open' && (
                                            <div className="fx-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                                                {l.status === 'unmatched' && <>
                                                    <button className="fx-btn sm pri" onClick={() => setMatching(l)}>Khớp</button>
                                                    <button className="fx-btn sm" onClick={() => setReason({ kind: 'ignore', id: l.id })}>Bỏ qua</button></>}
                                                {l.status === 'matched' && <button className="fx-btn sm" disabled={busy === `u${l.id}`} onClick={() => unmatch(l)}>Hủy khớp</button>}
                                                {l.status === 'ignored' && <button className="fx-btn sm" disabled={busy === `r${l.id}`} onClick={() => restore(l)}>Khôi phục</button>}
                                            </div>
                                        )}
                                        {l.statement_status === 'closed' && <span className="fx-muted fx-small">Đã chốt</span>}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                            {lines && lines.items.length === 0 && <Empty icon="bank" title="Không có dòng giao dịch" text="Đổi bộ lọc hoặc nhập thêm sao kê." />}
                        </div>
                        {lines && <Pager m={lines.meta} onPage={setLPage} />}
                    </div>
                </>
            )}

            {/* ------------------------------------------------ PHIẾU THU CHƯA LÊN SAO KÊ */}
            {tab === 'payments' && (
                <>
                    <div className="fx-card fx-pad fx-col">
                        <div className="fx-row">
                            <div className="fx-search"><Icon name="search" /><input className="fx-in" placeholder="Tìm mã phiếu, mã tham chiếu, học sinh, hóa đơn…" value={pText} onChange={(e) => setPText(e.target.value)} /></div>
                            {pays && <span className="fx-strong">{num(pays.meta.total)} phiếu · {vnd(pays.amount)}</span>}
                        </div>
                        <div className="fx-seg">{PAY_SCOPES.map((p) => <button key={p.v} className={`fx-pill ${scope === p.v ? 'on' : ''}`} onClick={() => { setScope(p.v); setPPage(1); }}>{p.l}</button>)}</div>
                        {scope === 'missing' && <span className="fx-muted fx-small">Phiếu thu chuyển khoản đã xác nhận trong 90 ngày gần đây nhưng chưa có dòng sao kê nào khớp. Hãy kiểm tra lại với ngân hàng hoặc đánh dấu đã đối soát.</span>}
                    </div>
                    <div className="fx-card" style={{ overflow: 'hidden' }}>
                        <div className="fx-tw"><table className="fx-table">
                            <thead><tr><th>Phiếu thu</th><th>Học sinh</th><th>Hóa đơn</th><th>Ngày nộp</th><th className="fx-r">Số tiền</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {pLoading && !pays && Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={7}><Skeleton h={34} /></td></tr>)}
                            {pays?.items.map((p) => (
                                <tr key={p.id} style={{ opacity: pLoading ? 0.55 : 1 }}>
                                    <td><b>{p.receipt_code}</b><div className="fx-muted fx-small">{p.reference || 'không có mã tham chiếu'}</div></td>
                                    <td><StudentLink id={p.student_id} name={p.student_name} code={`${p.student_code} · ${p.class_name || '—'}`} /></td>
                                    <td>{p.invoice_code}</td>
                                    <td>{fdt(p.paid_at)}</td>
                                    <td className="fx-r fx-num fx-strong">{vnd(p.amount)}</td>
                                    <td><PayChip s={p.status} />{p.reconciled && <div className="fx-muted fx-small">{p.recon_note}</div>}</td>
                                    <td className="fx-r">
                                        {canWrite && <div className="fx-row" style={{ justifyContent: 'flex-end', gap: 6 }}>
                                            {p.status === 'pending' && <button className="fx-btn sm ok" disabled={busy === `c${p.id}`} onClick={() => confirmPayment(p)}>Xác nhận</button>}
                                            {p.status === 'confirmed' && !p.reconciled && <button className="fx-btn sm pri" onClick={() => setReason({ kind: 'mark', id: p.id, label: p.receipt_code })}>Đánh dấu đã đối soát</button>}
                                            {p.reconciled && <button className="fx-btn sm" disabled={busy === `m${p.id}`} onClick={() => unmark(p)}>Bỏ đánh dấu</button>}
                                        </div>}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                            {pays && pays.items.length === 0 && <Empty icon="check" title="Không có phiếu nào" text="Tất cả phiếu chuyển khoản trong phạm vi này đã được xử lý." />}
                        </div>
                        {pays && <Pager m={pays.meta} onPage={setPPage} />}
                    </div>
                </>
            )}

            {/* ------------------------------------------------ NHẬT KÝ */}
            {tab === 'logs' && (
                <div className="fx-card" style={{ overflow: 'hidden' }}>
                    <div className="fx-tw"><table className="fx-table">
                        <thead><tr><th>Thời gian</th><th>Thao tác</th><th>Chi tiết</th><th>Đợt</th><th>Người thực hiện</th></tr></thead>
                        <tbody>
                        {!logs && Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={5}><Skeleton h={30} /></td></tr>)}
                        {logs?.items.map((g: BankLog) => (
                            <tr key={g.id}><td className="fx-num">{fdt(g.created_at)}</td><td><span className="fx-tag">{g.action_label}</span></td><td style={{ maxWidth: 420 }}>{g.detail}</td><td>{g.statement_code || '—'}</td><td>{g.actor}</td></tr>
                        ))}
                        </tbody>
                    </table>
                        {logs && logs.items.length === 0 && <Empty icon="list" title="Chưa có thao tác nào" />}
                    </div>
                    {logs && <Pager m={logs.meta} onPage={setLogPage} />}
                </div>
            )}

            {/* ------------------------------------------------ HỘP THOẠI */}
            {importing && <ImportModal onClose={() => setImporting(false)} onDone={(r) => { setImporting(false); refresh(); goLines(r.id, 'unmatched'); }} />}
            {drawer && <StatementDrawer id={drawer} onClose={() => setDrawer(null)} onChanged={refresh} onOpenLines={(id) => goLines(id)} />}
            {matching && <MatchModal line={matching} onClose={() => setMatching(null)} onDone={() => { setMatching(null); refresh(); }} />}

            {reason?.kind === 'ignore' && <ReasonModal title="Bỏ qua dòng sao kê" label="Lý do bỏ qua" hint="Dùng cho khoản không liên quan học phí (lãi tiền gửi, phí ngân hàng, chuyển nội bộ…)." confirm="Bỏ qua dòng này" onClose={() => setReason(null)}
                                                       onSubmit={async (t) => { const r = await send('post', `/bank/lines/${reason.id}/ignore`, { reason: t }); toast.success('Đã bỏ qua', r.message); setReason(null); refresh(); }} />}
            {reason?.kind === 'mark' && <ReasonModal title={`Đánh dấu đã đối soát – ${reason.label}`} label="Cách đã đối chiếu" hint="Ví dụ: đã kiểm tra trên Internet Banking, đã nhận tiền ngoài sao kê đợt này." confirm="Đánh dấu" onClose={() => setReason(null)}
                                                     onSubmit={async (t) => { const r = await send('post', `/bank/payments/${reason.id}/mark-reconciled`, { note: t }); toast.success('Đã đánh dấu', r.message); setReason(null); refresh(); }} />}
            {reason?.kind === 'reopen' && <ReasonModal title={`Mở lại đợt ${reason.label}`} label="Lý do mở lại" hint="Chỉ Ban giám hiệu / quản trị được mở lại đợt đã chốt." confirm="Mở lại" onClose={() => setReason(null)}
                                                       onSubmit={async (t) => { const r = await send('post', `/bank/statements/${reason.id}/reopen`, { reason: t }); toast.success('Đã mở lại', r.message); setReason(null); refresh(); }} />}
            {reason?.kind === 'delete' && <ReasonModal title={`Xóa đợt ${reason.label}`} danger required={false} label="Ghi chú (không bắt buộc)" hint="Xóa toàn bộ dòng của đợt này và gỡ đánh dấu đối soát do đợt này tạo ra. Không ảnh hưởng phiếu thu." confirm="Xóa đợt" onClose={() => setReason(null)}
                                                       onSubmit={async () => { const r = await send('delete', `/bank/statements/${reason.id}`); toast.success('Đã xóa', r.message); setReason(null); refresh(); }} />}
            {reason?.kind === 'close' && <ReasonModal title={`Chốt đối soát ${reason.label}`} required={false} label="Ghi chú chốt"
                                                      hint={reason.unmatched ? `Còn ${reason.unmatched} dòng chưa khớp. Hãy khớp/bỏ qua hết, hoặc tick “chốt dù còn dòng chưa khớp” và ghi lý do.` : 'Sau khi chốt, các dòng của đợt không sửa được nữa (chỉ Ban giám hiệu mở lại được).'}
                                                      confirm="Chốt đối soát" onClose={() => setReason(null)}
                                                      extra={reason.unmatched ? (set, on) => <label className="fx-row" style={{ gap: 8, fontWeight: 700 }}><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /> Chốt dù còn {reason.unmatched} dòng chưa khớp</label> : undefined}
                                                      onSubmit={async (t, flag) => { const r = await send('post', `/bank/statements/${reason.id}/close`, { note: t || null, allow_unmatched: flag }); toast.success('Đã chốt', r.message); setReason(null); refresh(); }} />}
        </>
    );
}

export default function BankPage() {
    return <FinanceFrame><BankPageInner /></FinanceFrame>;
}