'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Card, Chip, Empty, ErrorBox, Field, Icon, Modal, Pager, ReasonDialog, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import PayDialog from '../components/PayDialog';
import { usePay } from '../ctx';
import { PSTATUS, STEPS, fmtDT, monthLabel, num, short, vnd } from '../format';
import type { PeriodRow, SlipPage } from '../types';

const PER = 15;

export default function PeriodsTab() {
    const pay = usePay(); const toast = useToast(); const list = useAsync<PeriodRow[]>(); const sl = useAsync<SlipPage>();
    const [sel, setSel] = useState<number | null>(null); const [q, setQ] = useState(''); const [subject, setSubject] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
    const [create, setCreate] = useState(false); const [reopen, setReopen] = useState(false); const [payAll, setPayAll] = useState(false); const [busy, setBusy] = useState('');

    const loadList = () => list.run(async () => { const r = await payApi.periods(); setSel((c) => (c && r.some((p) => p.id === c) ? c : r[0]?.id ?? null)); return r; });
    useEffect(() => { loadList(); }, [pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const cur = list.data?.find((p) => p.id === sel) ?? null;
    const loadSlips = () => { if (!sel || !cur || cur.headcount === 0) { sl.setData(null); return; } sl.run(() => payApi.slips(sel, { q, subject_id: subject, status }, page, PER)); };
    useEffect(() => { const t = setTimeout(loadSlips, q ? 250 : 0); return () => clearTimeout(t); }, [sel, cur?.headcount, cur?.status, cur?.paid_count, q, subject, status, page, pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { setPage(1); }, [sel, q, subject, status]);

    const act = async (key: string, fn: () => Promise<{ message: string }>) => {
        setBusy(key);
        try { const r = await fn(); toast('ok', r.message); pay.reload(); } catch (e) { toast('err', errorMessage(e)); } finally { setBusy(''); }
    };
    const calc = () => act('calc', async () => {
        const r = await payApi.calculate(cur!.id);
        const w = r.data.warnings;
        if (w.unverified || w.no_bank) toast('info', `Lưu ý: ${w.unverified} hồ sơ chưa đối chiếu, ${w.no_bank} giáo viên chưa có số tài khoản.`);
        return r;
    });
    const del = () => { if (cur && window.confirm(`Xóa bảng lương tháng ${monthLabel(cur.month)}? Toàn bộ phiếu đã tính sẽ bị xóa.`)) act('del', () => payApi.delPeriod(cur.id)); };
    const step = cur ? PSTATUS[cur.status].step : 0;

    if (list.error) return <ErrorBox message={list.error} onRetry={loadList} />;
    if (!list.data) return <div className={s.stack}><Skeleton h={90} /><Skeleton h={360} /></div>;
    return (
        <div className={s.stack}>
            <Card title="Các kỳ lương" sub="Mỗi tháng một bảng lương: Tạo kỳ → Tính lương → Hiệu trưởng duyệt → Chi lương" right={pay.me.can_write ? <button className={`${s.btn} ${s.primary}`} onClick={() => setCreate(true)}><Icon name="plus" size={15} /> Tạo bảng lương</button> : undefined}>
                {list.data.length === 0 ? <Empty icon="wallet" title="Chưa có bảng lương nào" hint="Bấm Tạo bảng lương để bắt đầu kỳ lương đầu tiên." /> : (
                    <div className={s.classGrid}>{list.data.map((p) => (
                        <button key={p.id} className={`${s.classCard} ${p.id === sel ? s.stOn : ''}`} onClick={() => setSel(p.id)} style={p.id === sel ? { borderColor: 'var(--blue)', boxShadow: '0 0 0 2px rgba(14,118,184,.18)' } : undefined}>
                            <div className={s.classTop}><b>Tháng {monthLabel(p.month)}</b><Chip tone={PSTATUS[p.status].tone}>{PSTATUS[p.status].label}</Chip></div>
                            <div className={s.classFoot}><span>{p.headcount ? `${p.headcount} giáo viên` : 'Chưa tính'}</span><b>{p.headcount ? short(p.net) + 'đ' : '—'}</b></div>
                        </button>
                    ))}</div>
                )}
            </Card>

            {cur && (<>
                <Card title={`Bảng lương tháng ${monthLabel(cur.month)}`} sub={`Tạo bởi ${cur.created_by} · ${fmtDT(cur.created_at)}${cur.approved_by ? ` · Duyệt bởi ${cur.approved_by}` : ''}`}
                      right={<div className={s.btnRow} style={{ marginTop: 0 }}>
                          {pay.me.can_write && (cur.status === 'draft' || cur.status === 'calculated') && <button className={`${s.btn} ${s.primary}`} disabled={!!busy} onClick={calc}><Icon name="refresh" size={15} /> {busy === 'calc' ? 'Đang tính…' : cur.status === 'draft' ? 'Tính lương' : 'Tính lại'}</button>}
                          {pay.me.can_approve && cur.status === 'calculated' && <button className={`${s.btn} ${s.primary}`} disabled={!!busy} onClick={() => act('ap', () => payApi.approve(cur.id))}><Icon name="check" size={15} /> Duyệt bảng lương</button>}
                          {pay.me.can_approve && cur.status === 'approved' && cur.paid_count === 0 && <button className={s.btn} onClick={() => setReopen(true)}><Icon name="back" size={15} /> Mở lại</button>}
                          {pay.me.can_write && cur.status === 'approved' && <button className={`${s.btn} ${s.primary}`} onClick={() => setPayAll(true)}><Icon name="wallet" size={15} /> Chi lương hàng loạt</button>}
                          {cur.headcount > 0 && <button className={s.btn} onClick={() => payApi.exportSlips(cur.id).catch((e) => toast('err', errorMessage(e)))}><Icon name="download" size={15} /> Xuất CSV</button>}
                          {pay.me.can_write && (cur.status === 'draft' || cur.status === 'calculated') && <button className={`${s.btn} ${s.btnDanger}`} disabled={!!busy} onClick={del}><Icon name="trash" size={15} /> Xóa kỳ</button>}
                      </div>}>
                    <ol style={{ display: 'flex', gap: 8, listStyle: 'none', padding: 0, margin: '0 0 14px', flexWrap: 'wrap' }}>
                        {STEPS.map((t, i) => (
                            <li key={t} style={{ flex: '1 1 150px', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 12, background: i <= step ? 'var(--okBg)' : 'var(--muteBg)', color: i <= step ? 'var(--ok)' : 'var(--mut)', fontWeight: 600 }}>
                                <Icon name={i <= step ? 'check' : 'clock'} size={16} />{t}
                            </li>
                        ))}
                    </ol>
                    {cur.status === 'calculated' && !pay.me.can_approve && <div className={s.infoLine}><Icon name="info" size={15} /> Bảng lương đã tính, đang chờ Hiệu trưởng duyệt. Tài khoản của bạn không có quyền duyệt.</div>}
                    <div className={s.miniStats}>
                        <div><em>Số phiếu lương</em><b>{cur.headcount}</b><small>{cur.paid_count} đã chi</small></div>
                        <div><em>Tổng thu nhập</em><b>{short(cur.gross)}đ</b><small>{vnd(cur.gross)}</small></div>
                        <div><em>Bảo hiểm + thuế</em><b>{short(cur.insurance + cur.pit)}đ</b><small>BH {short(cur.insurance)} · thuế {short(cur.pit)}</small></div>
                        <div><em>Thực lĩnh</em><b>{short(cur.net)}đ</b><small>{vnd(cur.net)}</small></div>
                    </div>
                </Card>

                <Card title="Phiếu lương từng giáo viên" sub="Bấm một dòng để xem chi tiết, in phiếu hoặc ghi nhận chi" flush>
                    <div className={s.filters} style={{ padding: '14px 16px 0' }}>
                        <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Tìm tên hoặc mã giáo viên…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                        <select className={s.input} value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Tổ bộ môn"><option value="">Tất cả bộ môn</option>{pay.lk.subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                        <select className={s.input} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Tình trạng chi"><option value="">Mọi tình trạng</option><option value="calculated">Chưa chi</option><option value="paid">Đã chi</option></select>
                    </div>
                    {cur.headcount === 0 ? <Empty icon="wallet" title="Bảng lương chưa có phiếu" hint="Kiểm tra chấm công, thưởng, khấu trừ rồi bấm Tính lương." /> : sl.error ? <ErrorBox message={sl.error} onRetry={loadSlips} /> : !sl.data ? <Skeleton h={320} /> : sl.data.items.length === 0 ? <Empty title="Không có phiếu phù hợp" /> : (<>
                        <div className={s.tableWrap}><table className={s.table}>
                            <thead><tr><th>Giáo viên</th><th className={s.r}>Hệ số</th><th className={s.r}>Tổng thu nhập</th><th className={s.r}>Bảo hiểm</th><th className={s.r}>Thuế</th><th className={s.r}>Khấu trừ khác</th><th className={s.r}>Thực lĩnh</th><th>Chi</th></tr></thead>
                            <tbody>{sl.data.items.map((r) => (
                                <tr key={r.id} className={s.click} onClick={() => pay.openSlip(r.id)}>
                                    <td><b>{r.full_name}</b><small className={s.sub}>{r.code} · {r.subject ?? '—'}{Number(r.unpaid_days) > 0 ? ` · nghỉ KL ${Number(r.unpaid_days)} ngày` : ''}{r.ot_pay > 0 ? ' · dạy vượt giờ' : ''}</small></td>
                                    <td className={s.r}>{String(Number(r.coefficient)).replace('.', ',')}</td><td className={s.r}>{num(r.gross)}</td><td className={s.r}>{num(r.insurance)}</td><td className={s.r}>{num(r.pit)}</td><td className={s.r}>{r.other_deduct ? num(r.other_deduct) : '—'}</td>
                                    <td className={s.r}><b>{num(r.net)}</b></td><td><Chip tone={r.status === 'paid' ? 'ok' : 'mute'}>{r.status === 'paid' ? 'Đã chi' : 'Chưa chi'}</Chip></td>
                                </tr>))}
                            <tr><td><b>Tổng ({sl.data.total} phiếu)</b></td><td /><td className={s.r}><b>{num(sl.data.sum.gross)}</b></td><td className={s.r}><b>{num(sl.data.sum.insurance)}</b></td><td className={s.r}><b>{num(sl.data.sum.pit)}</b></td><td /><td className={s.r}><b>{num(sl.data.sum.net)}</b></td><td /></tr></tbody>
                        </table></div>
                        <Pager page={page} per={PER} total={sl.data.total} onPage={setPage} />
                    </>)}
                </Card>
            </>)}

            {create && <CreateDialog existing={list.data.map((p) => p.month)} onClose={() => setCreate(false)} onDone={() => { setCreate(false); pay.reload(); }} />}
            {reopen && cur && <ReasonDialog title="Mở lại bảng lương" sub={`Tháng ${monthLabel(cur.month)} sẽ về trạng thái Đã tính để điều chỉnh`} label="Lý do mở lại" cta="Mở lại bảng lương" onClose={() => setReopen(false)}
                                            onSubmit={async (reason) => { const r = await payApi.reopen(cur.id, reason); toast('ok', r.message); setReopen(false); pay.reload(); }} />}
            {payAll && cur && <PayDialog title="Chi lương hàng loạt" sub={`Tháng ${monthLabel(cur.month)} · ${cur.headcount - cur.paid_count} phiếu · ${vnd(cur.net)}`} cta="Xác nhận đã chi" onClose={() => setPayAll(false)}
                                         onSubmit={async (m, ref) => { const r = await payApi.payAll(cur.id, m, ref); toast('ok', `Đã ghi nhận chi lương ${r.data.paid} phiếu`); setPayAll(false); pay.reload(); }} />}
        </div>
    );
}

function CreateDialog({ existing, onClose, onDone }: { existing: string[]; onClose: () => void; onDone: () => void }) {
    const pay = usePay(); const toast = useToast();
    const options = pay.lk.months.filter((m) => !existing.includes(m.value));
    const [month, setMonth] = useState(options.find((m) => m.value <= new Date().toISOString().slice(0, 7))?.value ?? options[0]?.value ?? ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { setBusy(true); setErr(''); try { const r = await payApi.createPeriod(month); toast('ok', r.message); onDone(); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title="Tạo bảng lương" sub="Hệ thống sẽ tính từ hồ sơ lương, thời khóa biểu, chấm công và điều chỉnh của tháng đã chọn" onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy || !month} onClick={go}>{busy ? 'Đang tạo…' : 'Tạo bảng lương'}</button></>}>
            {options.length === 0 ? <p className={s.muted}>Mọi tháng gần đây đã có bảng lương.</p> : <Field label="Tháng lương"><select className={s.input} value={month} onChange={(e) => setMonth(e.target.value)}>{options.map((m) => <option key={m.value} value={m.value}>Tháng {m.label}</option>)}</select></Field>}
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}