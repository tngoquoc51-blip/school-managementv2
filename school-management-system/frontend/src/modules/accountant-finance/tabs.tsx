'use client';

import Link from 'next/link';
import { DependencyList, ReactNode, useCallback, useEffect, useState } from 'react';
import { errMsg, get, send } from './api';
import { CHANNEL_LABEL, fdate, fdt, METHOD_LABEL, num, TERM_LABEL, vnd } from './format';
import { useSession } from './session';
import { notifyChanged } from './Shell';
import { useToast } from './Toast';
import type {
    DebtNote, Detail, Dispute, Invoice, Payment, Reminder, TimelineEvent, Wallet, Waiver,
} from './types';
import { ReasonModal, ReplyModal, QrBox, WaiverModal } from './modals';
import { Bar, Empty, FinChip, Icon, InvChip, PayChip, Ring, Skeleton, StChip } from './ui';

function useLoad<T>(fn: () => Promise<T>, deps: DependencyList) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const reload = useCallback(() => {
        setLoading(true); setError('');
        fn().then(setData).catch((e) => setError(errMsg(e))).finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    useEffect(reload, [reload]);
    return { data, loading, error, reload };
}

function Box({ loading, error, reload, children }: { loading: boolean; error: string; reload: () => void; children: ReactNode }) {
    if (error) return <div className="fx-card"><Empty icon="alert" title="Không tải được dữ liệu" text={error} action={<button className="fx-btn pri" onClick={reload}>Thử lại</button>} /></div>;
    if (loading) return <div className="fx-card fx-pad fx-col"><Skeleton h={28} w="40%" /><Skeleton h={60} /><Skeleton h={60} /><Skeleton h={60} /></div>;
    return <>{children}</>;
}

const Info = ({ l, v }: { l: string; v?: string | number | null }) => <><dt>{l}</dt><dd>{v || v === 0 ? v : <span className="fx-muted">—</span>}</dd></>;

/* ============================== TỔNG QUAN ============================== */
export function OverviewTab({ d, invoices, onYear, onOpenInvoice, onCollect }: {
    d: Detail; invoices: Invoice[]; onYear: (id: number) => void; onOpenInvoice: (id: number) => void; onCollect: (id?: number) => void;
}) {
    const { meta, canWrite } = useSession();
    const p = d.profile; const s = d.summary;
    const open = invoices.filter((i) => i.school_year_id === d.year_id && i.outstanding > 0);
    const phoneCall = (n: string | null) => n ? <a href={`tel:${n}`} style={{ color: 'var(--brand)' }}>{n}</a> : null;
    return (
        <div className="fx-grid fx-g-main fx-pane">
            <div className="fx-col">
                <div className="fx-card fx-pad">
                    <div className="fx-between" style={{ marginBottom: 14 }}><span className="fx-h2">Hóa đơn cần thu năm học này</span><span className="fx-muted fx-small">{open.length} hóa đơn</span></div>
                    {open.length === 0 ? <Empty icon="check" title="Không còn khoản nào phải thu" text="Học sinh đã đóng đủ các hóa đơn của năm học này." /> : (
                        <div className="fx-col" style={{ gap: 10 }}>
                            {open.map((i) => (
                                <div key={i.id} className="fx-item" style={{ alignItems: 'center', cursor: 'pointer' }} onClick={() => onOpenInvoice(i.id)}>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <b>{i.title}</b>
                                        <div className="fx-muted fx-small">{i.code} · {TERM_LABEL[i.term] || i.term} · hạn {fdate(i.due_date)}</div>
                                        <div style={{ marginTop: 6, maxWidth: 260 }}><Bar pct={i.total ? (i.paid / i.total) * 100 : 0} /></div>
                                    </div>
                                    <div className="fx-right"><b className="fx-num" style={{ color: i.overdue_days ? 'var(--bad)' : 'var(--warn)' }}>{vnd(i.outstanding)}</b><div><InvChip s={i.state} /></div></div>
                                    {canWrite && i.payable > 0 && <button className="fx-btn sm ok" onClick={(e) => { e.stopPropagation(); onCollect(i.id); }}>Thu</button>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <div className="fx-card" style={{ overflow: 'hidden' }}>
                    <div className="fx-pad fx-between"><span className="fx-h2">Công nợ qua các năm học</span></div>
                    <div className="fx-tw"><table className="fx-table"><thead><tr><th>Năm học</th><th>Lớp</th><th className="fx-r">Phải thu</th><th className="fx-r">Đã thu</th><th className="fx-r">Còn nợ</th><th>Tình trạng</th></tr></thead>
                        <tbody>{d.years.map((y) => (
                            <tr key={y.year_id} className="click" onClick={() => onYear(y.year_id)} style={y.year_id === d.year_id ? { background: 'color-mix(in srgb,var(--brand) 8%,var(--card))' } : undefined}>
                                <td><b>{y.label}</b>{y.year_id === d.year_id && <span className="fx-tag" style={{ marginLeft: 8 }}>đang xem</span>}</td><td>{y.class_name || '—'}</td>
                                <td className="fx-r fx-num">{vnd(y.total)}</td><td className="fx-r fx-num">{vnd(y.paid)}</td>
                                <td className="fx-r fx-num fx-strong" style={{ color: y.debt ? 'var(--bad)' : 'var(--ok)' }}>{vnd(y.debt)}</td><td><FinChip s={y.fin_status} /></td>
                            </tr>))}</tbody></table>
                        {d.years.length === 0 && <Empty title="Chưa có hóa đơn nào" />}
                    </div>
                </div>
                {s.debt > 0 && <QrBox bank={meta.bank} amount={s.debt} content={`HP ${d.student.code}`} />}
            </div>

            <div className="fx-col">
                <div className="fx-card fx-pad fx-row" style={{ gap: 18 }}>
                    <Ring pct={s.rate} color={s.rate >= 80 ? '#10b981' : s.rate >= 40 ? '#f59e0b' : '#f43f5e'} />
                    <div><div className="fx-h2">Tỷ lệ đã thu</div><div className="fx-muted">{vnd(s.paid)} / {vnd(s.total)}</div>
                        {d.waiver_percent > 0 && <span className="fx-tag g" style={{ marginTop: 8 }}>Miễn giảm {d.waiver_percent}%</span>}</div>
                </div>
                <div className="fx-card fx-pad">
                    <div className="fx-h2" style={{ marginBottom: 12 }}>Thông tin học sinh</div>
                    <dl className="fx-dl">
                        <Info l="Họ tên" v={d.student.full_name} /><Info l="Mã học sinh" v={d.student.code} /><Info l="Lớp" v={d.class?.name} />
                        <Info l="Giới tính" v={d.student.gender} /><Info l="Ngày sinh" v={fdate(d.student.birth_date)} /><Info l="Năm nhập học" v={d.student.admission_year} />
                        <Info l="Dân tộc" v={p?.ethnicity} /><Info l="Địa chỉ" v={p?.current_address || p?.permanent_address} />
                    </dl>
                </div>
                <div className="fx-card fx-pad">
                    <div className="fx-h2" style={{ marginBottom: 12 }}>Liên hệ phụ huynh</div>
                    {!p ? <span className="fx-muted">Chưa có hồ sơ liên hệ.</span> : (
                        <dl className="fx-dl">
                            <Info l="Cha" v={p.father_name ? `${p.father_name}${p.father_job ? ' · ' + p.father_job : ''}` : null} />
                            <dt>SĐT cha</dt><dd>{phoneCall(p.father_phone) || <span className="fx-muted">—</span>}</dd>
                            <Info l="Mẹ" v={p.mother_name ? `${p.mother_name}${p.mother_job ? ' · ' + p.mother_job : ''}` : null} />
                            <dt>SĐT mẹ</dt><dd>{phoneCall(p.mother_phone) || <span className="fx-muted">—</span>}</dd>
                            {p.guardian_name && <><Info l="Người giám hộ" v={`${p.guardian_name}${p.guardian_relation ? ' (' + p.guardian_relation + ')' : ''}`} /><dt>SĐT giám hộ</dt><dd>{phoneCall(p.guardian_phone) || '—'}</dd></>}
                            <dt>SĐT học sinh</dt><dd>{phoneCall(p.phone) || <span className="fx-muted">—</span>}</dd>
                        </dl>
                    )}
                    {p && !p.father_phone && !p.mother_phone && !p.phone && <div className="fx-alert info" style={{ marginTop: 12 }}><Icon name="shield" /><div className="grow fx-small">Số điện thoại được lưu mã hóa. Nếu không hiển thị, hãy dùng đúng <b>APP_KEY</b> của hệ thống đã tạo dữ liệu.</div></div>}
                </div>
                <div className="fx-card fx-pad">
                    <div className="fx-h2" style={{ marginBottom: 12 }}>Tài khoản học sinh</div>
                    {d.account ? <dl className="fx-dl"><Info l="Tên đăng nhập" v={d.account.username} /><Info l="Email" v={d.account.email} /><Info l="Trạng thái" v={d.account.status} /><Info l="Đăng nhập gần nhất" v={fdt(d.account.last_login_at)} /></dl> : <span className="fx-muted">Chưa có tài khoản.</span>}
                </div>
            </div>
        </div>
    );
}

/* ============================== HÓA ĐƠN ============================== */
export function InvoicesTab({ invoices, yearId, onOpen, onCollect }: { invoices: Invoice[]; yearId: number; onOpen: (id: number) => void; onCollect: (id: number) => void }) {
    const { canWrite } = useSession();
    const [scope, setScope] = useState<'year' | 'all'>('year');
    const [flt, setFlt] = useState<'all' | 'open' | 'paid'>('all');
    const list = invoices.filter((i) => (scope === 'all' || i.school_year_id === yearId) && (flt === 'all' || (flt === 'open' ? i.outstanding > 0 : i.outstanding === 0)));
    const tot = list.reduce((a, i) => ({ t: a.t + i.total, p: a.p + i.paid, o: a.o + i.outstanding }), { t: 0, p: 0, o: 0 });
    return (
        <div className="fx-col fx-pane">
            <div className="fx-between">
                <div className="fx-seg">
                    <button className={`fx-pill ${scope === 'year' ? 'on' : ''}`} onClick={() => setScope('year')}>Năm học đang xem</button>
                    <button className={`fx-pill ${scope === 'all' ? 'on' : ''}`} onClick={() => setScope('all')}>Mọi năm học</button>
                </div>
                <div className="fx-seg">{([['all', 'Tất cả'], ['open', 'Còn nợ'], ['paid', 'Đã đủ']] as const).map(([k, l]) => <button key={k} className={`fx-pill ${flt === k ? 'on' : ''}`} onClick={() => setFlt(k)}>{l}</button>)}</div>
            </div>
            <div className="fx-card" style={{ overflow: 'hidden' }}>
                <div className="fx-tw"><table className="fx-table">
                    <thead><tr><th>Hóa đơn</th><th>Kỳ</th><th>Hạn nộp</th><th className="fx-r">Tổng</th><th className="fx-r">Đã thu</th><th className="fx-r">Còn nợ</th><th>Trạng thái</th><th /></tr></thead>
                    <tbody>{list.map((i) => (
                        <tr key={i.id} className="click" onClick={() => onOpen(i.id)}>
                            <td><b>{i.code}</b><div className="fx-muted fx-small">{i.title}</div></td>
                            <td>{TERM_LABEL[i.term] || i.term}<div className="fx-muted fx-small">{i.year_label}</div></td>
                            <td>{fdate(i.due_date)}{i.overdue_days > 0 && <div className="fx-small" style={{ color: 'var(--bad)' }}>Quá {i.overdue_days} ngày</div>}</td>
                            <td className="fx-r fx-num">{vnd(i.total)}</td><td className="fx-r fx-num">{vnd(i.paid)}</td>
                            <td className="fx-r fx-num fx-strong" style={{ color: i.outstanding ? 'var(--bad)' : 'var(--ok)' }}>{vnd(i.outstanding)}</td>
                            <td><InvChip s={i.state} />{i.open_disputes > 0 && <span className="fx-tag w" style={{ marginLeft: 6 }}>Khiếu nại</span>}{i.pending_count > 0 && <span className="fx-tag w" style={{ marginLeft: 6 }}>Chờ xác nhận</span>}</td>
                            <td className="fx-r" onClick={(e) => e.stopPropagation()}>{canWrite && i.payable > 0 && <button className="fx-btn sm ok" onClick={() => onCollect(i.id)}>Thu tiền</button>}</td>
                        </tr>))}
                    </tbody>
                    {list.length > 0 && <tfoot><tr><td colSpan={3} className="fx-strong" style={{ padding: 14 }}>Cộng ({list.length} hóa đơn)</td><td className="fx-r fx-num fx-strong">{vnd(tot.t)}</td><td className="fx-r fx-num fx-strong">{vnd(tot.p)}</td><td className="fx-r fx-num fx-strong">{vnd(tot.o)}</td><td colSpan={2} /></tr></tfoot>}
                </table>{list.length === 0 && <Empty icon="file" title="Không có hóa đơn" />}</div>
            </div>
        </div>
    );
}

/* ============================== PHIẾU THU ============================== */
export function PaymentsTab({ studentId, yearId, ver, onReceipt, onChanged }: { studentId: number; yearId: number; ver: number; onReceipt: (id: number) => void; onChanged: () => void }) {
    const { canWrite } = useSession();
    const toast = useToast();
    const [scope, setScope] = useState<'year' | 'all'>('year');
    const [status, setStatus] = useState('');
    const [reason, setReason] = useState<{ p: Payment; mode: 'reject' | 'void' } | null>(null);
    const [busy, setBusy] = useState(0);
    const { data, loading, error, reload } = useLoad(() => get<{ items: Payment[]; total_confirmed: number; count: number }>(`/students/${studentId}/payments`, { year_id: scope === 'all' ? 'all' : yearId, status }), [studentId, yearId, scope, status, ver]);

    const confirm = async (p: Payment) => {
        setBusy(p.id);
        try { const r = await send('post', `/payments/${p.id}/confirm`); toast.success(r.message, p.receipt_code); notifyChanged(); onChanged(); }
        catch (e) { toast.error('Không xác nhận được', errMsg(e)); } finally { setBusy(0); }
    };
    return (
        <div className="fx-col fx-pane">
            <div className="fx-between">
                <div className="fx-seg">
                    <button className={`fx-pill ${scope === 'year' ? 'on' : ''}`} onClick={() => setScope('year')}>Năm học đang xem</button>
                    <button className={`fx-pill ${scope === 'all' ? 'on' : ''}`} onClick={() => setScope('all')}>Mọi năm học</button>
                </div>
                <select className="fx-sel" style={{ width: 190 }} value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">Mọi trạng thái</option><option value="confirmed">Đã xác nhận</option><option value="pending">Chờ xác nhận</option><option value="rejected">Bị từ chối</option><option value="cancelled">Đã hủy</option>
                </select>
            </div>
            <Box loading={loading} error={error} reload={reload}>
                <div className="fx-card" style={{ overflow: 'hidden' }}>
                    <div className="fx-tw"><table className="fx-table">
                        <thead><tr><th>Phiếu thu</th><th>Hóa đơn</th><th>Hình thức</th><th className="fx-r">Số tiền</th><th>Trạng thái</th><th>Người xác nhận</th><th /></tr></thead>
                        <tbody>{data?.items.map((p) => (
                            <tr key={p.id}>
                                <td><b>{p.receipt_code}</b><div className="fx-muted fx-small">{fdt(p.paid_at)}</div></td>
                                <td>{p.invoice_code}<div className="fx-muted fx-small">{p.invoice_title}</div></td>
                                <td>{METHOD_LABEL[p.method] || p.method}{p.reference && <div className="fx-muted fx-small">{p.reference}</div>}</td>
                                <td className="fx-r fx-num fx-strong">{vnd(p.amount)}</td>
                                <td><PayChip s={p.status} />{p.reject_reason && <div className="fx-muted fx-small" style={{ maxWidth: 200 }}>{p.reject_reason}</div>}</td>
                                <td className="fx-small">{p.confirmed_by || '—'}</td>
                                <td className="fx-r"><div className="fx-row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                                    <button className="fx-btn sm" onClick={() => onReceipt(p.id)} title="In biên lai"><Icon name="print" size={14} /></button>
                                    {canWrite && p.status === 'pending' && <><button className="fx-btn sm ok" disabled={busy === p.id} onClick={() => confirm(p)}>Xác nhận</button><button className="fx-btn sm bad" onClick={() => setReason({ p, mode: 'reject' })}>Từ chối</button></>}
                                    {canWrite && p.status === 'confirmed' && (p.refundable || 0) > 0 && <Link className="fx-btn sm" href={`/accountant/refunds?new=1&student_id=${studentId}&payment_id=${p.id}`} title="Hoàn tiền phiếu này"><Icon name="refund" size={14} /></Link>}
                                    {canWrite && p.status === 'confirmed' && <button className="fx-btn sm bad" onClick={() => setReason({ p, mode: 'void' })}>Hủy phiếu</button>}
                                </div></td>
                            </tr>))}</tbody>
                    </table>{data?.items.length === 0 && <Empty icon="wallet" title="Chưa có phiếu thu" />}</div>
                    {!!data?.count && <div className="fx-pager"><span>{data.count} phiếu</span><b style={{ color: 'var(--ok)' }}>Tổng đã xác nhận: {vnd(data.total_confirmed)}</b></div>}
                </div>
            </Box>
            {reason && (
                <ReasonModal title={reason.mode === 'void' ? `Hủy phiếu thu ${reason.p.receipt_code}` : `Từ chối phiếu ${reason.p.receipt_code}`}
                             label={reason.mode === 'void' ? 'Lý do hủy phiếu (công nợ sẽ được tính lại)' : 'Lý do từ chối'} confirm={reason.mode === 'void' ? 'Hủy phiếu thu' : 'Từ chối phiếu'}
                             onClose={() => setReason(null)}
                             onSubmit={async (txt) => { const r = await send('post', `/payments/${reason.p.id}/${reason.mode}`, { reason: txt }); toast.success(r.message); notifyChanged(); setReason(null); onChanged(); }} />
            )}
        </div>
    );
}

/* ============================== MIỄN GIẢM ============================== */
export function WaiversTab({ studentId, yearId, ver, onChanged }: { studentId: number; yearId: number; ver: number; onChanged: () => void }) {
    const { canWrite } = useSession();
    const toast = useToast();
    const [edit, setEdit] = useState<Waiver | 'new' | null>(null);
    const { data, loading, error, reload } = useLoad(() => get<Waiver[]>(`/students/${studentId}/waivers`), [studentId, ver]);
    const del = async (w: Waiver) => {
        if (!window.confirm(`Xóa diện miễn giảm "${w.label}" (${w.percent}%) năm ${w.year_label}?`)) return;
        try { const r = await send('delete', `/waivers/${w.id}`); toast.success(r.message); notifyChanged(); onChanged(); } catch (e) { toast.error('Không xóa được', errMsg(e)); }
    };
    return (
        <div className="fx-col fx-pane">
            <div className="fx-between"><div className="fx-muted">Các diện được miễn / giảm học phí theo từng năm học.</div>
                {canWrite && <button className="fx-btn pri" onClick={() => setEdit('new')}><Icon name="plus" size={16} /> Thêm diện miễn giảm</button>}</div>
            <Box loading={loading} error={error} reload={reload}>
                {data?.length === 0 ? <div className="fx-card"><Empty icon="gift" title="Học sinh chưa có diện miễn giảm" text="Thêm diện miễn giảm khi nhà trường đã duyệt hồ sơ." /></div> : (
                    <div className="fx-grid fx-g2">{data?.map((w) => (
                        <div key={w.id} className="fx-card fx-pad lift fx-row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                            <div className="fx-pct">{w.percent}%</div>
                            <div style={{ flex: 1, minWidth: 0 }}><b>{w.label}</b>{w.school_year_id === yearId && <span className="fx-tag g" style={{ marginLeft: 8 }}>năm đang xem</span>}
                                <div className="fx-muted fx-small">Năm học {w.year_label} · duyệt bởi {w.approved_by || '—'}</div>
                                {w.note && <div className="fx-small" style={{ marginTop: 4 }}>{w.note}</div>}</div>
                            {canWrite && <div className="fx-row" style={{ gap: 6, flexWrap: 'nowrap' }}><button className="fx-btn sm" onClick={() => setEdit(w)}><Icon name="edit" size={14} /></button><button className="fx-btn sm bad" onClick={() => del(w)}><Icon name="trash" size={14} /></button></div>}
                        </div>))}</div>
                )}
            </Box>
            {edit && <WaiverModal studentId={studentId} yearId={yearId} edit={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); onChanged(); }} />}
        </div>
    );
}

/* ============================== VÍ ĐIỆN TỬ ============================== */
const TX_LABEL: Record<string, string> = { topup: 'Nạp ví', pay_fee: 'Trả học phí', refund: 'Hoàn tiền' };
export function WalletTab({ studentId, ver }: { studentId: number; ver: number }) {
    const { data, loading, error, reload } = useLoad(() => get<Wallet>(`/students/${studentId}/wallet`), [studentId, ver]);
    return (
        <Box loading={loading} error={error} reload={reload}>
            <div className="fx-grid fx-g-main fx-pane">
                <div className="fx-card" style={{ overflow: 'hidden' }}>
                    <div className="fx-pad"><span className="fx-h2">Lịch sử giao dịch ví</span></div>
                    <div className="fx-tw"><table className="fx-table"><thead><tr><th>Thời gian</th><th>Loại</th><th>Cổng</th><th className="fx-r">Số tiền</th><th>Trạng thái</th></tr></thead>
                        <tbody>{data?.transactions.map((t) => (
                            <tr key={t.id}><td>{fdt(t.created_at)}</td><td><b>{TX_LABEL[t.type] || t.type}</b><div className="fx-muted fx-small">{t.title}</div></td><td>{t.method || '—'}</td>
                                <td className="fx-r fx-num fx-strong" style={{ color: t.type === 'topup' || t.type === 'refund' ? 'var(--ok)' : 'var(--bad)' }}>{t.type === 'pay_fee' ? '-' : '+'}{num(t.amount)}</td>
                                <td><StChip s={t.status === 'success' ? 'confirmed' : t.status} /></td></tr>))}</tbody></table>
                        {data?.transactions.length === 0 && <Empty icon="wallet" title="Chưa có giao dịch ví" />}</div>
                </div>
                <div className="fx-wallet"><div style={{ opacity: .85 }}>Số dư ví học sinh</div><b className="fx-num">{vnd(data?.balance || 0)}</b>
                    <div style={{ opacity: .8, marginTop: 8, fontSize: 13 }}>{data?.has_wallet ? `Cập nhật ${fdt(data.updated_at)}` : 'Học sinh chưa kích hoạt ví điện tử.'}</div></div>
            </div>
        </Box>
    );
}

/* ============================== CÔNG NỢ: GHI CHÚ + NHẮC NỢ ============================== */
export function DebtTab({ studentId, ver, onNote, onRemind, onChanged }: { studentId: number; ver: number; onNote: (k: DebtNote['kind']) => void; onRemind: () => void; onChanged: () => void }) {
    const { canWrite } = useSession();
    const toast = useToast();
    const notes = useLoad(() => get<DebtNote[]>(`/students/${studentId}/debt-notes`), [studentId, ver]);
    const rem = useLoad(() => get<Reminder[]>(`/students/${studentId}/reminders`), [studentId, ver]);

    const act = async (url: string, body?: unknown) => {
        try { const r = await send('post', url, body); toast.success(r.message); notifyChanged(); onChanged(); } catch (e) { toast.error('Thao tác thất bại', errMsg(e)); }
    };
    return (
        <div className="fx-grid fx-g2 fx-pane" style={{ alignItems: 'start' }}>
            <div className="fx-col">
                <div className="fx-between"><span className="fx-h2">Ghi chú & lịch hẹn trả</span>
                    {canWrite && <div className="fx-row" style={{ gap: 8 }}><button className="fx-btn sm" onClick={() => onNote('contact')}><Icon name="phone" size={14} /> Đã liên hệ</button><button className="fx-btn sm pri" onClick={() => onNote('promise')}><Icon name="plus" size={14} /> Hẹn trả</button></div>}</div>
                <Box loading={notes.loading} error={notes.error} reload={notes.reload}>
                    {notes.data?.length === 0 ? <div className="fx-card"><Empty icon="note" title="Chưa có ghi chú" action={canWrite ? <button className="fx-btn" onClick={() => onNote('note')}>Thêm ghi chú</button> : undefined} /></div> :
                        notes.data?.map((n) => (
                            <div key={n.id} className="fx-card fx-pad" style={n.is_late ? { borderColor: 'var(--bad)' } : undefined}>
                                <div className="fx-between"><div className="fx-row" style={{ gap: 8 }}>
                                    <b>{{ note: 'Ghi chú', contact: 'Liên hệ phụ huynh', promise: 'Hẹn trả tiền' }[n.kind]}</b>{n.channel && <span className="fx-tag">{CHANNEL_LABEL[n.channel] || n.channel}</span>}
                                    <StChip s={n.is_late ? 'broken' : n.status} />{n.is_late && <span className="fx-small" style={{ color: 'var(--bad)' }}>đã quá ngày hẹn</span>}</div>
                                    <span className="fx-muted fx-small">{fdt(n.created_at)}</span></div>
                                <p style={{ margin: '8px 0' }}>{n.note}</p>
                                {n.kind === 'promise' && <div className="fx-row" style={{ gap: 16 }}><span>Hẹn <b>{fdate(n.promise_date)}</b></span><span>Số tiền <b>{vnd(n.promise_amount)}</b></span></div>}
                                <div className="fx-muted fx-small" style={{ marginTop: 6 }}>Bởi {n.created_by}{n.resolved_at && ` · xử lý ${fdt(n.resolved_at)} bởi ${n.resolved_by}`}</div>
                                {canWrite && n.kind === 'promise' && n.status === 'open' && (
                                    <div className="fx-row" style={{ marginTop: 10, gap: 8 }}>
                                        <button className="fx-btn sm ok" onClick={() => act(`/debt-notes/${n.id}/resolve`, { status: 'kept' })}>Đã giữ lời</button>
                                        <button className="fx-btn sm bad" onClick={() => act(`/debt-notes/${n.id}/resolve`, { status: 'broken' })}>Lỡ hẹn</button>
                                        <button className="fx-btn sm" onClick={() => act(`/debt-notes/${n.id}/resolve`, { status: 'cancelled' })}>Hủy hẹn</button>
                                    </div>)}
                            </div>))}
                </Box>
            </div>
            <div className="fx-col">
                <div className="fx-between"><span className="fx-h2">Lịch sử nhắc nợ</span>{canWrite && <button className="fx-btn sm pri" onClick={onRemind}><Icon name="send" size={14} /> Gửi nhắc nợ</button>}</div>
                <Box loading={rem.loading} error={rem.error} reload={rem.reload}>
                    {rem.data?.length === 0 ? <div className="fx-card"><Empty icon="send" title="Chưa gửi nhắc nợ lần nào" /></div> :
                        rem.data?.map((r) => (
                            <div key={r.id} className="fx-card fx-pad">
                                <div className="fx-between"><div className="fx-row" style={{ gap: 8 }}><b>{r.subject}</b></div><StChip s={r.status} /></div>
                                <div className="fx-row" style={{ gap: 8, margin: '6px 0' }}><span className="fx-tag">Cấp {r.level}</span><span className="fx-tag">{CHANNEL_LABEL[r.channel] || r.channel}</span><span className="fx-tag w">Nợ {vnd(r.debt_amount)}</span></div>
                                <p className="fx-muted fx-small" style={{ whiteSpace: 'pre-line', margin: '6px 0' }}>{r.body.length > 220 ? r.body.slice(0, 220) + '…' : r.body}</p>
                                <div className="fx-muted fx-small">{fdt(r.created_at)} · {r.created_by}{r.sent_at && ` · gửi ${fdt(r.sent_at)}`}</div>
                                {canWrite && r.status === 'queued' && <div className="fx-row" style={{ marginTop: 10, gap: 8 }}>
                                    <button className="fx-btn sm ok" onClick={() => act(`/reminders/${r.id}/mark-sent`)}>Đánh dấu đã gửi</button>
                                    <button className="fx-btn sm bad" onClick={() => act(`/reminders/${r.id}/cancel`)}>Hủy</button></div>}
                            </div>))}
                </Box>
            </div>
        </div>
    );
}

/* ============================== KHIẾU NẠI ============================== */
export function DisputesTab({ studentId, ver, onChanged }: { studentId: number; ver: number; onChanged: () => void }) {
    const { canWrite } = useSession();
    const [r, setR] = useState<Dispute | null>(null);
    const { data, loading, error, reload } = useLoad(() => get<Dispute[]>(`/students/${studentId}/disputes`), [studentId, ver]);
    return (
        <div className="fx-col fx-pane">
            <Box loading={loading} error={error} reload={reload}>
                {data?.length === 0 ? <div className="fx-card"><Empty icon="chat" title="Không có khiếu nại hóa đơn" /></div> : data?.map((d) => (
                    <div key={d.id} className="fx-card fx-pad" style={d.status === 'open' ? { borderColor: 'var(--warn)' } : undefined}>
                        <div className="fx-between"><div><b>{d.invoice_code}</b> <span className="fx-muted">· {d.invoice_title}</span></div><StChip s={d.status} /></div>
                        <p style={{ margin: '8px 0' }}>“{d.message}”</p><div className="fx-muted fx-small">Gửi {fdt(d.created_at)}</div>
                        {d.reply && <div className="fx-item" style={{ marginTop: 10, background: 'var(--ok-bg)' }}><div><b style={{ color: 'var(--ok)' }}>Phản hồi · {d.replied_by}</b><div>{d.reply}</div><div className="fx-muted fx-small">{fdt(d.replied_at)}</div></div></div>}
                        {canWrite && <div style={{ marginTop: 10 }}><button className={`fx-btn sm ${d.status === 'open' ? 'pri' : ''}`} onClick={() => setR(d)}>{d.status === 'open' ? 'Trả lời' : 'Sửa trả lời'}</button></div>}
                    </div>))}
            </Box>
            {r && <ReplyModal dispute={r} onClose={() => setR(null)} onDone={() => { setR(null); onChanged(); }} />}
        </div>
    );
}

/* ============================== NHẬT KÝ ============================== */
const EV: Record<string, [string, string]> = {
    invoice: ['file', '#0a7ea4'], payment: ['wallet', '#059669'], note: ['note', '#0ea5a4'], reminder: ['send', '#d97706'], dispute: ['chat', '#2563eb'], waiver: ['gift', '#0e9f9a'],
};
export function TimelineTab({ studentId, ver }: { studentId: number; ver: number }) {
    const { data, loading, error, reload } = useLoad(() => get<TimelineEvent[]>(`/students/${studentId}/timeline`), [studentId, ver]);
    return (
        <Box loading={loading} error={error} reload={reload}>
            <div className="fx-card fx-pad fx-pane">
                {data?.length === 0 ? <Empty title="Chưa có hoạt động" /> : (
                    <div className="fx-tl">{data?.map((e, i) => {
                        const [ic, col] = EV[e.type] || EV.note;
                        return (
                            <div key={i} className="fx-ev"><i style={{ ['--c' as string]: col }}><Icon name={ic} size={13} /></i>
                                <div className="fx-between"><b>{e.title}</b>{e.amount != null && <b className="fx-num">{vnd(e.amount)}</b>}</div>
                                {e.detail && <p>{e.detail}</p>}<small>{fdt(e.at)}{e.actor && ` · ${e.actor}`}</small></div>);
                    })}</div>)}
            </div>
        </Box>
    );
}