'use client';

import { useState } from 'react';
import { Btn, Empty, Icon, Segmented, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import { exportStatementCsv, printStatement } from './exportLg';
import { api, fmtDT, KIND, LgError, signed, Statement as St, toISO, vnd } from './lib';

type Preset = 'month' | 'last' | 'q' | 'year' | 'custom';
function range(p: Preset): [string, string] {
    const t = new Date();
    if (p === 'month') return [toISO(new Date(t.getFullYear(), t.getMonth(), 1)), toISO(t)];
    if (p === 'last') return [toISO(new Date(t.getFullYear(), t.getMonth() - 1, 1)), toISO(new Date(t.getFullYear(), t.getMonth(), 0))];
    if (p === 'q') return [toISO(new Date(t.getFullYear(), t.getMonth() - 2, 1)), toISO(t)];
    return [toISO(new Date(t.getMonth() >= 7 ? t.getFullYear() : t.getFullYear() - 1, 7, 1)), toISO(t)];
}

export default function Statement() {
    const { toast } = useFeedback();
    const [p, setP] = useState<Preset>('month');
    const [[from, to], setR] = useState<[string, string]>(range('month'));
    const [data, setData] = useState<St | null>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    const pick = (x: Preset) => { setP(x); if (x !== 'custom') setR(range(x)); };
    const run = async () => {
        setBusy(true); setErr('');
        try { setData(await api.statement(from, to)); } catch (e) { setErr(e instanceof LgError ? e.message : 'Không lập được sao kê.'); } finally { setBusy(false); }
    };

    return (
        <div className="lg-st">
            <section className="lg-panel">
                <header><h3><Icon n="file" s={18} />Lập sao kê giao dịch</h3></header>
                <p className="lg-mu">Sao kê có số dư ví đầu kỳ, cuối kỳ và số dư sau từng giao dịch ví. Dùng để đối chiếu với phụ huynh hoặc nhà trường.</p>
                <Segmented value={p} onChange={pick} options={[{ v: 'month', label: 'Tháng này' }, { v: 'last', label: 'Tháng trước' }, { v: 'q', label: '3 tháng' }, { v: 'year', label: 'Từ đầu năm học' }, { v: 'custom', label: 'Tùy chọn' }]} />
                <div className="lg-adv"><label><span>Từ ngày</span><input type="date" value={from} onChange={(e) => { setP('custom'); setR([e.target.value, to]); }} /></label>
                    <label><span>Đến ngày</span><input type="date" value={to} onChange={(e) => { setP('custom'); setR([from, e.target.value]); }} /></label>
                    <Btn kind="primary" icon="list" busy={busy} onClick={run}>Lập sao kê</Btn></div>
            </section>
            {err ? <Empty icon="alert" title="Không lập được sao kê" text={err} /> : busy ? <Skeleton rows={3} h={70} /> : data && (
                <>
                    <section className="lg-stats">
                        <div className="lg-stat"><span>Số dư ví đầu kỳ</span><b>{vnd(data.opening_balance)}</b></div>
                        <div className="lg-stat ok"><span>Tiền vào ví</span><b>{vnd(data.wallet_in)}</b></div>
                        <div className="lg-stat bad"><span>Tiền ra khỏi ví</span><b>{vnd(data.wallet_out)}</b></div>
                        <div className="lg-stat"><span>Số dư ví cuối kỳ</span><b>{vnd(data.closing_balance)}</b></div>
                        <div className="lg-stat ok"><span>Học phí đã nộp</span><b>{vnd(data.fee_paid)}</b></div>
                    </section>
                    <div className="lg-sumbar"><span><b>{data.rows.length}</b> giao dịch trong kỳ</span><span className="lg-grow" />
                        <Btn size="sm" icon="download" onClick={() => exportStatementCsv(data)}>Xuất CSV</Btn>
                        <Btn size="sm" kind="primary" icon="print" onClick={() => { if (!printStatement(data)) toast({ tone: 'warn', title: 'Trình duyệt chặn cửa sổ in', text: 'Hãy cho phép cửa sổ bật lên rồi thử lại.' }); }}>In / Lưu PDF</Btn></div>
                    {data.rows.length === 0 ? <Empty icon="inbox" title="Không có giao dịch trong kỳ" /> : (
                        <div className="lg-tablewrap"><table className="lg-table"><thead><tr><th>Thời gian</th><th>Nội dung</th><th>Trạng thái</th><th className="n">Số tiền</th><th className="n">Số dư ví</th></tr></thead>
                            <tbody>{data.rows.map((r) => (
                                <tr key={r.key}><td>{fmtDT(r.at)}</td><td><b>{r.title}</b><em>{KIND[r.kind].label} · {r.subtitle}</em></td><td><span className={`lg-badge ${r.status}`}><i />{r.status_label}</span></td>
                                    <td className={`n lg-amt ${r.direction} ${r.status}`}>{signed(r)}</td><td className="n">{r.balance_after != null ? vnd(r.balance_after) : '—'}</td></tr>
                            ))}</tbody></table></div>
                    )}
                </>
            )}
        </div>
    );
}