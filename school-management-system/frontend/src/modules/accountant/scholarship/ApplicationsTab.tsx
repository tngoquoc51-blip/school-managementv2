'use client';
import { useCallback, useEffect, useState } from 'react';
import { APP_STATUS, CONDUCT_TONE, fmtDate, fmtMoney, needLabel } from './constants';
import { errMsg, sch } from './scholarshipService';
import type { Application, Paged, TabProps } from './types';
import { Avatar, Badge, Empty, Field, Icon, Modal, Pager, SkelRows, useUI } from './ui';

const TABS: [string, string][] = [['', 'Tất cả'], ['pending', 'Chờ xử lý'], ['submitted', 'Chờ tiếp nhận'], ['reviewing', 'Đang thẩm định'], ['need_info', 'Cần bổ sung'], ['recommended', 'Chờ BGH duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối']];

export default function ApplicationsTab({ meta, yearId, tick, refresh, openApp, newApp, filter }: TabProps) {
    const { toast } = useUI();
    const init = { q: '', status: 'pending', program_id: '', grade: '', class_id: '', sort: '', ...(filter ?? {}) };
    const [f, setF] = useState(init);
    const [page, setPage] = useState(1);
    const [data, setData] = useState<{ counts: Record<string, number>; list: Paged<Application> } | null>(null);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [bulk, setBulk] = useState<null | 'reject' | 'approve' | 'recommend'>(null);
    const [note, setNote] = useState('');
    const [force, setForce] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => { if (filter) { setF({ ...init, ...filter, status: filter.status ?? '' }); setPage(1); setSel(new Set()); } }, [filter]);
    const load = useCallback(() => { setData(null); sch.applications({ ...f, year_id: yearId, page, per_page: 15 }).then(setData).catch((e) => { toast('error', 'Không tải được hồ sơ', errMsg(e)); setData({ counts: {}, list: { data: [], current_page: 1, last_page: 1, total: 0, per_page: 15 } }); }); }, [f, yearId, page]);
    useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [load, tick]);

    const set = (k: string, v: string) => { setF((s) => ({ ...s, [k]: v })); setPage(1); setSel(new Set()); };
    const c = data?.counts ?? {};
    const count = (k: string) => (k === '' ? Object.values(c).reduce((a, b) => a + Number(b), 0) : k === 'pending' ? ['submitted', 'reviewing', 'need_info', 'recommended'].reduce((a, s) => a + Number(c[s] ?? 0), 0) : Number(c[k] ?? 0));
    const rows = data?.list.data ?? [];
    const selectable = rows.filter((r) => !['approved', 'rejected', 'withdrawn'].includes(r.status));
    const allOn = selectable.length > 0 && selectable.every((r) => sel.has(r.id));

    const runBulk = async (action: 'review' | 'reject' | 'approve' | 'recommend') => {
        setBusy(true);
        try {
            const r = await sch.bulk({ ids: [...sel], action, note: note || null, force });
            toast(r.failed?.length ? 'warn' : 'success', r.message, r.failed?.[0]?.message);
            setBulk(null); setNote(''); setSel(new Set()); refresh();
        } catch (e) { toast('error', 'Thao tác hàng loạt thất bại', errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <section className="sc-card">
            <div className="sc-card-h"><h3>Hồ sơ xét duyệt</h3>
                <button className="sc-btn sm" onClick={() => sch.exportCsv('applications', { year_id: yearId }).then(() => toast('success', 'Đã xuất file CSV')).catch((e) => toast('error', 'Xuất thất bại', errMsg(e)))}><Icon n="download" />Xuất CSV</button>
                <button className="sc-btn sm primary" onClick={() => newApp()}><Icon n="plus" />Tiếp nhận hồ sơ</button></div>
            <div className="sc-chips" style={{ padding: '14px 18px 0' }}>
                {TABS.map(([k, l]) => <button key={k} className={`sc-chip ${f.status === k ? 'on' : ''}`} onClick={() => set('status', k)}>{l} ({count(k)})</button>)}
            </div>
            <div className="sc-filters">
                <input className="sc-input" placeholder="Tìm tên, mã học sinh, mã hồ sơ…" value={f.q} onChange={(e) => set('q', e.target.value)} />
                <select className="sc-select" value={f.program_id} onChange={(e) => set('program_id', e.target.value)}><option value="">Mọi chương trình</option>{meta.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <select className="sc-select" value={f.grade} onChange={(e) => set('grade', e.target.value)}><option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                <select className="sc-select" value={f.sort} onChange={(e) => set('sort', e.target.value)}><option value="">Mới nhất trước</option><option value="score">Điểm ưu tiên cao trước</option></select>
            </div>

            {!data ? <SkelRows /> : !rows.length ? <Empty icon="file" text="Không có hồ sơ nào ở mục này" /> : (
                <div className="sc-table-wrap"><table className="sc-table">
                    <thead><tr><th style={{ width: 34 }}><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(selectable.map((r) => r.id)))} aria-label="Chọn tất cả" /></th>
                        <th>Hồ sơ</th><th>Học sinh</th><th>Chương trình</th><th className="num">TB</th><th>Ưu tiên</th><th className="num">Đề xuất</th><th>Trạng thái</th></tr></thead>
                    <tbody>{rows.map((r) => {
                        const st = APP_STATUS[r.status]; const dis = ['approved', 'rejected', 'withdrawn'].includes(r.status);
                        return (
                            <tr key={r.id} className="row" onClick={() => openApp(r.id)}>
                                <td onClick={(e) => e.stopPropagation()}><input type="checkbox" disabled={dis} checked={sel.has(r.id)} onChange={() => setSel((s) => { const n = new Set(s); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })} /></td>
                                <td><span className="sc-mono">{r.code}</span><small style={{ display: 'block', color: 'var(--muted)' }}>{fmtDate(r.created_at)}</small></td>
                                <td><div className="sc-cell"><Avatar name={r.student_name ?? '?'} /><div>{r.student_name}<small>{r.student_code} · {r.class_name}</small></div></div></td>
                                <td>{r.program_name}<div style={{ display: 'flex', gap: 5, marginTop: 3 }}>{r.need_tag && <Badge tone="warn">{needLabel(r.need_tag)}</Badge>}{r.conduct && <Badge tone={CONDUCT_TONE[r.conduct] ?? 'mute'}>{r.conduct}</Badge>}</div></td>
                                <td className="num"><b>{r.gpa ?? '—'}</b></td>
                                <td><span className="sc-score"><span className="sc-meter gold"><i style={{ width: `${r.score}%` }} /></span><b>{r.score}</b></span></td>
                                <td className="num sc-money">{fmtMoney(r.proposed_amount)}</td>
                                <td><Badge tone={st.tone}>{st.label}</Badge></td></tr>);
                    })}</tbody></table></div>)}
            {data && <Pager page={data.list.current_page} last={data.list.last_page} total={data.list.total} onPage={setPage} />}

            {sel.size > 0 && (
                <div className="sc-bulkbar"><b>Đã chọn {sel.size} hồ sơ</b>
                    <button className="sc-btn sm" onClick={() => runBulk('review')}>Tiếp nhận thẩm định</button>
                    <button className="sc-btn sm" onClick={() => { setBulk('recommend'); setNote(''); }}>Đề xuất BGH</button>
                    <button className="sc-btn sm primary" onClick={() => { setBulk('approve'); setNote(''); }}>Duyệt cấp</button>
                    <button className="sc-btn sm" onClick={() => { setBulk('reject'); setNote(''); }}>Từ chối</button>
                    <button className="sc-btn sm" onClick={() => setSel(new Set())}>Bỏ chọn</button></div>)}

            {bulk && (
                <Modal title={{ approve: `Duyệt cấp ${sel.size} hồ sơ`, reject: `Từ chối ${sel.size} hồ sơ`, recommend: `Đề xuất BGH duyệt ${sel.size} hồ sơ` }[bulk]} onClose={() => setBulk(null)}
                       footer={<><button className="sc-btn" onClick={() => setBulk(null)}>Hủy</button><button className={`sc-btn ${bulk === 'reject' ? 'danger' : 'primary'}`} disabled={busy || (bulk === 'reject' && !note.trim())} onClick={() => runBulk(bulk)}>{busy ? 'Đang xử lý…' : 'Xác nhận'}</button></>}>
                    {bulk === 'approve' && <div className="sc-hint-box">Mỗi hồ sơ được duyệt theo mức đề xuất. Hệ thống tự kiểm tra suất, ngân sách, quỹ và hạn mức; hồ sơ không đạt sẽ được báo lại, không bị duyệt nhầm.</div>}
                    <Field label={bulk === 'reject' ? 'Lý do từ chối *' : 'Ghi chú'}><textarea className="sc-textarea" value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} /></Field>
                    {bulk === 'approve' && <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />Duyệt cả hồ sơ còn thiếu giấy tờ</label>}
                </Modal>)}
        </section>
    );
}