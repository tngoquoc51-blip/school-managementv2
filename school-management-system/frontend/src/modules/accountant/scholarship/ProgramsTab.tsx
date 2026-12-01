'use client';
import { useCallback, useEffect, useState } from 'react';
import { BASIS, CONDUCTS, CYCLE, GRADES, KIND, fmtCompact, fmtDate, fmtMoney, needLabel, pct } from './constants';
import { errMsg, sch } from './scholarshipService';
import type { Program, ProgramKind, TabProps } from './types';
import { Avatar, Badge, Empty, Field, Icon, Modal, SkelRows, Skel, useUI } from './ui';

const BLANK = { id: 0, code: '', name: '', kind: 'merit' as ProgramKind, description: '', amount: 1000000, cycle: 'year', gpa_basis: 'year', min_gpa: '' as string | number, min_conduct: '', need_required: false,
    grades: [10, 11, 12] as number[], quota: 0, budget: 0, fund_id: '' as number | '', open_date: '', close_date: '', docs: ['Đơn đề nghị'] as string[] };

export default function ProgramsTab({ meta, yearId, tick, refresh, goTab, newApp }: TabProps) {
    const { toast, confirm } = useUI();
    const [list, setList] = useState<Program[] | null>(null);
    const [f, setF] = useState({ q: '', status: '', kind: '' });
    const [edit, setEdit] = useState<typeof BLANK | null>(null);
    const [cand, setCand] = useState<Program | null>(null);
    const manage = meta.permissions.manage;

    const load = useCallback(() => { setList(null); sch.programs(f).then(setList).catch((e) => toast('error', 'Không tải được chương trình', errMsg(e))); }, [f]);
    useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [load, tick]);

    const toEdit = (p: Program) => setEdit({ id: p.id, code: p.code, name: p.name, kind: p.kind, description: p.description ?? '', amount: p.amount, cycle: p.cycle, gpa_basis: p.gpa_basis,
        min_gpa: p.min_gpa ?? '', min_conduct: p.min_conduct ?? '', need_required: !!p.need_required, grades: p.grades.split(',').map(Number), quota: p.quota, budget: p.budget,
        fund_id: p.fund_id ?? '', open_date: p.open_date ?? '', close_date: p.close_date ?? '', docs: p.docs });
    const setStatus = async (p: Program, status: string) => {
        if (status === 'closed' && !(await confirm({ title: 'Đóng chương trình?', text: `“${p.name}” sẽ không nhận hồ sơ mới. Hồ sơ đang xử lý vẫn tiếp tục.`, okLabel: 'Đóng chương trình', tone: 'danger' }))) return;
        try { const r = await sch.programStatus(p.id, status); toast('success', r.message); refresh(); } catch (e) { toast('error', 'Không đổi được trạng thái', errMsg(e)); }
    };
    const remove = async (p: Program) => {
        if (!(await confirm({ title: 'Xóa chương trình?', text: `“${p.name}” sẽ bị xóa vĩnh viễn.`, okLabel: 'Xóa', tone: 'danger' }))) return;
        try { const r = await sch.deleteProgram(p.id); toast('success', r.message); refresh(); } catch (e) { toast('error', 'Không xóa được', errMsg(e)); }
    };

    return (
        <div className="sc-stack">
            <section className="sc-card">
                <div className="sc-card-h"><h3>Chương trình học bổng & hỗ trợ</h3><button className="sc-btn sm primary" onClick={() => setEdit({ ...BLANK })}><Icon n="plus" />Tạo chương trình</button></div>
                <div className="sc-filters">
                    <input className="sc-input" placeholder="Tìm theo tên hoặc mã…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
                    <select className="sc-select" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">Mọi trạng thái</option><option value="open">Đang mở</option><option value="draft">Bản nháp</option><option value="closed">Đã đóng</option></select>
                    <select className="sc-select" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="">Mọi loại</option>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                </div>
            </section>

            {!list ? <div className="sc-pgrid">{Array.from({ length: 4 }).map((_, i) => <Skel key={i} h={260} />)}</div> : !list.length ? <section className="sc-card"><Empty icon="gift" text="Chưa có chương trình nào" /></section> : (
                <div className="sc-pgrid">
                    {list.map((p) => {
                        const k = KIND[p.kind]; const u = p.usage;
                        return (
                            <article key={p.id} className={`sc-prog ${p.kind} ${p.status}`}>
                                <header><div style={{ flex: 1 }}><span className="sc-cat" style={{ background: k.bg, color: k.color }}>{k.label}</span><b style={{ marginTop: 8 }}>{p.name}</b><small>{p.code}{p.fund_name ? ` · ${p.fund_name}` : ''}</small></div>
                                    <Badge tone={p.status === 'open' ? 'ok' : p.status === 'draft' ? 'warn' : 'mute'}>{{ open: 'Đang mở', draft: 'Bản nháp', closed: 'Đã đóng' }[p.status]}</Badge></header>
                                <div className="body">
                                    <div className="sc-amount">{fmtMoney(p.amount)}<small>{CYCLE[p.cycle]} / suất</small></div>
                                    <div className="sc-tags">
                                        {p.min_gpa && <span className="sc-tag">TB ≥ {p.min_gpa} ({BASIS[p.gpa_basis]})</span>}
                                        {p.min_conduct && <span className="sc-tag">Hạnh kiểm ≥ {p.min_conduct}</span>}
                                        {!!p.need_required && <span className="sc-tag">Diện hộ nghèo / chính sách</span>}
                                        <span className="sc-tag">Khối {p.grades.replace(/,/g, ', ')}</span>
                                        {p.close_date && <span className="sc-tag">Hạn {fmtDate(p.close_date)}</span>}
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}><span>Số suất</span><b>{u.awards}{p.quota ? ` / ${p.quota}` : ''}</b></div>
                                        <div className="sc-meter"><i style={{ width: `${p.quota ? pct(u.awards, p.quota) : Math.min(100, u.awards * 5)}%` }} /></div>
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}><span>Kinh phí cam kết</span><b>{fmtCompact(u.committed)}{p.budget ? ` / ${fmtCompact(p.budget)}` : ''}đ</b></div>
                                        <div className={`sc-meter ${p.budget && pct(u.committed, p.budget) > 90 ? 'bad' : 'gold'}`}><i style={{ width: `${p.budget ? pct(u.committed, p.budget) : 0}%` }} /></div>
                                    </div>
                                    <small style={{ color: 'var(--muted)' }}>{u.applications} hồ sơ · {u.pending} đang chờ · đã chi {fmtMoney(u.paid)}</small>
                                </div>
                                <footer>
                                    {p.status === 'open' && <button className="sc-btn sm primary" onClick={() => setCand(p)}><Icon n="users" />Ứng viên phù hợp</button>}
                                    {p.status === 'open' && <button className="sc-btn sm" onClick={() => newApp(p.id)}><Icon n="plus" />Nhận hồ sơ</button>}
                                    <button className="sc-btn sm" onClick={() => goTab('applications', { program_id: String(p.id) })}>Hồ sơ</button>
                                    <button className="sc-btn sm ghost" onClick={() => toEdit(p)}><Icon n="edit" />Sửa</button>
                                    {manage && p.status !== 'open' && <button className="sc-btn sm ok" onClick={() => setStatus(p, 'open')}>Mở đăng ký</button>}
                                    {manage && p.status === 'open' && <button className="sc-btn sm ghost" onClick={() => setStatus(p, 'closed')}>Đóng</button>}
                                    {manage && !u.applications && <button className="sc-btn sm ghost" onClick={() => remove(p)}><Icon n="trash" /></button>}
                                </footer>
                            </article>);
                    })}
                </div>)}
            {!manage && <div className="sc-hint-box">Việc mở đăng ký, đóng và xóa chương trình do Ban giám hiệu thực hiện. Kế toán soạn chương trình ở trạng thái bản nháp.</div>}

            {edit && <ProgramForm init={edit} meta={meta} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
            {cand && <CandidatesModal program={cand} yearId={yearId} onClose={() => setCand(null)} onDone={refresh} goTab={goTab} />}
        </div>
    );
}

