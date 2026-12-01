'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { KIND, fmtD, vnd } from '../format';
import type { StudentHit, Waivers } from '../types';
import { Card, Chip, Empty, ErrorBox, Field, Icon, Modal, Skeleton, useAsync, useToast } from '../ui';

export default function WaiversTab() {
    const acc = useAcc(); const toast = useToast(); const st = useAsync<Waivers>();
    const [q, setQ] = useState(''); const [add, setAdd] = useState(false);
    const load = () => st.run(() => accApi.waivers(acc.yearId, q));
    useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [q, acc.yearId, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const del = async (id: number, name: string) => {
        if (!window.confirm(`Xóa miễn giảm của ${name}?`)) return;
        try { const r = await accApi.delWaiver(id); toast('ok', r.message); acc.reload(); } catch (e) { toast('err', errorMessage(e)); }
    };
    const d = st.data;
    return (
        <div className={s.stack}>
            {d && <div className={s.stats3}>{d.by_kind.map((k) => <div key={k.kind} className={s.statPlain}><em>{k.label}</em><b>{k.c} học sinh</b></div>)}</div>}
            <Card title="Miễn giảm học phí" sub="Học sinh thuộc diện chính sách trong năm học" right={acc.me.can_write ? <button className={`${s.btn} ${s.primary}`} onClick={() => setAdd(true)}><Icon name="plus" size={15} /> Thêm miễn giảm</button> : undefined}>
                <div className={s.filters}><div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Tìm tên hoặc mã học sinh…" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
                {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={300} /> : d.items.length === 0 ? <Empty icon="gift" title="Chưa có học sinh được miễn giảm" /> : (
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Học sinh</th><th>Lớp</th><th>Diện</th><th className={s.r}>Tỷ lệ</th><th className={s.r}>Đã giảm trên hóa đơn</th><th>Người duyệt</th><th /></tr></thead>
                        <tbody>{d.items.map((w) => (
                            <tr key={w.id} className={s.click} onClick={() => acc.openStudent(w.student_id)}>
                                <td><b>{w.student}</b><small className={s.sub}>{w.student_code}</small></td><td>{w.class_name ?? '—'}</td><td>{w.label}{w.note && <small className={s.sub}>{w.note}</small>}</td>
                                <td className={s.r}><Chip tone={w.percent >= 100 ? 'ok' : 'info'}>{w.percent}%</Chip></td><td className={s.r}>{vnd(w.discount_total)}</td><td>{w.approved_by ?? '—'}<small className={s.sub}>{fmtD(w.created_at)}</small></td>
                                <td className={s.actions} onClick={(e) => e.stopPropagation()}>{acc.me.can_write && <button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => del(w.id, w.student)}>Xóa</button>}</td>
                            </tr>))}</tbody></table></div>
                )}
            </Card>
            {add && <AddDialog onClose={() => setAdd(false)} onDone={() => { setAdd(false); acc.reloadAll(); }} />}
        </div>
    );
}

function AddDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
    const acc = useAcc(); const toast = useToast();
    const [q, setQ] = useState(''); const [hits, setHits] = useState<StudentHit[]>([]); const [stu, setStu] = useState<StudentHit | null>(null);
    const [kind, setKind] = useState('poor_household'); const [percent, setPercent] = useState('100'); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    useEffect(() => { if (q.trim().length < 2) { setHits([]); return; } const t = setTimeout(() => accApi.searchStudents(q.trim(), acc.yearId).then(setHits).catch(() => setHits([])), 250); return () => clearTimeout(t); }, [q, acc.yearId]);
    const go = async () => {
        if (!stu) { setErr('Hãy chọn học sinh'); return; }
        const p = Number(percent); if (!p || p < 1 || p > 100) { setErr('Tỷ lệ từ 1 đến 100%'); return; }
        setBusy(true); setErr('');
        try { const r = await accApi.addWaiver(acc.yearId, { student_id: stu.id, kind, percent: p, note: note.trim() }); toast('ok', r.message); onDone(); } catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };
    return (
        <Modal title="Thêm miễn giảm học phí" sub="Áp dụng cho các hóa đơn lập từ thời điểm này" onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang lưu…' : 'Lưu miễn giảm'}</button></>}>
            {stu ? <div className={s.pickBox}><div className={s.pickHead}><b>{stu.full_name}</b><span>{stu.code} · {stu.class_name ?? '—'}</span><button className={s.link} onClick={() => setStu(null)}>Đổi</button></div></div> : (
                <><Field label="Học sinh"><div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gõ tên hoặc mã học sinh" autoFocus /></div></Field>
                    {hits.length > 0 && <ul className={s.hitList}>{hits.map((h) => <li key={h.id}><button onClick={() => { setStu(h); setHits([]); }}><b>{h.full_name}</b><span>{h.code} · {h.class_name ?? '—'}</span></button></li>)}</ul>}</>
            )}
            <div className={s.formGrid}>
                <Field label="Diện miễn giảm"><select className={s.input} value={kind} onChange={(e) => { setKind(e.target.value); setPercent(e.target.value === 'poor_household' || e.target.value === 'policy_family' ? '100' : e.target.value === 'near_poor' ? '50' : e.target.value === 'sibling' ? '10' : percent); }}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label="Tỷ lệ giảm (%)"><input className={s.input} inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value.replace(/[^\d]/g, ''))} /></Field>
            </div>
            <Field label="Ghi chú / hồ sơ kèm theo"><input className={s.input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} /></Field>
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}