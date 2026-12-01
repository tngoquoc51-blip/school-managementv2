'use client';
// Đặt tại: frontend/src/app/accountant/students/reminders/page.tsx
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '@/modules/accountant/studentFinance/studentFinance.css';
import { ToastHost, toast } from '@/modules/accountant/studentFinance/Toast';
import { Avatar, Badge, Modal, TopBar } from '@/modules/accountant/studentFinance/ui';
import { actionsApi } from '@/modules/accountant/studentFinance/actions.service';
import { Batch, CandidateResult } from '@/modules/accountant/studentFinance/actions.types';
import { errMsg, studentFinanceApi } from '@/modules/accountant/studentFinance/service';
import { CHANNEL_LABEL, fmtDate, fmtDateTime, fmtMoney, Meta } from '@/modules/accountant/studentFinance/types';

const VARS = ['ten_hs', 'ma_hs', 'lop', 'so_tien_no', 'tien_qua_han', 'so_ngay_qua_han', 'han_nop', 'so_hoa_don', 'ten_truong', 'thong_tin_thanh_toan', 'lien_he', 'ngay_hen', 'tien_hen'];

export default function BulkRemindersPage() {
    const [tab, setTab] = useState<'create' | 'history'>('create');
    const [meta, setMeta] = useState<Meta | null>(null);
    const [year, setYear] = useState<number | undefined>();
    const [flt, setFlt] = useState({ q: '', grade: '', class_id: '', min_debt: '', overdue_only: false, skip_recent: true, skip_promise: false });
    const [qInput, setQInput] = useState('');
    const [cand, setCand] = useState<CandidateResult | null>(null);
    const [loading, setLoading] = useState(true);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [busy, setBusy] = useState(false);
    const [batches, setBatches] = useState<Batch[] | null>(null);
    const [preview, setPreview] = useState<{ subject: string; body: string; name: string } | null>(null);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const bodyRef = useRef<HTMLTextAreaElement>(null);

    const [c, setC] = useState({ template_id: '', level: 1, channel: 'inapp', subject: '', body: '', name: '' });

    useEffect(() => {
        studentFinanceApi.meta().then((r) => { setMeta(r.data); setYear(r.data.current_year);
            const t = r.data.reminder_templates.find((x) => x.level === 1); if (t) setC((p) => ({ ...p, template_id: String(t.id), subject: t.subject, body: t.body, level: t.level }));
        }).catch((e) => toast.error('Không tải được danh mục', errMsg(e)));
    }, []);

    const first = useRef(true);
    useEffect(() => {
        if (first.current) { first.current = false; return; }
        const t = setTimeout(() => setFlt((p) => ({ ...p, q: qInput })), 350);
        return () => clearTimeout(t);
    }, [qInput]);

    const loadCand = useCallback(async () => {
        if (!year) return;
        setLoading(true);
        try { const r = await actionsApi.candidates({ ...flt, year }); setCand(r.data); setSel(new Set()); }
        catch (e) { toast.error('Không tải được danh sách', errMsg(e)); }
        finally { setLoading(false); }
    }, [flt, year]);
    useEffect(() => { loadCand(); }, [loadCand]);

    const loadBatches = useCallback(async () => {
        try { setBatches((await actionsApi.batches()).data); } catch (e) { toast.error('Không tải được lịch sử', errMsg(e)); }
    }, []);
    useEffect(() => { if (tab === 'history') loadBatches(); }, [tab, loadBatches]);

    const items = cand?.items ?? [];
    const allOn = items.length > 0 && sel.size === items.length;
    const selDebt = useMemo(() => items.filter((x) => sel.has(x.id)).reduce((a, x) => a + x.debt, 0), [items, sel]);
    const toggle = (id: number) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const classes = (meta?.classes || []).filter((x) => !flt.grade || x.grade === Number(flt.grade));
    const tpls = (meta?.reminder_templates || []);

    const applyTpl = (id: string) => {
        const t = tpls.find((x) => x.id === Number(id));
        setC((p) => t ? { ...p, template_id: id, level: t.level, subject: t.subject, body: t.body } : { ...p, template_id: '' });
    };
    const insertVar = (v: string) => {
        const el = bodyRef.current; const tag = `{${v}}`;
        if (!el) return setC((p) => ({ ...p, body: p.body + tag }));
        const a = el.selectionStart, b = el.selectionEnd;
        setC((p) => ({ ...p, body: p.body.slice(0, a) + tag + p.body.slice(b) }));
        setTimeout(() => { el.focus(); el.setSelectionRange(a + tag.length, a + tag.length); }, 0);
    };

    const doPreview = async () => {
        const id = [...sel][0] ?? items[0]?.id;
        if (!id) return toast.warning('Chưa có học sinh để xem thử');
        try { const r = await actionsApi.previewReminder({ student_id: id, year, subject: c.subject, body: c.body });
            setPreview({ ...r.data, name: items.find((x) => x.id === id)?.full_name || '' }); }
        catch (e) { toast.error('Không xem thử được', errMsg(e)); }
    };

    const submit = async () => {
        setBusy(true);
        try {
            const r = await actionsApi.bulkReminders({ student_ids: [...sel], year, level: c.level, channel: c.channel, subject: c.subject, body: c.body,
                template_id: c.template_id ? Number(c.template_id) : null, name: c.name || null });
            toast.success('Đã tạo đợt nhắc nợ', `${r.data.created} học sinh${r.data.skipped ? ` · bỏ qua ${r.data.skipped} em đã hết nợ` : ''}. Vào "Lịch sử đợt nhắc" để gửi.`);
            setConfirmOpen(false); setTab('history'); loadCand();
        } catch (e) { toast.error('Tạo đợt nhắc thất bại', errMsg(e)); }
        finally { setBusy(false); }
    };

    const batchAct = async (fn: () => Promise<{ message?: string }>, title: string) => {
        setBusy(true);
        try { const r = await fn(); toast.success(title, r.message); await loadBatches(); } catch (e) { toast.error('Thao tác thất bại', errMsg(e)); } finally { setBusy(false); }
    };

    const canSend = sel.size > 0 && c.subject.trim() && c.body.trim();

    return (
        <div className="sf-root">
            <ToastHost />
            <TopBar title="Nhắc nợ hàng loạt" sub="Lọc học sinh còn nợ → soạn nội dung theo mẫu → tạo đợt nhắc → gửi" />
            <div className="sf-wrap">
                <div className="sf-card" style={{ marginBottom: 16 }}>
                    <div className="sf-tabs">
                        <button className={`sf-tab ${tab === 'create' ? 'on' : ''}`} onClick={() => setTab('create')}>Tạo đợt nhắc</button>
                        <button className={`sf-tab ${tab === 'history' ? 'on' : ''}`} onClick={() => setTab('history')}>Lịch sử đợt nhắc</button>
                    </div>
                </div>

                {tab === 'create' && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.5fr) minmax(360px,1fr)', gap: 16, alignItems: 'start' }} className="sf-split">
                        <div className="sf-card">
                            <div className="sf-bar">
                                <input className="sf-in search" placeholder="🔍 Tìm tên / mã học sinh..." value={qInput} onChange={(e) => setQInput(e.target.value)} />
                                <select className="sf-sel" value={year ?? ''} onChange={(e) => setYear(Number(e.target.value))}>{meta?.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}</option>)}</select>
                                <select className="sf-sel" value={flt.grade} onChange={(e) => setFlt((p) => ({ ...p, grade: e.target.value, class_id: '' }))}><option value="">Mọi khối</option><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select>
                                <select className="sf-sel" value={flt.class_id} onChange={(e) => setFlt((p) => ({ ...p, class_id: e.target.value }))}><option value="">Mọi lớp</option>{classes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                                <select className="sf-sel" value={flt.min_debt} onChange={(e) => setFlt((p) => ({ ...p, min_debt: e.target.value }))}>
                                    <option value="">Nợ từ 1 đ</option><option value="500000">Nợ ≥ 500.000 đ</option><option value="1000000">Nợ ≥ 1.000.000 đ</option><option value="3000000">Nợ ≥ 3.000.000 đ</option></select>
                            </div>
                            <div className="sf-chips">
                                <button className={`sf-chip ${flt.overdue_only ? 'on' : ''}`} onClick={() => { setFlt((p) => ({ ...p, overdue_only: !p.overdue_only })); setC((p) => ({ ...p, level: !flt.overdue_only ? 2 : 1 })); }}>Chỉ quá hạn</button>
                                <button className={`sf-chip ${flt.skip_recent ? 'on' : ''}`} onClick={() => setFlt((p) => ({ ...p, skip_recent: !p.skip_recent }))}>Bỏ qua em vừa được nhắc ({cand?.gap_days ?? 3} ngày)</button>
                                <button className={`sf-chip ${flt.skip_promise ? 'on' : ''}`} onClick={() => setFlt((p) => ({ ...p, skip_promise: !p.skip_promise }))}>Bỏ qua em đang hẹn trả</button>
                            </div>
                            <div style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                                <span><b>{sel.size}</b> / {cand?.total ?? 0} học sinh được chọn · tổng nợ chọn <b style={{ color: '#d97706' }}>{fmtMoney(selDebt)}</b></span>
                                <span style={{ color: '#64748b' }}>Tổng nợ danh sách: {fmtMoney(cand?.sum_debt ?? 0)}</span>
                            </div>
                            <div className="sf-tbl-wrap" style={{ maxHeight: '62vh' }}>
                                <table className="sf-tbl" style={{ minWidth: 700 }}>
                                    <thead><tr><th style={{ width: 36 }}><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(items.map((x) => x.id)))} /></th>
                                        <th>Học sinh</th><th>Lớp</th><th className="r">Còn nợ</th><th className="r">Quá hạn</th><th>Nhắc gần nhất</th></tr></thead>
                                    <tbody>
                                    {loading && Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={6}><div className="sf-skel" /></td></tr>)}
                                    {!loading && items.map((x) => (
                                        <tr key={x.id} onClick={() => toggle(x.id)} style={{ background: sel.has(x.id) ? '#eaf1ff' : undefined }}>
                                            <td><input type="checkbox" checked={sel.has(x.id)} onChange={() => toggle(x.id)} onClick={(e) => e.stopPropagation()} /></td>
                                            <td><div className="sf-who"><Avatar name={x.full_name} /><div><Link href={`/accountant/students/${x.code}`} onClick={(e) => e.stopPropagation()}><b>{x.full_name}</b></Link><small>{x.code}</small></div></div></td>
                                            <td>{x.class_name}</td><td className="r"><b>{fmtMoney(x.debt)}</b></td>
                                            <td className="r">{x.overdue_amt > 0 ? <span style={{ color: '#dc2626' }}>{fmtMoney(x.overdue_amt)} · {x.overdue_days} ngày</span> : '—'}</td>
                                            <td>{x.last_reminder ? fmtDate(x.last_reminder) : <Badge kind="mut">Chưa nhắc</Badge>}{x.open_promises > 0 && <> <Badge kind="warn">Hẹn {fmtDate(x.promise_date)}</Badge></>}</td>
                                        </tr>))}
                                    </tbody>
                                </table>
                                {!loading && items.length === 0 && <div className="sf-empty">Không có học sinh nào khớp bộ lọc.</div>}
                            </div>
                        </div>

                        <div className="sf-card" style={{ position: 'sticky', top: 84 }}>
                            <div className="sf-pane" style={{ display: 'grid', gap: 12 }}>
                                <h3 style={{ margin: 0, color: '#12327a' }}>Soạn nội dung nhắc nợ</h3>
                                <div className="sf-f"><label>Mẫu có sẵn</label>
                                    <select className="sf-sel" value={c.template_id} onChange={(e) => applyTpl(e.target.value)}><option value="">— Tự soạn —</option>{tpls.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
                                <div className="sf-2c">
                                    <div className="sf-f"><label>Mức nhắc</label><select className="sf-sel" value={c.level} onChange={(e) => setC((p) => ({ ...p, level: Number(e.target.value) }))}><option value={1}>1 – Nhắc nhẹ</option><option value={2}>2 – Quá hạn</option><option value={3}>3 – Lần cuối</option></select></div>
                                    <div className="sf-f"><label>Kênh</label><select className="sf-sel" value={c.channel} onChange={(e) => setC((p) => ({ ...p, channel: e.target.value }))}>{['inapp', 'sms', 'zalo', 'print'].map((k) => <option key={k} value={k}>{CHANNEL_LABEL[k]}</option>)}</select></div>
                                </div>
                                <div className="sf-f"><label>Tên đợt (tùy chọn)</label><input className="sf-in" maxLength={120} value={c.name} onChange={(e) => setC((p) => ({ ...p, name: e.target.value }))} placeholder="VD: Nhắc học phí HK1 – khối 10" /></div>
                                <div className="sf-f"><label>Tiêu đề</label><input className="sf-in" value={c.subject} onChange={(e) => setC((p) => ({ ...p, subject: e.target.value }))} /></div>
                                <div className="sf-f"><label>Nội dung</label><textarea ref={bodyRef} className="sf-ta" style={{ minHeight: 170 }} value={c.body} onChange={(e) => setC((p) => ({ ...p, body: e.target.value }))} /></div>
                                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>{VARS.map((v) => <button key={v} type="button" className="sf-chip" style={{ padding: '3px 9px', fontSize: 12 }} onClick={() => insertVar(v)}>{`{${v}}`}</button>)}</div>
                                <div style={{ display: 'flex', gap: 8 }}>
                                    <button className="sf-btn ghost" disabled={!items.length || !c.body.trim()} onClick={doPreview}>👁 Xem thử</button>
                                    <button className="sf-btn" style={{ flex: 1, justifyContent: 'center' }} disabled={!canSend || busy} onClick={() => setConfirmOpen(true)}>Tạo đợt nhắc cho {sel.size} học sinh</button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {tab === 'history' && (
                    <div className="sf-card"><div className="sf-tbl-wrap"><table className="sf-tbl">
                        <thead><tr><th>Đợt nhắc</th><th>Mức / Kênh</th><th className="r">Số HS</th><th className="r">Tổng nợ</th><th>Tiến độ gửi</th><th>Người tạo</th><th style={{ minWidth: 200 }}>Thao tác</th></tr></thead>
                        <tbody>
                        {!batches && Array.from({ length: 4 }).map((_, i) => <tr key={i}><td colSpan={7}><div className="sf-skel" /></td></tr>)}
                        {batches?.map((b) => (
                            <tr key={b.id} style={{ cursor: 'default' }}>
                                <td><b>{b.name}</b><div style={{ color: '#64748b', fontSize: 12 }}>{fmtDateTime(b.created_at)}</div></td>
                                <td>Mức {b.level} · {CHANNEL_LABEL[b.channel] || b.channel}</td>
                                <td className="r">{b.total}</td><td className="r">{fmtMoney(b.debt)}</td>
                                <td>{b.cancelled ? <Badge kind="mut">Đã hủy</Badge> : <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                    {b.queued > 0 && <Badge kind="warn">{b.queued} chờ gửi</Badge>}{b.sent > 0 && <Badge kind="info">{b.sent} đã gửi</Badge>}
                                    {b.read_count > 0 && <Badge kind="ok">{b.read_count} đã đọc</Badge>}{b.cancelled_count > 0 && <Badge kind="mut">{b.cancelled_count} hủy</Badge>}</div>}</td>
                                <td>{b.created_by}</td>
                                <td>{!b.cancelled && b.queued > 0 && <div style={{ display: 'flex', gap: 6 }}>
                                    <button className="sf-btn sm" disabled={busy} onClick={() => confirm(`Gửi ${b.queued} thông báo của đợt "${b.name}"?`) && batchAct(() => actionsApi.sendBatch(b.id), 'Đã gửi đợt nhắc')}>Gửi {b.queued} thông báo</button>
                                    <button className="sf-btn ghost sm" disabled={busy} onClick={() => confirm('Hủy các thông báo chưa gửi trong đợt này?') && batchAct(() => actionsApi.cancelBatch(b.id), 'Đã hủy đợt nhắc')}>Hủy</button></div>}</td>
                            </tr>))}
                        </tbody></table>
                        {batches && batches.length === 0 && <div className="sf-empty">Chưa có đợt nhắc nợ nào.</div>}</div></div>
                )}
            </div>

            {preview && <Modal title={`Xem thử – ${preview.name}`} onClose={() => setPreview(null)} footer={<button className="sf-btn" onClick={() => setPreview(null)}>Đóng</button>}>
                <div className="sf-sec"><h3>{preview.subject}</h3><div style={{ whiteSpace: 'pre-wrap' }}>{preview.body}</div></div></Modal>}
            {confirmOpen && <Modal title="Xác nhận tạo đợt nhắc nợ" onClose={() => setConfirmOpen(false)}
                                   footer={<><button className="sf-btn ghost" onClick={() => setConfirmOpen(false)}>Quay lại</button><button className="sf-btn" disabled={busy} onClick={submit}>Tạo đợt nhắc</button></>}>
                <div className="sf-sec">
                    <div className="sf-row"><span>Số học sinh</span><b>{sel.size}</b></div><div className="sf-row"><span>Tổng nợ</span><b>{fmtMoney(selDebt)}</b></div>
                    <div className="sf-row"><span>Mức / Kênh</span><b>Mức {c.level} · {CHANNEL_LABEL[c.channel]}</b></div></div>
                <small style={{ color: '#64748b' }}>Thông báo được tạo ở trạng thái “chờ gửi”. Bạn gửi hoặc hủy trong tab “Lịch sử đợt nhắc”.</small></Modal>}
            <style>{`@media(max-width:1100px){.sf-split{grid-template-columns:1fr!important}.sf-split > .sf-card{position:static!important}}`}</style>
        </div>
    );
}