'use client';

import Link from 'next/link';
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { errMsg, get, send } from './api';
import type { BankLine, CandidateRes, ImportResult, ImportRow, Statement } from './bankTypes';
import { fdate, num, vnd } from './format';
import { BASE } from './Shell';
import { useToast } from './Toast';
import { Empty, Field, Icon, Modal, Skeleton, Spinner } from './ui';

/* ====================================================================== đọc file CSV */

/** Tách CSV/TSV có hỗ trợ ngoặc kép; tự nhận dấu phân cách , ; hoặc tab. */
export function parseCsv(text: string): string[][] {
    const t = text.replace(/^﻿/, '');
    const first = t.split(/\r?\n/).find((l) => l.trim()) || '';
    const cnt = (c: string) => first.split(c).length - 1;
    const delim = cnt('\t') > 0 ? '\t' : cnt(';') >= cnt(',') && cnt(';') > 0 ? ';' : ',';
    const rows: string[][] = [];
    let row: string[] = []; let cur = ''; let q = false;
    for (let i = 0; i < t.length; i++) {
        const c = t[i];
        if (q) {
            if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
        } else if (c === '"') q = true;
        else if (c === delim) { row.push(cur); cur = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && t[i + 1] === '\n') i++;
            row.push(cur); cur = '';
            if (row.some((x) => x.trim() !== '')) rows.push(row);
            row = [];
        } else cur += c;
    }
    row.push(cur);
    if (row.some((x) => x.trim() !== '')) rows.push(row);
    return rows.map((r) => r.map((x) => x.trim()));
}

/** "1.500.000" | "1,500,000" | "1500000.50" | "(200.000)" → số nguyên đồng. */
export function parseMoney(s: string | undefined): number {
    if (!s) return 0;
    let v = s.trim(); if (!v) return 0;
    const neg = /^\(.*\)$/.test(v) || v.startsWith('-');
    v = v.replace(/[^\d.,]/g, '');
    if (!v) return 0;
    const lastDot = v.lastIndexOf('.'); const lastCom = v.lastIndexOf(',');
    if (lastDot >= 0 && lastCom >= 0) {
        const dec = Math.max(lastDot, lastCom);
        v = v.slice(0, dec).replace(/[.,]/g, '') + '.' + v.slice(dec + 1);
    } else if (lastDot >= 0 || lastCom >= 0) {
        const sep = lastDot >= 0 ? '.' : ',';
        const parts = v.split(sep);
        v = parts.length > 2 || parts[parts.length - 1].length === 3 ? parts.join('') : parts.join('.');
    }
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? (neg ? -n : n) : 0;
}

const GUESS: Record<string, RegExp> = {
    date: /ng[àa]y|date|th[ờo]i gian|time/i,
    ref: /m[ãa] (gd|giao d[ịi]ch)|s[ốo] (ct|tham chi[ếe]u)|ref|trace|fT/i,
    description: /n[ộo]i dung|di[ễe]n gi[ảa]i|m[ôo] t[ảa]|description|detail|remark/i,
    credit: /c[óo]|ti[ềe]n v[àa]o|credit|thu/i,
    debit: /n[ợo]|ti[ềe]n ra|debit|chi/i,
    balance: /s[ốo] d[ưu]|balance/i,
    amount: /s[ốo] ti[ềe]n|amount|gi[áa] tr[ịi]/i,
};
type Map = { date: number; ref: number; description: number; credit: number; debit: number; balance: number; amount: number };

function guessMap(head: string[]): Map {
    const m: Map = { date: -1, ref: -1, description: -1, credit: -1, debit: -1, balance: -1, amount: -1 };
    (['date', 'ref', 'description', 'balance', 'credit', 'debit', 'amount'] as const).forEach((k) => {
        const i = head.findIndex((h, idx) => GUESS[k].test(h) && !Object.values(m).includes(idx));
        if (i >= 0) m[k] = i;
    });
    return m;
}

export const SAMPLE_CSV = '﻿Ngày GD,Mã giao dịch,Nội dung,Ghi có,Ghi nợ,Số dư\n'
    + '15/09/2026,FT26258000123,NOP HP HD2026-00012 HS260015 NGUYEN VAN AN,2500000,,485000000\n'
    + '16/09/2026,FT26259000456,PH TRAN THI BINH NOP TIEN,1800000,,486800000\n'
    + '17/09/2026,FT26260000789,HOAN TRA HT26000003,,300000,486500000\n';

