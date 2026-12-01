'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { METHOD, TERM, fmtD, vnd } from '../format';
import type { StudentFin, StudentHit } from '../types';
import { Chip, Field, Icon, Modal, useToast } from '../ui';

interface Target { id: number; code: string; title: string; term: string; due: string; balance: number; student: string }

/** Lập phiếu thu tại quầy: chọn học sinh → chọn hóa đơn còn nợ → nhập số tiền. */
export default function CollectDialog({ invoiceId, onClose, onDone }: { invoiceId?: number; onClose: () => void; onDone: () => void }) {
    const acc = useAcc(); const toast = useToast();
    const [q, setQ] = useState(''); const [hits, setHits] = useState<StudentHit[]>([]);
    const [stu, setStu] = useState<StudentFin | null>(null);
    const [target, setTarget] = useState<Target | null>(null);
    const [amount, setAmount] = useState(''); const [method, setMethod] = useState('cash'); const [ref, setRef] = useState(''); const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

    useEffect(() => {
        if (!invoiceId) return;
        accApi.invoice(invoiceId).then((d) => pick({ id: d.id, code: d.code, title: d.title, term: d.term, due: d.due_date, balance: d.balance, student: `${d.student} (${d.student_code})` }))
            .catch((e) => setErr(errorMessage(e)));
    }, [invoiceId]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (q.trim().length < 2) { setHits([]); return; }
        const t = setTimeout(() => accApi.searchStudents(q.trim(), acc.yearId).then(setHits).catch(() => setHits([])), 250);
        return () => clearTimeout(t);
    }, [q, acc.yearId]);

    const pick = (t: Target) => { setTarget(t); setAmount(String(t.balance)); setErr(''); };
    const choose = async (h: StudentHit) => {
        setErr('');
        try { setStu(await accApi.student(h.id, acc.yearId)); setHits([]); setQ(''); } catch (e) { setErr(errorMessage(e)); }
    };

    const submit = async () => {
        if (!target) return;
        const n = Number(amount.replace(/[^\d]/g, ''));
        if (!n || n < 1000) { setErr('Số tiền tối thiểu 1.000đ'); return; }
        if (n > target.balance) { setErr(`Số tiền vượt quá số còn nợ (${vnd(target.balance)})`); return; }
        if (method !== 'cash' && !ref.trim()) { setErr('Nhập mã giao dịch để đối soát'); return; }
        setBusy(true); setErr('');
        try {
            const r = await accApi.collect({ invoice_id: target.id, amount: n, method, reference: ref.trim(), note: note.trim() });
            toast('ok', r.message + (r.data.balance_after === 0 ? ' — hóa đơn đã thu đủ' : ` — còn nợ ${vnd(r.data.balance_after)}`));
            onDone();
        } catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };

    const open = stu ? stu.invoices.filter((i) => i.balance > 0 && i.school_year_id === acc.yearId) : [];

    return (
        <Modal title="Lập phiếu thu" sub="Thu tiền trực tiếp tại quầy — phiếu được ghi nhận ngay" onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Đóng</button><button className={`${s.btn} ${s.primary}`} disabled={!target || busy} onClick={submit}>{busy ? 'Đang lưu…' : 'Xác nhận thu tiền'}</button></>}>
            {!target && (
                <>
                    <Field label="Tìm học sinh" hint="Gõ tên hoặc mã học sinh (từ 2 ký tự)">
                        <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="VD: Nguyễn Văn An hoặc hs250126" autoFocus /></div>
                    </Field>
                    {hits.length > 0 && <ul className={s.hitList}>{hits.map((h) => <li key={h.id}><button onClick={() => choose(h)}><b>{h.full_name}</b><span>{h.code} · {h.class_name ?? '—'}</span><em className={h.balance > 0 ? s.neg : s.pos}>{h.balance > 0 ? 'Nợ ' + vnd(h.balance) : 'Đã đủ'}</em></button></li>)}</ul>}
                    {stu && (
                        <div className={s.pickBox}>
                            <div className={s.pickHead}><b>{stu.full_name}</b><span>{stu.code} · Lớp {stu.class?.name ?? '—'}</span><button className={s.link} onClick={() => setStu(null)}>Đổi học sinh</button></div>
                            {open.length === 0 ? <div className={s.okLine}>Học sinh này không còn khoản nợ trong năm học đang chọn.</div> : open.map((i) => (
                                <button key={i.id} className={s.invPick} onClick={() => pick({ id: i.id, code: i.code, title: i.title, term: i.term, due: i.due_date, balance: i.balance, student: `${stu.full_name} (${stu.code})` })}>
                                    <span><b>{i.code}</b> · {TERM[i.term] ?? i.term}<small>{i.title}</small></span><em>{vnd(i.balance)}</em>
                                </button>
                            ))}
                        </div>
                    )}
                </>
            )}
            {target && (
                <>
                    <div className={s.pickBox}>
                        <div className={s.pickHead}><b>{target.student}</b><Chip tone="info">{TERM[target.term] ?? target.term}</Chip>{!invoiceId && <button className={s.link} onClick={() => setTarget(null)}>Đổi hóa đơn</button>}</div>
                        <div className={s.kv}><span>Hóa đơn</span><b>{target.code}</b><span>Hạn nộp</span><b>{fmtD(target.due)}</b><span>Còn nợ</span><b className={s.neg}>{vnd(target.balance)}</b></div>
                    </div>
                    <div className={s.formGrid}>
                        <Field label="Số tiền thu (đ)"><input className={s.input} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} /></Field>
                        <Field label="Hình thức"><select className={s.input} value={method} onChange={(e) => setMethod(e.target.value)}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                        {method !== 'cash' && <Field label="Mã giao dịch" hint="Mã trên sao kê / biên lai"><input className={s.input} value={ref} onChange={(e) => setRef(e.target.value)} maxLength={60} /></Field>}
                        <Field label="Ghi chú"><input className={s.input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} placeholder="Người nộp, ghi chú…" /></Field>
                    </div>
                    <div className={s.quick}>{[target.balance, Math.round(target.balance / 2)].filter((v, i, a) => v >= 1000 && a.indexOf(v) === i).map((v, i) => <button key={v} className={s.btn} onClick={() => setAmount(String(v))}>{i === 0 ? 'Thu đủ ' : 'Thu một nửa '}{vnd(v)}</button>)}</div>
                </>
            )}
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}