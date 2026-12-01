'use client';
import { useCallback, useEffect, useState } from 'react';
import { WAIVER_KIND, fmtDate } from './constants';
import { errMsg, sch } from './scholarshipService';
import StudentPicker from './StudentPicker';
import type { Paged, StudentHit, TabProps } from './types';
import { Avatar, Badge, Empty, Field, Icon, Modal, Pager, SkelRows, useUI } from './ui';

const BLANK = { id: 0, kind: 'poor_household', label: '', percent: 100, note: '' };

export default function WaiversTab({ meta, yearId, tick, refresh, openStudent }: TabProps) {
    const { toast, confirm } = useUI();
    const [f, setF] = useState({ q: '', kind: '' });
    const [page, setPage] = useState(1);
    const [data, setData] = useState<{ summary: any[]; list: Paged<any> } | null>(null);
    const [edit, setEdit] = useState<typeof BLANK | null>(null);
    const [st, setSt] = useState<StudentHit | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => { setData(null); sch.waivers({ ...f, year_id: yearId, page, per_page: 15 }).then(setData).catch((e) => toast('error', 'Không tải được miễn giảm', errMsg(e))); }, [f, yearId, page]);
    useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [load, tick]);
    const set = (k: string, v: string) => { setF((s) => ({ ...s, [k]: v })); setPage(1); };

    const save = async () => {
        if (!edit) return; setBusy(true);
        try { const r = await sch.saveWaiver({ ...edit, id: edit.id || undefined, student_id: st?.id, label: edit.label || null }, yearId); toast('success', r.message ?? 'Đã lưu'); setEdit(null); setSt(null); refresh(); }
        catch (e) { toast('error', 'Không lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    const revoke = async (w: any) => {
        if (!(await confirm({ title: 'Thu hồi miễn giảm?', text: `${w.student_name}: ${w.label} (${w.percent}%). Hóa đơn phát hành sau này sẽ không còn được giảm.`, okLabel: 'Thu hồi', tone: 'danger' }))) return;
        try { const r = await sch.deleteWaiver(w.id); toast('success', r.message); refresh(); } catch (e) { toast('error', 'Không thu hồi được', errMsg(e)); }
    };

    return (
        <section className="sc-card">
            <div className="sc-card-h"><h3>Miễn giảm học phí theo diện chính sách</h3><button className="sc-btn sm primary" onClick={() => { setEdit({ ...BLANK }); setSt(null); }}><Icon n="plus" />Cấp miễn giảm</button></div>
            <div className="sc-hint-box" style={{ margin: '14px 18px 0' }}>Dữ liệu này dùng chung với hệ thống học phí: học sinh có miễn giảm sẽ được giảm khi phát hành hóa đơn mới và được ưu tiên trong các chương trình hỗ trợ.</div>
            <div className="sc-chips" style={{ padding: '14px 18px 0' }}>
                <button className={`sc-chip ${f.kind === '' ? 'on' : ''}`} onClick={() => set('kind', '')}>Tất cả ({data?.summary.reduce((a, x) => a + Number(x.n), 0) ?? 0})</button>
                {Object.entries(WAIVER_KIND).map(([k, v]) => <button key={k} className={`sc-chip ${f.kind === k ? 'on' : ''}`} onClick={() => set('kind', k)}>{v.label} ({data?.summary.find((x) => x.kind === k)?.n ?? 0})</button>)}
            </div>
            <div className="sc-filters"><input className="sc-input" placeholder="Tìm tên hoặc mã học sinh…" value={f.q} onChange={(e) => set('q', e.target.value)} /></div>
            {!data ? <SkelRows /> : !data.list.data.length ? <Empty icon="heart" text="Chưa có học sinh nào được miễn giảm" /> : (
                <div className="sc-table-wrap"><table className="sc-table">
                    <thead><tr><th>Học sinh</th><th>Diện</th><th className="num">Mức giảm</th><th>Người duyệt</th><th>Ngày cấp</th><th /></tr></thead>
                    <tbody>{data.list.data.map((w) => (
                        <tr key={w.id}>
                            <td><div className="sc-cell" style={{ cursor: 'pointer' }} onClick={() => openStudent(w.student_id)}><Avatar name={w.student_name} /><div>{w.student_name}<small>{w.student_code} · {w.class_name ?? '—'}</small></div></div></td>
                            <td>{w.label}{w.note && <small style={{ display: 'block', color: 'var(--muted)' }}>{w.note}</small>}</td>
                            <td className="num"><Badge tone={w.percent >= 100 ? 'bad' : w.percent >= 50 ? 'warn' : 'info'}>{w.percent}%</Badge></td>
                            <td>{w.approved_by}</td><td>{fmtDate(w.created_at)}</td>
                            <td style={{ whiteSpace: 'nowrap' }}><button className="sc-x" style={{ display: 'inline-grid' }} aria-label="Sửa" onClick={() => { setEdit({ id: w.id, kind: w.kind, label: w.label, percent: w.percent, note: w.note ?? '' }); setSt({ id: w.student_id, code: w.student_code, full_name: w.student_name, class_name: w.class_name ?? '', grade: w.grade, gpa: null, conduct: null, need_tag: null }); }}><Icon n="edit" /></button>
                                {meta.permissions.manage && <button className="sc-x" style={{ display: 'inline-grid' }} aria-label="Thu hồi" onClick={() => revoke(w)}><Icon n="trash" /></button>}</td></tr>))}</tbody></table></div>)}
            {data && <Pager page={data.list.current_page} last={data.list.last_page} total={data.list.total} onPage={setPage} />}
            {edit && (
                <Modal title={edit.id ? 'Sửa miễn giảm' : 'Cấp miễn giảm học phí'} onClose={() => setEdit(null)} footer={<><button className="sc-btn" onClick={() => setEdit(null)}>Hủy</button><button className="sc-btn primary" disabled={busy || !st} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu'}</button></>}>
                    <Field label="Học sinh *">{edit.id ? <div className="sc-note info">{st?.full_name} ({st?.code})</div> : <StudentPicker yearId={yearId} value={st} onChange={setSt} />}</Field>
                    <div className="sc-grid2">
                        <Field label="Diện miễn giảm"><select className="sc-select" value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value, percent: WAIVER_KIND[e.target.value].percent, label: '' })}>{Object.entries(WAIVER_KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
                        <Field label="Mức giảm (%)"><input type="number" min={0} max={100} className="sc-input" value={edit.percent} onChange={(e) => setEdit({ ...edit, percent: Number(e.target.value) })} /></Field>
                    </div>
                    <Field label="Nhãn hiển thị" hint="Để trống để dùng tên diện mặc định."><input className="sc-input" value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} maxLength={120} /></Field>
                    <Field label="Ghi chú / căn cứ"><input className="sc-input" value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} maxLength={255} placeholder="VD: Giấy xác nhận hộ nghèo số 12/UBND…" /></Field>
                </Modal>)}
        </section>
    );
}