/* ====================================================================== nhập sao kê */

export function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: (r: ImportResult) => void }) {
    const toast = useToast();
    const [bank, setBank] = useState('Vietcombank');
    const [acc, setAcc] = useState('');
    const [closing, setClosing] = useState('');
    const [note, setNote] = useState('');
    const [auto, setAuto] = useState(true);
    const [raw, setRaw] = useState('');
    const [grid, setGrid] = useState<string[][]>([]);
    const [hasHead, setHasHead] = useState(true);
    const [map, setMap] = useState<Map>({ date: -1, ref: -1, description: -1, credit: -1, debit: -1, balance: -1, amount: -1 });
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const fileRef = useRef<HTMLInputElement>(null);

    const load = (text: string) => {
        setRaw(text);
        const g = parseCsv(text);
        setGrid(g);
        if (g.length) {
            const looksHead = g[0].some((c) => /[a-zA-ZÀ-ỹ]{3,}/.test(c) && !/^\d/.test(c)) && !/^\d{1,4}[\/\-.]\d{1,2}[\/\-.]\d{1,4}$/.test(g[0][0] || '');
            setHasHead(looksHead);
            setMap(guessMap(looksHead ? g[0] : g[0].map((_, i) => String(i))));
            if (!looksHead) setMap({ date: 0, ref: g[0].length > 5 ? 1 : -1, description: Math.min(2, g[0].length - 1), credit: 3, debit: 4, balance: 5, amount: -1 });
        }
    };
    const onFile = (f?: File) => {
        if (!f) return;
        if (/\.xlsx?$/i.test(f.name)) { setErr('Chưa đọc trực tiếp file Excel. Hãy mở file trong Excel → Lưu thành → "CSV UTF-8" rồi chọn lại.'); return; }
        setErr('');
        const r = new FileReader();
        r.onload = () => load(String(r.result || ''));
        r.readAsText(f, 'utf-8');
    };

    const head = hasHead && grid.length ? grid[0] : (grid[0] || []).map((_, i) => `Cột ${i + 1}`);
    const body = hasHead ? grid.slice(1) : grid;
    const rows: ImportRow[] = useMemo(() => body.map((r): ImportRow => {
        const at = (i: number) => (i >= 0 ? r[i] || '' : '');
        let credit = parseMoney(at(map.credit)); let debit = parseMoney(at(map.debit));
        if (map.amount >= 0 && !credit && !debit) { const a = parseMoney(at(map.amount)); if (a >= 0) credit = a; else debit = -a; }
        credit = Math.abs(credit); debit = Math.abs(debit);
        return { date: at(map.date), ref: at(map.ref), description: at(map.description), credit, debit, balance: map.balance >= 0 && at(map.balance) ? parseMoney(at(map.balance)) : null };
    }).filter((r) => r.date || r.credit || r.debit), [body, map]);

    const valid = rows.filter((r) => r.date && (r.credit > 0 || r.debit > 0) && !(r.credit > 0 && r.debit > 0));
    const sumIn = valid.reduce((a, r) => a + r.credit, 0);
    const sumOut = valid.reduce((a, r) => a + r.debit, 0);
    const mapOk = map.date >= 0 && (map.credit >= 0 || map.debit >= 0 || map.amount >= 0);

    const submit = async () => {
        if (!bank.trim()) { setErr('Vui lòng nhập tên ngân hàng.'); return; }
        if (!valid.length) { setErr('Không có dòng hợp lệ để nhập.'); return; }
        setBusy(true); setErr('');
        try {
            const { data, message } = await send<ImportResult>('post', '/bank/statements/import', {
                bank_name: bank.trim(), account_no: acc.trim() || null, closing_balance: closing ? parseMoney(closing) : null, note: note.trim() || null, auto_match: auto,
                rows: valid.map((r) => ({ date: r.date, ref: r.ref, description: r.description, credit: r.credit, debit: r.debit, balance: r.balance })),
            });
            toast.success('Nhập sao kê thành công', message);
            onDone(data);
        } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
    };

    const sel = (k: keyof Map, label: string) => (
        <Field label={label}>
            <select className="fx-sel" value={map[k]} onChange={(e) => setMap({ ...map, [k]: Number(e.target.value) })}>
                <option value={-1}>— không có —</option>
                {head.map((h, i) => <option key={i} value={i}>{h || `Cột ${i + 1}`}</option>)}
            </select>
        </Field>
    );

    return (
        <Modal title="Nhập sao kê ngân hàng" size="xl" onClose={onClose} footer={<>
            <button className="fx-btn" onClick={onClose}>Hủy</button>
            <button className="fx-btn pri" disabled={busy || !valid.length || !mapOk} onClick={submit}>{busy ? <Spinner /> : <Icon name="download" />} Nhập {valid.length ? num(valid.length) : ''} dòng</button>
        </>}>
            <div className="fx-col" style={{ gap: 16 }}>
                <div className="fx-grid fx-g2">
                    <Field label="Ngân hàng *"><input className="fx-in" value={bank} onChange={(e) => setBank(e.target.value)} placeholder="Vietcombank, BIDV, Agribank…" /></Field>
                    <Field label="Số tài khoản"><input className="fx-in" value={acc} onChange={(e) => setAcc(e.target.value)} placeholder="0071000888999" /></Field>
                    <Field label="Số dư cuối kỳ (nếu có)"><input className="fx-in" value={closing} onChange={(e) => setClosing(e.target.value)} placeholder="485.000.000" /></Field>
                    <Field label="Ghi chú đợt"><input className="fx-in" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sao kê tháng 9/2026" /></Field>
                </div>

                <div className="fx-card fx-pad fx-col" style={{ background: 'var(--card2)', boxShadow: 'none' }}>
                    <div className="fx-between">
                        <b>File sao kê (CSV)</b>
                        <div className="fx-row">
                            <a className="fx-btn sm" href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`} download="sao-ke-mau.csv"><Icon name="file" /> Tải file mẫu</a>
                            <button className="fx-btn sm pri" onClick={() => fileRef.current?.click()}><Icon name="plus" /> Chọn file</button>
                            <input ref={fileRef} type="file" accept=".csv,.txt,.tsv" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
                        </div>
                    </div>
                    <textarea className="fx-ta" style={{ height: 96, padding: 10, fontFamily: 'monospace', fontSize: 13 }} placeholder="…hoặc dán nội dung sao kê (copy từ Excel / Internet Banking) vào đây"
                              value={raw} onChange={(e) => load(e.target.value)} />
                </div>

                {grid.length > 0 && (
                    <>
                        <label className="fx-row" style={{ gap: 8, fontWeight: 700 }}><input type="checkbox" checked={hasHead} onChange={(e) => { setHasHead(e.target.checked); if (e.target.checked) setMap(guessMap(grid[0])); }} /> Dòng đầu tiên là tiêu đề cột</label>
                        <div className="fx-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
                            {sel('date', 'Cột Ngày *')}{sel('ref', 'Cột Mã giao dịch')}{sel('description', 'Cột Nội dung')}
                            {sel('credit', 'Cột Tiền vào (Ghi có)')}{sel('debit', 'Cột Tiền ra (Ghi nợ)')}{sel('balance', 'Cột Số dư')}
                        </div>
                        {map.credit < 0 && map.debit < 0 && <div className="fx-grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>{sel('amount', 'Cột Số tiền (âm = tiền ra)')}</div>}

                        <div className="fx-alert info">
                            <Icon name="check" /><div className="grow"><b>{num(valid.length)}</b> / {num(rows.length)} dòng hợp lệ · tiền vào <b>{vnd(sumIn)}</b> · tiền ra <b>{vnd(sumOut)}</b>
                            {rows.length - valid.length > 0 && <> · <span style={{ color: 'var(--bad)' }}>{rows.length - valid.length} dòng sẽ bị bỏ (thiếu ngày/tiền)</span></>}</div>
                        </div>
                        <div className="fx-card" style={{ overflow: 'hidden', boxShadow: 'none' }}>
                            <div className="fx-tw" style={{ maxHeight: 230 }}><table className="fx-table">
                                <thead><tr><th>Ngày</th><th>Mã GD</th><th>Nội dung</th><th className="fx-r">Tiền vào</th><th className="fx-r">Tiền ra</th></tr></thead>
                                <tbody>{rows.slice(0, 8).map((r, i) => (
                                    <tr key={i}><td>{r.date}</td><td>{r.ref || '—'}</td><td style={{ maxWidth: 280 }}>{r.description || '—'}</td>
                                        <td className="fx-r fx-num" style={{ color: 'var(--ok)' }}>{r.credit ? vnd(r.credit) : ''}</td><td className="fx-r fx-num" style={{ color: 'var(--bad)' }}>{r.debit ? vnd(r.debit) : ''}</td></tr>
                                ))}</tbody>
                            </table></div>
                        </div>
                        <label className="fx-row" style={{ gap: 8, fontWeight: 700 }}><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Tự động khớp với phiếu thu / hoàn trả ngay sau khi nhập</label>
                    </>
                )}
                {err && <div className="fx-alert bad"><Icon name="alert" /><div className="grow">{err}</div></div>}
            </div>
        </Modal>
    );
}

/* ====================================================================== khớp tay */

export function MatchModal({ line, onClose, onDone }: { line: BankLine; onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const [q, setQ] = useState('');
    const [data, setData] = useState<CandidateRes | null>(null);
    const [loading, setLoading] = useState(true);
    const [pick, setPick] = useState<string | null>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const amount = line.credit || line.debit;

    useEffect(() => {
        setLoading(true);
        const t = setTimeout(() => {
            get<CandidateRes>(`/bank/lines/${line.id}/candidates`, { q: q.trim() }).then(setData).catch((e) => setErr(errMsg(e))).finally(() => setLoading(false));
        }, q ? 350 : 0);
        return () => clearTimeout(t);
    }, [line.id, q]);

    const items = data?.items || [];
    const chosen = items.find((c) => `${c.kind}-${c.payment?.id ?? c.refund?.id}` === pick);
    const diff = chosen ? chosen.diff : 0;
    const submit = async () => {
        if (!chosen) return;
        setBusy(true); setErr('');
        try {
            const body = chosen.kind === 'payment' ? { payment_id: chosen.payment!.id, note: note.trim() || null } : { refund_id: chosen.refund!.id, note: note.trim() || null };
            const { message } = await send('post', `/bank/lines/${line.id}/match`, body);
            toast.success('Đã khớp', message); onDone();
        } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Modal title={line.credit ? 'Khớp tiền vào với phiếu thu' : 'Khớp tiền ra với hoàn trả'} size="xl" onClose={onClose} footer={<>
            <button className="fx-btn" onClick={onClose}>Đóng</button>
            <button className="fx-btn pri" disabled={!chosen || busy} onClick={submit}>{busy ? <Spinner /> : <Icon name="check" />} Xác nhận khớp</button>
        </>}>
            <div className="fx-col" style={{ gap: 14 }}>
                <div className="fx-hero" style={{ padding: '16px 20px', borderRadius: 18 }}>
                    <div className="fx-between" style={{ position: 'relative' }}>
                        <div><small style={{ opacity: .8 }}>{fdate(line.txn_date)} · {line.txn_ref || 'không có mã GD'}</small>
                            <div style={{ fontWeight: 700, fontSize: 16, marginTop: 4 }}>{line.description || '(không có nội dung)'}</div></div>
                        <div style={{ fontSize: 26, fontWeight: 800 }} className="fx-num">{line.credit ? '+' : '−'}{vnd(amount)}</div>
                    </div>
                </div>
                <div className="fx-search"><Icon name="search" /><input className="fx-in" placeholder="Tìm thêm theo tên học sinh, mã HS, mã phiếu thu, mã hóa đơn…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                {loading && !data ? <Skeleton h={90} /> : items.length === 0 ? (
                    <Empty icon="search" title="Chưa có ứng viên phù hợp" text="Thử tìm theo tên học sinh hoặc mã phiếu thu. Nếu là khoản không thuộc học phí, hãy chọn “Bỏ qua” ở dòng này." />
                ) : (
                    <div className="fx-col" style={{ gap: 10, opacity: loading ? 0.6 : 1 }}>
                        {items.map((c) => {
                            const key = `${c.kind}-${c.payment?.id ?? c.refund?.id}`;
                            const d = c.diff;
                            return (
                                <button key={key} className={`fx-pick ${pick === key ? 'on' : ''}`} onClick={() => setPick(key)}>
                                    <div className="fx-grow">
                                        {c.kind === 'payment' && c.payment ? (<>
                                            <b>{c.payment.student_name} <span className="fx-muted">· {c.payment.student_code} · {c.payment.class_name || '—'}</span></b>
                                            <div className="fx-muted fx-small">Phiếu {c.payment.receipt_code} · HĐ {c.payment.invoice_code} · {fdate(c.payment.paid_at)}{c.payment.reference ? ` · ${c.payment.reference}` : ''}{c.payment.status === 'pending' ? ' · chờ xác nhận' : ''}</div>
                                        </>) : c.refund ? (<>
                                            <b>{c.refund.student_name} <span className="fx-muted">· {c.refund.student_code}</span></b>
                                            <div className="fx-muted fx-small">Hoàn trả {c.refund.code}</div>
                                        </>) : null}
                                        <div className="fx-row" style={{ marginTop: 6, gap: 6, flexWrap: 'wrap' }}>
                                            {c.strong && <span className="fx-tag g">Rất khớp</span>}
                                            {c.why.map((w) => <span key={w} className="fx-tag">{w}</span>)}
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <div className="fx-strong fx-num">{vnd(c.payment?.amount ?? c.refund?.amount)}</div>
                                        <div className="fx-small fx-num" style={{ color: d === 0 ? 'var(--ok)' : 'var(--warn)', fontWeight: 700 }}>{d === 0 ? 'Đúng số tiền' : `Lệch ${d > 0 ? '+' : '−'}${vnd(Math.abs(d))}`}</div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
                {chosen && (
                    <Field label={diff !== 0 ? `Ghi chú giải thích chênh lệch ${vnd(Math.abs(diff))} (bắt buộc)` : 'Ghi chú (không bắt buộc)'}>
                        <input className="fx-in" value={note} onChange={(e) => setNote(e.target.value)} placeholder={diff !== 0 ? 'Ví dụ: ngân hàng thu phí chuyển khoản 20.000đ' : ''} />
                    </Field>
                )}
                {err && <div className="fx-alert bad"><Icon name="alert" /><div className="grow">{err}</div></div>}
            </div>
        </Modal>
    );
}

/* ====================================================================== hộp nhập lý do (dùng chung) */

export function ReasonModal({ title, label, hint, confirm, danger, required = true, extra, onClose, onSubmit }: {
    title: string; label: string; hint?: string; confirm: string; danger?: boolean; required?: boolean;
    extra?: (set: (v: boolean) => void, on: boolean) => ReactNode;
    onClose: () => void; onSubmit: (text: string, flag: boolean) => Promise<void>;
}) {
    const [text, setText] = useState('');
    const [flag, setFlag] = useState(false);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const go = async () => {
        if (required && text.trim().length < 3) { setErr('Vui lòng nhập ít nhất 3 ký tự.'); return; }
        setBusy(true); setErr('');
        try { await onSubmit(text.trim(), flag); } catch (e) { setErr(errMsg(e)); setBusy(false); }
    };
    return (
        <Modal title={title} onClose={onClose} footer={<>
            <button className="fx-btn" onClick={onClose}>Hủy</button>
            <button className={`fx-btn ${danger ? 'bad' : 'pri'}`} disabled={busy} onClick={go}>{busy && <Spinner />} {confirm}</button>
        </>}>
            <div className="fx-col" style={{ gap: 14 }}>
                {hint && <div className="fx-alert info"><Icon name="alert" /><div className="grow">{hint}</div></div>}
                {extra?.(setFlag, flag)}
                <Field label={label + (required ? ' *' : '')}><textarea className="fx-ta" style={{ height: 90, padding: 10 }} autoFocus value={text} onChange={(e) => setText(e.target.value)} /></Field>
                {err && <div className="fx-alert bad"><Icon name="alert" /><div className="grow">{err}</div></div>}
            </div>
        </Modal>
    );
}

/* ====================================================================== chi tiết một đợt */

export function StatementDrawer({ id, onClose, onChanged, onOpenLines }: { id: number; onClose: () => void; onChanged: () => void; onOpenLines: (id: number) => void }) {
    type D = Statement & { payments_missing: { count: number; amount: number }; payments_total: number; daily: { date: string; credit: number; debit: number; matched: number }[] };
    const [d, setD] = useState<D | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => { get<D>(`/bank/statements/${id}`).then(setD).catch((e) => setErr(errMsg(e))); }, [id]);
    const s = d?.summary;
    const max = Math.max(1, ...(d?.daily.map((x) => x.credit) || [0]));
    return (
        <Modal drawer title={d ? <>Đợt {d.code} <span className={`fx-chip ${d.status === 'open' ? 'open' : 'confirmed'}`} style={{ marginLeft: 8 }}>{d.status === 'open' ? 'Đang mở' : 'Đã chốt'}</span></> : 'Chi tiết đợt'} onClose={onClose}
               footer={d && <><button className="fx-btn" onClick={onClose}>Đóng</button><button className="fx-btn pri" onClick={() => { onOpenLines(d.id); onClose(); }}>Xem các dòng giao dịch <Icon name="arrow" size={14} /></button></>}>
            {err ? <div className="fx-alert bad"><Icon name="alert" /><div className="grow">{err}</div></div> : !d || !s ? <Skeleton h={220} /> : (
                <div className="fx-col" style={{ gap: 16 }}>
                    <dl className="fx-dl">
                        <dt>Ngân hàng</dt><dd>{d.bank_name}{d.account_no ? ` · ${d.account_no}` : ''}</dd>
                        <dt>Kỳ sao kê</dt><dd>{fdate(d.period_from)} → {fdate(d.period_to)}</dd>
                        <dt>Số dư cuối kỳ</dt><dd>{d.closing_balance == null ? '—' : vnd(d.closing_balance)}</dd>
                        <dt>Nhập bởi</dt><dd>{d.imported_by} · {fdate(d.imported_at)}</dd>
                        {d.note && <><dt>Ghi chú</dt><dd>{d.note}</dd></>}
                        {d.status === 'closed' && <><dt>Chốt bởi</dt><dd>{d.closed_by} · {fdate(d.closed_at)}{d.close_note ? ` · ${d.close_note}` : ''}</dd></>}
                    </dl>
                    <div className="fx-grid fx-g2">
                        <div className="fx-card fx-pad"><small className="fx-muted">Tổng tiền vào</small><div className="fx-h2 fx-num" style={{ color: 'var(--ok)' }}>{vnd(s.credit)}</div><small className="fx-muted">đã khớp {vnd(s.credit_matched)}</small></div>
                        <div className="fx-card fx-pad"><small className="fx-muted">Tổng tiền ra</small><div className="fx-h2 fx-num" style={{ color: 'var(--bad)' }}>{vnd(s.debit)}</div><small className="fx-muted">đã khớp {vnd(s.debit_matched)}</small></div>
                    </div>
                    <div className="fx-card fx-pad fx-col">
                        <div className="fx-between"><b>Tiến độ đối soát</b><b>{s.rate}%</b></div>
                        <div className="fx-bar"><i style={{ width: `${s.rate}%` }} /></div>
                        <div className="fx-row" style={{ gap: 18, flexWrap: 'wrap' }}>
                            <span className="fx-tag g">{s.matched} đã khớp</span><span className="fx-tag w">{s.unmatched} chưa khớp</span><span className="fx-tag">{s.ignored} bỏ qua</span>
                            {s.diff_lines > 0 && <span className="fx-tag w">{s.diff_lines} dòng lệch tiền ({vnd(s.diff_total)})</span>}
                        </div>
                    </div>
                    <div className="fx-alert warn"><Icon name="alert" /><div className="grow">Có <b>{d.payments_missing.count}</b> phiếu thu chuyển khoản đã xác nhận trong kỳ ({vnd(d.payments_missing.amount)}) <b>chưa thấy trên sao kê</b>. Tổng phiếu CK trong kỳ: {vnd(d.payments_total)}.</div></div>
                    {d.daily.length > 0 && (
                        <div className="fx-card fx-pad">
                            <b>Tiền vào theo ngày</b>
                            <div className="fx-bars" style={{ overflowX: 'auto' }}>{d.daily.slice(-14).map((x) => (
                                <div key={x.date} title={`${fdate(x.date)}: ${vnd(x.credit)}`}><i style={{ height: `${Math.max(3, (x.credit / max) * 80)}%` }} /><small>{fdate(x.date).slice(0, 5)}</small></div>
                            ))}</div>
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
}

/* ====================================================================== liên kết nhanh */

export function StudentLink({ id, name, code }: { id: number; name: string; code: string }) {
    return <div><Link href={`${BASE}/${id}`}><b style={{ color: 'var(--brand)' }}>{name}</b></Link><small className="fx-muted" style={{ display: 'block' }}>{code}</small></div>;
}