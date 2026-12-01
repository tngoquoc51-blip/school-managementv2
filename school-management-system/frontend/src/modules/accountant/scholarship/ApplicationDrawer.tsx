'use client';
import { useCallback, useEffect, useState } from 'react';
import { APP_STATUS, CONDUCT_TONE, CYCLE, KIND, METHOD, PAY_STATUS, addDays, fmtDT, fmtDate, fmtMoney, needLabel, pct } from './constants';
import { errMsg, sch } from './scholarshipService';
import type { Meta } from './types';
import { Badge, Drawer, Field, Icon, SkelRows, useUI } from './ui';

type Mode = null | 'approve' | 'recommend' | 'reject' | 'need_info';

export default function ApplicationDrawer({ id, meta, onClose, onChanged, openStudent }: {
    id: number; meta: Meta; onClose: () => void; onChanged: () => void; openStudent: (id: number) => void;
}) {
    const { toast, confirm } = useUI();
    const [d, setD] = useState<any>(null);
    const [mode, setMode] = useState<Mode>(null);
    const [f, setF] = useState({ amount: 0, installments: 1, first_due: addDays(7), note: '', force: false });
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => sch.application(id).then((x) => {
        setD(x);
        setF((s) => ({ ...s, amount: Number(x.application.proposed_amount ?? x.program.amount), installments: x.program.cycle === 'semester' ? 2 : 1 }));
    }).catch((e) => { toast('error', 'Không tải được hồ sơ', errMsg(e)); onClose(); }), [id]);
    useEffect(() => { load(); setMode(null); }, [load]);

    if (!d) return <Drawer title="Hồ sơ" onClose={onClose}><SkelRows n={9} /></Drawer>;
    const a = d.application, p = d.program, st = APP_STATUS[a.status as keyof typeof APP_STATUS];
    const can = d.limits.can_manage as boolean, limit = d.limits.approval_limit as number;
    const docs = Object.entries(a.docs ?? {}) as [string, boolean][];
    const missing = docs.filter(([, v]) => !v).map(([k]) => k);
    const final = ['approved', 'rejected', 'withdrawn'].includes(a.status);
    const over = !can && f.amount > limit;

    const run = async (body: any, ok?: string) => {
        setBusy(true);
        try { const r = await sch.action(id, body); toast('success', ok ?? r.message, ok ? r.message : undefined); setMode(null); await load(); onChanged(); }
        catch (e) { toast('error', 'Thao tác không thành công', errMsg(e)); } finally { setBusy(false); }
    };
    const toggleDoc = async (k: string) => {
        const next = { ...a.docs, [k]: !a.docs[k] };
        setD({ ...d, application: { ...a, docs: next } });
        try { await sch.saveDocs(id, next); onChanged(); } catch (e) { toast('error', 'Không lưu được giấy tờ', errMsg(e)); load(); }
    };
    const reopen = async () => { if (await confirm({ title: 'Mở lại hồ sơ?', text: 'Hồ sơ quay về trạng thái chờ tiếp nhận.', okLabel: 'Mở lại' })) run({ action: 'reopen' }); };

    const footer = (
        <>
            {a.status === 'submitted' && <button className="sc-btn primary" disabled={busy} onClick={() => run({ action: 'review' })}><Icon n="eye" />Tiếp nhận thẩm định</button>}
            {!final && a.status !== 'recommended' && <button className="sc-btn ok" onClick={() => setMode('approve')}><Icon n="check" />Duyệt cấp</button>}
            {a.status === 'recommended' && <button className="sc-btn ok" onClick={() => setMode('approve')}><Icon n="check" />{can ? 'Duyệt cấp' : 'Duyệt (nếu trong hạn mức)'}</button>}
            {!final && a.status !== 'recommended' && !can && <button className="sc-btn" onClick={() => { setMode('recommend'); setF((s) => ({ ...s, note: '' })); }}><Icon n="send" />Đề xuất BGH duyệt</button>}
            {!final && <button className="sc-btn" onClick={() => { setMode('need_info'); setF((s) => ({ ...s, note: '' })); }}>Yêu cầu bổ sung</button>}
            {!final && <button className="sc-btn danger" onClick={() => { setMode('reject'); setF((s) => ({ ...s, note: '' })); }}><Icon n="x" />Từ chối</button>}
            {['rejected', 'withdrawn'].includes(a.status) && can && <button className="sc-btn" onClick={reopen}>Mở lại hồ sơ</button>}
        </>
    );

    return (
        <Drawer title={a.code} onClose={onClose} footer={footer}
                sub={<div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}><Badge tone={st.tone}>{st.label}</Badge>
                    <span className="sc-cat" style={{ background: KIND[p.kind as keyof typeof KIND].bg, color: KIND[p.kind as keyof typeof KIND].color }}>{p.name}</span></div>}>
            <section className="sc-card"><div className="sc-card-b">
                <div className="sc-item" style={{ padding: 0, border: 0 }}>
                    <div className="grow"><b style={{ fontSize: 16 }}>{d.student.full_name}</b><small>{d.student.code} · Lớp {d.class.name} · Khối {d.class.grade}</small></div>
                    <button className="sc-btn sm" onClick={() => { openStudent(a.student_id); onClose(); }}>Hồ sơ học sinh</button>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Badge tone="info">TB {a.gpa ?? '—'}</Badge>
                    {a.conduct && <Badge tone={CONDUCT_TONE[a.conduct] ?? 'mute'}>Hạnh kiểm {a.conduct}</Badge>}
                    {a.need_tag && <Badge tone="warn">{needLabel(a.need_tag)}</Badge>}
                    <span className="sc-score" style={{ marginLeft: 'auto' }}><small style={{ color: 'var(--muted)' }}>Điểm ưu tiên</small><span className="sc-meter gold" style={{ width: 80 }}><i style={{ width: `${a.score}%` }} /></span><b>{a.score}</b></span>
                </div>
            </div></section>

            {a.reason && <div className="sc-note info"><b>Lý do đề nghị:</b> {a.reason}</div>}
            {a.review_note && <div className={`sc-note ${a.status === 'rejected' || a.status === 'need_info' ? 'bad' : ''}`}><b>Ghi chú xử lý</b> ({a.reviewer_name}, {fmtDT(a.reviewed_at)}): {a.review_note}</div>}

            <section className="sc-card"><div className="sc-card-h"><h3>Đối chiếu tiêu chí chương trình</h3>
                <Badge tone={d.eligible ? 'ok' : 'bad'}>{d.eligible ? 'Đủ điều kiện' : 'Chưa đủ điều kiện'}</Badge></div>
                <div className="sc-card-b">{d.checks.map((c: any) => (
                    <div key={c.key} className={`sc-checkrow ${c.ok ? 'ok' : 'no'}`}><span className="ico"><Icon n={c.ok ? 'check' : 'x'} /></span><div><b style={{ fontWeight: 600 }}>{c.label}</b><small>{c.detail}</small></div></div>))}</div></section>

            {docs.length > 0 && (
                <section className="sc-card"><div className="sc-card-h"><h3>Giấy tờ hồ sơ</h3><small style={{ color: missing.length ? 'var(--bad)' : 'var(--ok)', fontWeight: 600 }}>{missing.length ? `Thiếu ${missing.length}/${docs.length}` : 'Đủ giấy tờ'}</small></div>
                    <div className="sc-card-b" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {docs.map(([k, v]) => <label key={k} className={`sc-doc ${v ? 'on' : ''}`}><input type="checkbox" checked={v} disabled={final} onChange={() => toggleDoc(k)} />{k}</label>)}</div></section>)}

            {!final && (
                <div className="sc-hint-box">Chương trình: đã cấp <b>{d.usage.awards}{p.quota ? `/${p.quota}` : ''}</b> suất · cam kết {fmtMoney(d.usage.committed)}{p.budget ? ` / ngân sách ${fmtMoney(p.budget)}` : ''}
                    {d.fund_available != null && <> · quỹ còn <b>{fmtMoney(d.fund_available)}</b></>} · mức cấp tối đa <b>{fmtMoney(p.amount)}</b> {CYCLE[p.cycle]}.</div>)}

            {mode === 'approve' && (
                <section className="sc-card" style={{ borderColor: 'var(--ok)' }}><div className="sc-card-h"><h3>Duyệt cấp</h3></div>
                    <div className="sc-card-b" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div className="sc-grid2">
                            <Field label="Số tiền cấp (đồng) *" hint={`Tối đa ${fmtMoney(p.amount)}`}><input type="number" className="sc-input" value={f.amount} min={0} max={p.amount || undefined} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
                            <Field label="Số đợt chi"><select className="sc-select" value={f.installments} onChange={(e) => setF({ ...f, installments: Number(e.target.value) })}>{[1, 2, 3, 4, 6, 9, 12].map((n) => <option key={n} value={n}>{n} đợt</option>)}</select></Field>
                        </div>
                        <Field label="Hạn chi đợt đầu" hint="Các đợt sau cách nhau 30 ngày."><input type="date" className="sc-input" value={f.first_due} onChange={(e) => setF({ ...f, first_due: e.target.value })} /></Field>
                        <Field label="Ghi chú"><input className="sc-input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={255} /></Field>
                        {missing.length > 0 && <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={f.force} onChange={(e) => setF({ ...f, force: e.target.checked })} />Duyệt dù còn thiếu giấy tờ ({missing.join(', ')})</label>}
                        {over && <div className="sc-note bad">Số tiền vượt hạn mức kế toán tự duyệt ({fmtMoney(limit)}). Hãy chọn “Đề xuất BGH duyệt”.</div>}
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <button className="sc-btn" onClick={() => setMode(null)}>Đóng</button>
                            <button className="sc-btn ok" disabled={busy || over || f.amount <= 0} onClick={() => run({ action: 'approve', amount: f.amount, installments: f.installments, first_due: f.first_due, note: f.note, force: f.force })}>{busy ? 'Đang duyệt…' : 'Xác nhận duyệt'}</button>
                        </div>
                    </div></section>)}

            {(mode === 'recommend' || mode === 'reject' || mode === 'need_info') && (
                <section className="sc-card" style={{ borderColor: mode === 'reject' ? 'var(--bad)' : 'var(--brand)' }}>
                    <div className="sc-card-h"><h3>{{ recommend: 'Đề xuất Ban giám hiệu duyệt', reject: 'Từ chối hồ sơ', need_info: 'Yêu cầu bổ sung' }[mode]}</h3></div>
                    <div className="sc-card-b" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {mode === 'recommend' && <Field label="Mức đề xuất (đồng)"><input type="number" className="sc-input" value={f.amount} max={p.amount || undefined} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>}
                        <Field label={mode === 'recommend' ? 'Ý kiến thẩm định' : mode === 'reject' ? 'Lý do từ chối *' : 'Nội dung cần bổ sung *'}><textarea className="sc-textarea" autoFocus value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={255} /></Field>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <button className="sc-btn" onClick={() => setMode(null)}>Đóng</button>
                            <button className={`sc-btn ${mode === 'reject' ? 'danger' : 'primary'}`} disabled={busy || (mode !== 'recommend' && !f.note.trim())}
                                    onClick={() => run({ action: mode, note: f.note, amount: mode === 'recommend' ? f.amount : undefined })}>Xác nhận</button>
                        </div>
                    </div></section>)}

            {d.award && (
                <section className="sc-card"><div className="sc-card-h"><h3>Suất đã cấp</h3><Badge tone="ok">{fmtMoney(d.award.amount)}</Badge></div>
                    <div className="sc-list">{d.payouts.map((x: any) => (
                        <div key={x.id} className="sc-item"><div className="grow">Đợt {x.installment_no} · hạn {fmtDate(x.due_date)}<small>{x.status === 'paid' ? `Chi ${fmtDT(x.paid_at)} · ${METHOD[x.method as keyof typeof METHOD] ?? ''} · ${x.paid_by}` : 'Chưa chi'}</small></div>
                            <span className="sc-money">{fmtMoney(x.amount)}</span><Badge tone={PAY_STATUS[x.status].tone}>{PAY_STATUS[x.status].label}</Badge></div>))}</div></section>)}

            {d.history.length > 0 && (
                <section className="sc-card"><div className="sc-card-h"><h3>Đã từng nhận</h3></div><div className="sc-list">
                    {d.history.map((h: any) => <div key={h.id} className="sc-item"><div className="grow">{h.program_name}<small>{fmtDate(h.start_date)}</small></div><span className="sc-money">{fmtMoney(h.amount)}</span></div>)}</div></section>)}

            <section><h3 style={{ fontSize: 14, marginBottom: 10 }}>Lịch sử xử lý</h3>
                <ul className="sc-timeline" style={{ margin: 0, padding: '0 0 0 18px' }}>{d.logs.map((l: any) => <li key={l.id}>{l.summary}<small>{l.actor_name} · {fmtDT(l.created_at)}</small></li>)}</ul></section>
        </Drawer>
    );
}