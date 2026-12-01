'use client';
// Tab "Chuyển lớp & xếp lớp": học sinh chưa xếp lớp (chọn nhiều → xếp vào lớp), tra cứu học sinh để chuyển lớp, lịch sử chuyển.
import React, { useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Ico, KIND_L, Loading, Pager, Pill, ago, cl, fmtD, qs, useCl, useDebounced, useLoad, type Hist, type Page, isMale } from './lib';

type PoolRow = { id: number; code: string; name: string; gender: string; birth_date: string | null; admission_year: number | null };

export function TabMove() {
    const { yearId, tick, openMove, editable } = useCl();
    const [q, setQ] = useState(''); const dq = useDebounced(q); const [sel, setSel] = useState<number[]>([]); const [hp, setHp] = useState(1);
    const P = useLoad<{ data: PoolRow[]; total: number }>(() => cl(`pool${qs({ year_id: yearId, q: dq })}`), [yearId, dq, tick]);
    const H = useLoad<Page<Hist>>(() => cl(`history${qs({ kind: 'move', page: hp, per: 10 })}`), [hp, tick]);
    const rows = P.data?.data || []; const all = rows.length > 0 && rows.every((r) => sel.includes(r.id));
    const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    return (
        <div className="cl-stack-y">
            <Card title="Học sinh chưa xếp lớp" icon="inbox" right={<Pill c={P.data?.total ? 'warn' : 'ok'}>{P.data?.total ?? 0} học sinh</Pill>}>
                <div className="cl-filters" style={{ marginBottom: 10 }}>
                    <label className="cl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên hoặc mã học sinh…" /></label>
                    {editable && <Btn kind="primary" icon="swap" disabled={!sel.length} onClick={() => openMove(sel, null)}>Xếp {sel.length || ''} học sinh vào lớp</Btn>}
                    {editable && <Btn icon="search" onClick={() => openMove([], null)}>Tra cứu học sinh để chuyển lớp</Btn>}
                </div>
                {P.err && !P.data ? <ErrorBox msg={P.err} retry={() => P.reload()} /> : !P.data ? <Loading rows={4} /> : rows.length === 0 ? <Empty icon="check" title="Mọi học sinh đã có lớp" hint="Học sinh mới nhập học sẽ xuất hiện tại đây để xếp lớp." /> : (
                    <div className="cl-tbl-wrap"><table className="cl-tbl"><thead><tr><th style={{ width: 36 }}><input type="checkbox" aria-label="Chọn tất cả" checked={all} onChange={() => setSel(all ? [] : rows.map((r) => r.id))} /></th><th>Mã</th><th>Họ tên</th><th>Giới tính</th><th>Ngày sinh</th><th>Năm nhập học</th></tr></thead>
                        <tbody>{rows.map((r) => (<tr key={r.id} className="clk" onClick={() => toggle(r.id)}><td><input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} onClick={(e) => e.stopPropagation()} aria-label={`Chọn ${r.name}`} /></td><td>{r.code}</td><td><b>{r.name}</b></td><td>{isMale(r.gender) ? 'Nam' : 'Nữ'}</td><td>{fmtD(r.birth_date)}</td><td>{r.admission_year || '—'}</td></tr>))}</tbody></table></div>)}
            </Card>
            <Card title="Lịch sử chuyển lớp" icon="list" pad={false}>
                {H.err && !H.data ? <ErrorBox msg={H.err} retry={() => H.reload()} /> : !H.data ? <Loading rows={3} /> : H.data.data.length === 0 ? <Empty title="Chưa có lần chuyển lớp nào" /> : (
                    <><div className="cl-list">{H.data.data.map((h) => (<div key={h.id} className="cl-row static"><span className="rk"><Ico n={KIND_L[h.kind]?.i || 'swap'} s={14} /></span><div><b>{h.summary}</b><small>{h.reason ? `Lý do: ${h.reason} · ` : ''}{h.actor || 'Hệ thống'} · {ago(h.created_at)}</small></div></div>))}</div>
                        <Pager page={H.data.meta.page} pages={H.data.meta.pages} total={H.data.meta.total} onPage={setHp} /></>)}
            </Card>
        </div>
    );
}