function ProgramForm({ init, meta, onClose, onSaved }: { init: typeof BLANK; meta: TabProps['meta']; onClose: () => void; onSaved: () => void }) {
    const { toast } = useUI();
    const [v, setV] = useState(init);
    const [busy, setBusy] = useState(false);
    const [docText, setDocText] = useState(init.docs.join('\n'));
    const set = (k: string, val: any) => setV((s) => ({ ...s, [k]: val }));
    const save = async () => {
        setBusy(true);
        try {
            const body = { ...v, id: v.id || undefined, min_gpa: v.min_gpa === '' ? null : Number(v.min_gpa), min_conduct: v.min_conduct || null, fund_id: v.fund_id || null,
                open_date: v.open_date || null, close_date: v.close_date || null, grades: [...v.grades].sort().join(','), need_required: v.need_required, docs: docText.split('\n').map((x) => x.trim()).filter(Boolean) };
            const r = await sch.saveProgram(body);
            toast('success', r.message); onSaved();
        } catch (e) { toast('error', 'Không lưu được chương trình', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal wide title={v.id ? 'Sửa chương trình' : 'Tạo chương trình mới'} onClose={onClose}
               footer={<><button className="sc-btn" onClick={onClose}>Hủy</button><button className="sc-btn primary" disabled={busy || !v.code || v.name.trim().length < 3 || !v.grades.length} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu chương trình'}</button></>}>
            <div className="sc-grid2">
                <Field label="Mã chương trình *"><input className="sc-input" value={v.code} maxLength={20} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="VD: HB-KKHT" /></Field>
                <Field label="Loại"><select className="sc-select" value={v.kind} onChange={(e) => set('kind', e.target.value)}>{Object.entries(KIND).map(([k, x]) => <option key={k} value={k}>{x.label}</option>)}</select></Field>
            </div>
            <Field label="Tên chương trình *"><input className="sc-input" value={v.name} maxLength={160} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Mô tả"><textarea className="sc-textarea" style={{ minHeight: 60 }} value={v.description} maxLength={500} onChange={(e) => set('description', e.target.value)} /></Field>
            <div className="sc-grid3">
                <Field label="Mức cấp / suất (đồng) *"><input type="number" className="sc-input" min={0} value={v.amount} onChange={(e) => set('amount', Number(e.target.value))} /></Field>
                <Field label="Chu kỳ"><select className="sc-select" value={v.cycle} onChange={(e) => set('cycle', e.target.value)}>{Object.entries(CYCLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                <Field label="Căn cứ điểm, hạnh kiểm"><select className="sc-select" value={v.gpa_basis} onChange={(e) => set('gpa_basis', e.target.value)}>{Object.entries(BASIS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            </div>
            <div className="sc-grid3">
                <Field label="Điểm trung bình tối thiểu" hint="Để trống nếu không yêu cầu"><input type="number" step="0.1" min={0} max={10} className="sc-input" value={v.min_gpa} onChange={(e) => set('min_gpa', e.target.value)} /></Field>
                <Field label="Hạnh kiểm tối thiểu"><select className="sc-select" value={v.min_conduct} onChange={(e) => set('min_conduct', e.target.value)}><option value="">Không yêu cầu</option>{CONDUCTS.map((c) => <option key={c}>{c}</option>)}</select></Field>
                <Field label="Số suất tối đa" hint="0 = không giới hạn"><input type="number" min={0} className="sc-input" value={v.quota} onChange={(e) => set('quota', Number(e.target.value))} /></Field>
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={v.need_required} onChange={(e) => set('need_required', e.target.checked)} />Chỉ học sinh thuộc diện hộ nghèo, cận nghèo hoặc chính sách (lấy từ danh sách miễn giảm)</label>
            <Field label="Khối áp dụng"><div className="sc-chips">{GRADES.map((g) => <button key={g} type="button" className={`sc-chip ${v.grades.includes(g) ? 'on' : ''}`} onClick={() => set('grades', v.grades.includes(g) ? v.grades.filter((x) => x !== g) : [...v.grades, g])}>Khối {g}</button>)}</div></Field>
            <div className="sc-grid3">
                <Field label="Ngân sách chương trình (đồng)" hint="0 = theo quỹ"><input type="number" min={0} className="sc-input" value={v.budget} onChange={(e) => set('budget', Number(e.target.value))} /></Field>
                <Field label="Nguồn quỹ"><select className="sc-select" value={v.fund_id} onChange={(e) => set('fund_id', e.target.value ? Number(e.target.value) : '')}><option value="">Không gắn quỹ</option>{meta.funds.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
                <span />
                <Field label="Mở đăng ký từ"><input type="date" className="sc-input" value={v.open_date} onChange={(e) => set('open_date', e.target.value)} /></Field>
                <Field label="Hạn đăng ký"><input type="date" className="sc-input" value={v.close_date} onChange={(e) => set('close_date', e.target.value)} /></Field>
            </div>
            <Field label="Giấy tờ cần nộp" hint="Mỗi dòng một loại giấy tờ."><textarea className="sc-textarea" value={docText} onChange={(e) => setDocText(e.target.value)} /></Field>
        </Modal>
    );
}

function CandidatesModal({ program, yearId, onClose, onDone, goTab }: { program: Program; yearId: number; onClose: () => void; onDone: () => void; goTab: TabProps['goTab'] }) {
    const { toast } = useUI();
    const [d, setD] = useState<any>(null);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [busy, setBusy] = useState(false);
    useEffect(() => { sch.candidates(program.id, { year_id: yearId, limit: 200 }).then(setD).catch((e) => { toast('error', 'Không tải được ứng viên', errMsg(e)); onClose(); }); }, []);
    const toggle = (id: number) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const top = (n: number) => setSel(new Set(d.list.slice(0, n).map((x: any) => x.student_id)));
    const submit = async () => {
        setBusy(true);
        try { const r = await sch.applyCandidates(program.id, [...sel], yearId); toast('success', r.message); onDone(); onClose(); goTab('applications', { program_id: String(program.id), status: 'submitted' }); }
        catch (e) { toast('error', 'Không tạo được hồ sơ', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal wide title={`Ứng viên phù hợp – ${program.name}`} onClose={onClose}
               footer={<><span style={{ marginRight: 'auto', color: 'var(--muted)', alignSelf: 'center' }}>Đã chọn {sel.size}{program.quota ? ` · chỉ tiêu ${program.quota} suất` : ''}</span>
                   <button className="sc-btn" onClick={onClose}>Đóng</button><button className="sc-btn primary" disabled={!sel.size || busy} onClick={submit}>{busy ? 'Đang tạo…' : `Tạo ${sel.size} hồ sơ thẩm định`}</button></>}>
            {!d ? <SkelRows n={6} /> : (
                <>
                    <div className="sc-hint-box">Hệ thống lọc từ điểm số, hạnh kiểm và diện miễn giảm thật của học sinh: <b>{d.total}</b> học sinh đủ điều kiện và chưa có hồ sơ. Danh sách xếp theo điểm ưu tiên.</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {[10, 20, 30, 50].map((n) => <button key={n} className="sc-btn sm" onClick={() => top(n)}>Chọn {n} em đầu</button>)}
                        <button className="sc-btn sm ghost" onClick={() => setSel(new Set())}>Bỏ chọn</button>
                    </div>
                    {!d.list.length ? <Empty icon="users" text="Không có học sinh nào đủ điều kiện" /> : (
                        <div className="sc-table-wrap" style={{ maxHeight: 380, overflowY: 'auto' }}><table className="sc-table">
                            <thead><tr><th style={{ width: 34 }} /><th>Học sinh</th><th>Lớp</th><th className="num">TB</th><th>Hạnh kiểm</th><th>Diện</th><th>Ưu tiên</th></tr></thead>
                            <tbody>{d.list.map((x: any) => (
                                <tr key={x.student_id} className="row" onClick={() => toggle(x.student_id)}>
                                    <td><input type="checkbox" checked={sel.has(x.student_id)} onChange={() => toggle(x.student_id)} onClick={(e) => e.stopPropagation()} /></td>
                                    <td><div className="sc-cell"><Avatar name={x.full_name} /><div>{x.full_name}<small>{x.code}</small></div></div></td>
                                    <td>{x.class_name}</td><td className="num"><b>{x.gpa != null ? x.gpa.toFixed(2) : '—'}</b></td><td>{x.conduct ?? '—'}</td>
                                    <td>{x.need_tag ? <Badge tone="warn">{needLabel(x.need_tag)}</Badge> : '—'}</td>
                                    <td><span className="sc-score"><span className="sc-meter gold"><i style={{ width: `${x.score}%` }} /></span><b>{x.score}</b></span></td></tr>))}</tbody></table></div>)}
                </>)}
        </Modal>
    );
}