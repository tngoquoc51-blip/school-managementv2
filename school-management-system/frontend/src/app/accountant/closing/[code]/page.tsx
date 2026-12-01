'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useState } from 'react';
import { api, PHASE, Phase, vnd, fmtDateTime, fmtDate, TERM, ACTION, ADJ_TYPE, hoursAgo } from '../_lib/cs';
import { Card, Chip, ErrorBox, Ico, ICON, Loading, Stat, Toast, useApi, useToast } from '../../periods/_components/ui';
import { ClosingNav, Crumb } from '../_components/Nav';
import { CheckList } from '../_components/CheckList';
import { Bridge, DailyChart, MethodBars } from '../_components/Charts';
import { CloseModal, ReopenModal } from '../_components/Modals';
import { PaymentsTab } from '../_components/PaymentsTab';
import { PrintSheet } from '../_components/Print';

type Tab = 'checks' | 'summary' | 'payments' | 'adjust' | 'log';

export default function PeriodDetail() {
    const { code } = useParams<{ code: string }>(); const toast = useToast();
    const { data, err, loading, reload } = useApi<any>(`closing/periods/${code}`);
    const [tab, setTab] = useState<Tab>('checks'); const [modal, setModal] = useState<'close' | 'reopen' | null>(null); const [ver, setVer] = useState<any>(null); const [busy, setBusy] = useState(false);
    if (loading && !data) return <div className="cs"><Loading text="Đang kiểm tra kỳ kế toán…" /></div>;
    if (err || !data) return <div className="cs"><ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} /></div>;
    const p = data.period, s = data.summary, v = data.verdict, closed = p.status === 'closed'; const phase = p.phase as Phase;
    const pct = Math.round((v.passed / Math.max(1, v.total)) * 100);
    const done = (msg: string) => { setModal(null); toast.ok(msg); reload(); };
    const verify = async () => { setBusy(true); try { const r = await api<any>(`closing/periods/${code}/verify`); setVer(r); r.verified ? toast.ok(r.message) : toast.fail(r.message); } catch (e: any) { toast.fail(e.message); } finally { setBusy(false); } };
    const vr = ver || data.verify;

    return (
        <div className="cs">
            <header className="pd-head">
                <div><Crumb items={['Kế toán', ['Khóa sổ kỳ kế toán', '/accountant/closing'], p.name]} />
                    <h1>{p.name} <Chip tone={PHASE[phase].tone}>{PHASE[phase].label}</Chip></h1>
                    <p>Năm học {p.fiscal_label} · {fmtDate(p.start_date)} – {fmtDate(p.end_date)}{closed ? ` · Khóa bởi ${p.closed_by_name} lúc ${fmtDateTime(p.closed_at)}` : ''}</p></div>
                <div className="pd-head-act">
                    {data.prev && <Link className="pd-btn ghost" href={`/accountant/closing/${data.prev.code}`}>‹ {data.prev.name}</Link>}{data.next && <Link className="pd-btn ghost" href={`/accountant/closing/${data.next.code}`}>{data.next.name} ›</Link>}
                    <button className="pd-btn ghost" onClick={() => window.print()}>In biên bản</button>
                    {closed ? <button className="pd-btn danger" disabled={!data.can.reopen} title={!data.can.reopen ? (data.reopen_blocked_by_later ? 'Phải mở lại các kỳ sau trước' : 'Chỉ Ban giám hiệu mới mở lại được') : ''} onClick={() => setModal('reopen')}>Mở lại kỳ</button>
                        : <button className="pd-btn" disabled={!data.can_close || !data.can.close} title={!data.can.close ? 'Bạn không có quyền khóa sổ' : !data.can_close ? 'Còn mục chặn khóa sổ' : ''} onClick={() => setModal('close')}>Khóa sổ kỳ này</button>}
                </div>
            </header>
            <ClosingNav />

            {closed ? (
                <div className={`pd-alert ${vr?.verified === false ? 'err' : 'info'}`}>
                    <div><b>{vr?.verified === false ? 'Cảnh báo toàn vẹn dữ liệu!' : 'Kỳ này đã khóa sổ'}</b> {vr?.message}<br /><span className="cs-fp">Dấu vân tay SHA-256: <code>{p.fingerprint}</code></span></div>
                    <button className="pd-btn ghost sm" disabled={busy} onClick={verify}>{busy ? 'Đang kiểm tra…' : 'Kiểm tra toàn vẹn'}</button>
                </div>
            ) : (
                <div className="cs-ready"><div className="ring" style={{ ['--p' as any]: pct }}><b>{pct}%</b></div>
                    <div><b>{v.blockers === 0 ? (phase === 'ongoing' ? 'Chưa hết kỳ' : 'Đủ điều kiện khóa sổ') : `Còn ${v.blockers} mục chặn khóa sổ`}</b><p>{v.passed}/{v.total} kiểm tra đạt{v.warnings ? ` · ${v.warnings} cảnh báo cần xác nhận khi khóa` : ''}. {PHASE[phase].hint}.</p></div></div>
            )}

            <div className="pd-stats five">
                <Stat label="Đã thu (xác nhận)" value={vnd(s.collected.amount)} hint={`${s.collected.count} phiếu${s.prev_collected ? ` · tháng trước ${vnd(s.prev_collected)}` : ''}`} tone="ok" icon={<Ico d={ICON.cash} />} />
                <Stat label="Chờ xác nhận" value={s.pending.count} hint={vnd(s.pending.amount)} tone={s.pending.count ? 'warn' : 'ok'} icon={<Ico d={ICON.hourglass} />} />
                <Stat label="Phát sinh phải thu" value={vnd(s.receivable.issued)} hint={`${s.receivable.issued_count} hóa đơn`} tone="info" icon={<Ico d={ICON.doc} />} />
                <Stat label="Công nợ cuối kỳ" value={vnd(s.receivable.closing)} hint={`Đầu kỳ ${vnd(s.receivable.opening)}`} tone="pri" icon={<Ico d={ICON.percent} />} />
                <Stat label="Bút toán điều chỉnh" value={s.adjustments} hint={s.receivable.adjust_cash ? vnd(s.receivable.adjust_cash) : 'Không có'} tone="mut" icon={<Ico d={ICON.check} />} />
            </div>

            <div className="pd-tabs solo cs-tabs" role="tablist">
                {([['checks', `Kiểm tra trước khi khóa`, v.blockers || undefined], ['summary', 'Số liệu kỳ'], ['payments', 'Phiếu thu'], ['adjust', 'Điều chỉnh', data.adjustments.length || undefined], ['log', 'Nhật ký']] as [Tab, string, number | undefined][]).map(([id, label, n]) => (
                    <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}{n ? <em>{n}</em> : null}</button>))}
            </div>

            {tab === 'checks' && <Card title={closed ? 'Kết quả kiểm tra lúc khóa sổ' : 'Kiểm tra tự động trước khi khóa'} right={<button className="pd-btn ghost sm" onClick={reload}>Kiểm tra lại</button>} pad={false}><CheckList checks={closed && data.snapshot ? data.snapshot.checks.map((c: any) => ({ ...c, detail: c.status === 'pass' ? 'Đạt khi khóa sổ.' : `${c.count} mục${c.amount ? ` · ${vnd(c.amount)}` : ''} (đã chấp nhận khi khóa sổ).` })) : data.checks} /></Card>}

            {tab === 'summary' && (
                <>
                    <div className="cs-two even"><Card title="Cầu nối công nợ"><Bridge r={s.receivable} /></Card><Card title="Thu theo phương thức"><MethodBars items={s.by_method} /></Card></div>
                    <div className="cs-two even"><Card title="Thu theo ngày"><DailyChart data={s.daily} /></Card>
                        <Card title="Thu theo khoản (loại hóa đơn)" pad={false}>{s.by_term.length === 0 ? <p className="pd-pad pd-muted">Chưa có.</p> : <table className="pd-table"><tbody>{s.by_term.map((t: any) => <tr key={t.term}><td><b>{TERM[t.term] || t.term}</b></td><td className="n">{t.count} phiếu</td><td className="n"><b>{vnd(t.amount)}</b></td></tr>)}</tbody></table>}</Card></div>
                </>
            )}

            {tab === 'payments' && <Card title="Phiếu thu trong kỳ"><PaymentsTab code={p.code} onErr={toast.fail} /></Card>}

            {tab === 'adjust' && (
                <Card title="Bút toán điều chỉnh liên quan" right={!closed && <Link className="pd-btn sm" href={`/accountant/closing/dieu-chinh?period=${p.code}`}>Tạo bút toán</Link>} pad={false}>
                    {data.adjustments.length === 0 ? <p className="pd-pad pd-muted">Chưa có bút toán điều chỉnh. Khi cần sửa sai kỳ đã khóa, hãy tạo bút toán vào kỳ đang mở thay vì sửa số cũ.</p> : <table className="pd-table"><tbody>{data.adjustments.map((a: any) => <tr key={a.id}><td><b className="pd-mono">{a.code}</b><small>{hoursAgo(a.created_at)} · {a.created_by_name}</small></td><td>{ADJ_TYPE[a.type]}</td><td>{a.reason}</td><td className="n"><b>{vnd(a.amount)}</b></td><td>{a.status === 'voided' ? <Chip tone="mut">Đã hủy</Chip> : <Chip tone="ok">Hiệu lực</Chip>}</td></tr>)}</tbody></table>}
                </Card>
            )}

            {tab === 'log' && <Card title="Nhật ký của kỳ" pad={false}>{data.log.length === 0 ? <p className="pd-pad pd-muted">Chưa có hoạt động.</p> : <ul className="cs-log">{data.log.map((x: any) => <li key={x.id}><Chip tone={ACTION[x.action]?.tone || 'mut'}>{ACTION[x.action]?.label || x.action}</Chip><div><b>{x.actor_name}</b> · {x.detail}<small>{fmtDateTime(x.created_at)}</small></div></li>)}</ul>}</Card>}

            {modal === 'close' && <CloseModal data={data} onClose={() => setModal(null)} onDone={done} onErr={toast.fail} />}
            {modal === 'reopen' && <ReopenModal data={data} onClose={() => setModal(null)} onDone={done} onErr={toast.fail} />}
            <PrintSheet data={data} />
            <Toast t={toast.t} clear={toast.clear} />
        </div>
    );
}