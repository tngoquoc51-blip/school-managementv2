'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React from 'react';
import { PHASE, Phase, vnd, vndShort, hoursAgo, ACTION } from './_lib/cs';
import { Card, Chip, ErrorBox, Ico, ICON, Loading, Stat, Toast, useApi, useToast } from '../periods/_components/ui';
import { ClosingNav, Crumb } from './_components/Nav';

const MONTHS = [9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8]; // tháng trong năm học
const codeOf = (label: string, m: number) => { const y = Number(label.slice(0, 4)); return `${m >= 9 ? y : y + 1}-${String(m).padStart(2, '0')}`; };

/** Khóa sổ kỳ kế toán: bước tiếp theo, bản đồ khóa sổ theo năm học, danh sách kỳ. Dữ liệu thật từ /api/kt/closing/*. */
export default function ClosingHome() {
    const router = useRouter(); const toast = useToast();
    const { data, err, loading, reload } = useApi<any>('closing/overview');
    if (loading && !data) return <div className="cs"><Loading text="Đang kiểm tra các kỳ kế toán…" /></div>;
    if (err || !data) return <div className="cs"><ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} /></div>;
    const { kpi, periods, fiscal, log, settings } = data; const asc: any[] = [...periods].reverse();
    const next = asc.find((p) => p.status === 'open');
    const sequential = settings.close_sequential === '1';
    // Khóa tuần tự: chỉ kỳ cũ nhất đang mở là "việc phải làm ngay"; các kỳ sau xếp hàng chờ (tránh báo đỏ hàng loạt).
    const eff = (p: any): Phase => (p.status === 'closed' ? 'closed' : sequential && next && p.code !== next.code && p.phase !== 'ongoing' ? 'waiting' : p.phase);
    const queue = asc.filter((p) => p.status === 'open' && p.phase !== 'ongoing');
    const byCode: Record<string, any> = Object.fromEntries(periods.map((p: any) => [p.code, p]));
    const pct = Math.round((kpi.closed / Math.max(1, kpi.periods)) * 100);
    const open = (code: string) => router.push(`/accountant/closing/${code}`);
    const nextReady = next && next.blockers === 0 && next.phase !== 'ongoing';

    return (
        <div className="cs">
            <header className="pd-head">
                <div><Crumb items={['Kế toán', 'Khóa sổ kỳ kế toán']} /><h1>Khóa sổ kỳ kế toán</h1>
                    <p>Chốt số liệu thu học phí theo từng tháng: kiểm tra tự động, khóa sổ có kiểm soát, phát hiện số liệu bị sửa sau khi khóa. Mỗi lần khóa, mở lại đều được ghi nhật ký.</p></div>
            </header>
            <ClosingNav />

            <div className="cs-top">
                <section className={`cs-next ${nextReady ? 'go' : next ? 'todo' : 'done'}`} aria-label="Bước tiếp theo">
                    <span className="eyebrow">{next ? 'Bước tiếp theo' : 'Hoàn tất'}</span>
                    {next ? (
                        <>
                            <h2>{nextReady ? `Khóa sổ ${next.name}` : `Chuẩn bị khóa ${next.name}`}</h2>
                            <p>{nextReady ? 'Kỳ này đủ điều kiện khóa sổ. Kiểm tra lần cuối rồi khóa.' : next.phase === 'ongoing' ? 'Kỳ đang diễn ra, chưa thể khóa. Quay lại sau khi hết tháng.' : next.blocker_labels.length ? `Còn ${next.blockers} mục chặn: ${next.blocker_labels.join('; ')}.` : 'Đang kiểm tra…'}</p>
                            <div className="cs-prog" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Tiến độ khóa sổ"><span style={{ width: `${pct}%` }} /></div>
                            <small>{kpi.closed}/{kpi.periods} kỳ đã khóa{queue.length > 1 ? ` · ${queue.length - 1} kỳ đang xếp hàng sau kỳ này` : ''}</small>
                            <div className="acts"><Link className="pd-btn" href={`/accountant/closing/${next.code}`}>{nextReady ? 'Mở kỳ để khóa sổ' : 'Xem việc cần xử lý'}</Link>
                                {queue.length > 1 && <span className="steps">{queue.slice(0, 4).map((p, i) => <i key={p.code} title={p.name} className={i === 0 ? 'on' : ''}>{i + 1}</i>)}{queue.length > 4 && <em>+{queue.length - 4}</em>}</span>}</div>
                        </>
                    ) : <><h2>Tất cả kỳ đã khóa sổ</h2><p>Không còn kỳ nào cần chốt. Khi sang tháng mới hệ thống tự thêm kỳ mới.</p></>}
                </section>
                <div className="pd-stats cs-kpis">
                    <Stat label="Đã khóa sổ" value={`${kpi.closed}/${kpi.periods}`} hint={kpi.last_closed ? `Gần nhất: ${kpi.last_closed}` : 'Chưa khóa kỳ nào'} tone={kpi.closed ? 'ok' : 'mut'} icon={<Ico d={ICON.check} />} />
                    <Stat label="Hàng đợi khóa sổ" value={queue.length} hint={sequential ? 'Khóa lần lượt từ kỳ cũ nhất' : 'Đã hết kỳ, chưa khóa'} tone={queue.length ? 'warn' : 'ok'} icon={<Ico d={ICON.alert} />} />
                    <Stat label="Phiếu chờ xác nhận" value={kpi.pending_total} hint="Chặn khóa kỳ liên quan" tone={kpi.pending_total ? 'warn' : 'ok'} icon={<Ico d={ICON.hourglass} />} />
                    <Stat label="Tổng thu đã xác nhận" value={vndShort(kpi.collected_total)} hint="Mọi kỳ" tone="pri" icon={<Ico d={ICON.cash} />} />
                </div>
            </div>

            <Card title="Bản đồ khóa sổ theo năm học" right={<span className="cs-legend"><i className="c" />Đã khóa<i className="r" />Sẵn sàng<i className="w" />Chờ kỳ trước<i className="e" />Quá hạn<i className="o" />Đang diễn ra</span>}>
                <div className="cs-mx" role="grid" aria-label="Bản đồ khóa sổ">
                    <div className="mx-h"><span /> {MONTHS.map((m) => <b key={m}>Th{m}</b>)}</div>
                    {fiscal.map((fy: any) => (
                        <div key={fy.label} className="mx-row">
                            <div className="mx-l"><b>{fy.label}</b><small>{fy.closed}/{fy.periods} đã khóa</small></div>
                            {MONTHS.map((m) => {
                                const p = byCode[codeOf(fy.label, m)];
                                if (!p) return <div key={m} className="mx-c empty" title="Không phát sinh thu trong tháng này"><span>—</span></div>;
                                const st = eff(p);
                                return (
                                    <button key={m} className={`mx-c ${st}`} onClick={() => open(p.code)} title={`${p.name} — ${PHASE[st].label}${p.collected ? ` · thu ${vnd(p.collected)}` : ''}`}>
                                        <span className="ic" aria-hidden>{st === 'closed' ? '🔒' : st === 'waiting' ? '⏳' : st === 'ongoing' ? '●' : st === 'ready' ? '✔' : '!'}</span>
                                        <span className="v">{p.collected ? vndShort(p.collected) : '—'}</span>
                                        {p.status === 'open' && p.blockers > 0 && st !== 'waiting' && <em>{p.blockers}</em>}
                                    </button>
                                );
                            })}
                        </div>
                    ))}
                </div>
                <p className="cs-hint">Ô trống: tháng không có phát sinh. Số nhỏ màu đỏ là số mục đang chặn khóa sổ. Bấm vào một ô để mở kỳ.</p>
            </Card>

            <div className="cs-two">
                <Card title="Danh sách kỳ kế toán" pad={false}>
                    <div className="pd-tw"><table className="pd-table"><thead><tr><th>Kỳ</th><th>Trạng thái</th><th className="n">Đã thu</th><th>Chờ xác nhận</th><th>Kiểm tra</th><th /></tr></thead>
                        <tbody>{periods.map((p: any) => { const st = eff(p); const primary = p.code === next?.code && nextReady; return (
                            <tr key={p.code}><td><b>{p.name}</b><small>Năm học {p.fiscal_label}</small></td>
                                <td><Chip tone={PHASE[st].tone}>{PHASE[st].label}</Chip>{p.reopen_count > 0 && <small>Đã mở lại {p.reopen_count} lần</small>}</td>
                                <td className="n"><b>{vnd(p.collected)}</b><small>{p.payments} phiếu</small></td>
                                <td>{p.pending ? <Chip tone="warn">{p.pending} phiếu</Chip> : <span className="pd-muted">—</span>}</td>
                                <td>{p.status === 'closed' ? <small>Khóa bởi {p.closed_by_name}</small> : st === 'waiting' ? <small>Chờ khóa {next?.name}</small> : <><Chip tone={p.blockers ? 'err' : 'ok'}>{p.blockers ? `${p.blockers} mục chặn` : 'Không bị chặn'}</Chip>{p.warnings > 0 && <small>{p.warnings} cảnh báo</small>}</>}</td>
                                <td className="n"><Link className={`pd-btn ${primary ? '' : 'ghost'} sm`} href={`/accountant/closing/${p.code}`}>{p.status === 'closed' ? 'Xem' : primary ? 'Khóa sổ' : 'Kiểm tra'}</Link></td></tr>); })}</tbody></table></div>
                </Card>
                <Card title="Hoạt động gần đây" right={<Link href="/accountant/closing/nhat-ky" className="pd-link">Xem tất cả</Link>} pad={false}>
                    {log.length === 0 ? <p className="pd-pad pd-muted">Chưa có hoạt động nào. Mọi lần khóa sổ, mở lại, điều chỉnh sẽ hiện ở đây.</p> : <ul className="cs-log">{log.map((x: any) => <li key={x.id}><Chip tone={ACTION[x.action]?.tone || 'mut'}>{ACTION[x.action]?.label || x.action}</Chip><div><b>{x.actor_name}</b> · {x.detail}<small>{hoursAgo(x.created_at)}</small></div></li>)}</ul>}
                </Card>
            </div>
            <Toast t={toast.t} clear={toast.clear} />
        </div>
    );
}