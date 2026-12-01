'use client';

import { useEffect, useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Modal, Skeleton, useConfirm, useToast } from '../../admin/settings/ui';
import { errMsg, fmtDT, nf, pct, trApi, TabProps, useData } from './api';

const ST: Record<string, [string, any]> = { draft: ['Nháp', ''], submitted: ['Chờ duyệt', 'warn'], approved: ['Đã duyệt', 'ok'], returned: ['Bị trả lại', 'bad'] };
const PT: Record<string, string> = { week: 'Tuần', month: 'Tháng', semester: 'Học kỳ', year: 'Cả năm' };
const ACT: Record<string, string> = { create: 'Tạo báo cáo', update: 'Chỉnh sửa', submit: 'Nộp báo cáo', approve: 'Duyệt', return: 'Trả lại', delete: 'Xóa' };

function Editor({ id, f, meta, onClose, onSaved }: { id: number | null; f: any; meta: any; onClose: () => void; onSaved: () => void }) {
    const toast = useToast();
    const [v, setV] = useState<any>({ title: '', period_type: 'month', period_label: '', semester: Number(f.semester || 1), summary: '', achievements: '', difficulties: '', solutions: '', proposals: '' });
    const [busy, setBusy] = useState(false); const [load, setLoad] = useState(!!id);
    useEffect(() => { if (id) trApi.doc(id).then((d) => setV({ ...d })).catch((e) => toast('err', 'Không mở được', errMsg(e))).finally(() => setLoad(false)); }, [id]); // eslint-disable-line
    const set = (k: string, x: any) => setV((s: any) => ({ ...s, [k]: x }));

    const suggest = async () => {
        try {
            const r = await trApi.prefill({ year: f.year, semester: v.semester, period_label: v.period_label || `học kỳ ${v.semester}` });
            setV((s: any) => ({ ...s, summary: s.summary || r.suggest.summary, achievements: s.achievements || r.suggest.achievements, difficulties: s.difficulties || r.suggest.difficulties }));
            toast('ok', 'Đã điền gợi ý từ số liệu thật', 'Các ô còn trống được điền sẵn, bạn có thể chỉnh lại.');
        } catch (e) { toast('err', 'Không lấy được gợi ý', errMsg(e)); }
    };
    const save = async (andSubmit = false) => {
        if (!v.title.trim()) { toast('err', 'Thiếu tiêu đề', 'Vui lòng nhập tiêu đề báo cáo.'); return; }
        setBusy(true);
        try {
            let rid = id;
            const body = { title: v.title, period_type: v.period_type, period_label: v.period_label, semester: v.semester, summary: v.summary, achievements: v.achievements, difficulties: v.difficulties, solutions: v.solutions, proposals: v.proposals };
            if (id) await trApi.updateDoc(id, { ...body, refresh_metrics: true }); else rid = (await trApi.createDoc(body, { year: f.year, semester: v.semester })).id;
            if (andSubmit && rid) { await trApi.submitDoc(rid); toast('ok', 'Đã nộp báo cáo', 'Báo cáo đang chờ tổ trưởng/BGH duyệt.'); } else toast('ok', 'Đã lưu bản nháp');
            onSaved(); onClose();
        } catch (e) { toast('err', 'Không lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    const ta = (k: string, label: string, hint?: string, rows = 4) => <Field label={label} hint={hint} wide><textarea className="tr-ta" style={{ minHeight: rows * 26 }} value={v[k] || ''} onChange={(e) => set(k, e.target.value)} /></Field>;

    return (
        <div className="tr-modal-wide">
            <Modal title={id ? 'Chỉnh sửa báo cáo chuyên môn' : 'Soạn báo cáo chuyên môn'} onClose={onClose}
                   footer={<><Btn onClick={onClose}>Hủy</Btn><Btn icon="check" busy={busy} onClick={() => save(false)}>Lưu nháp</Btn><Btn kind="pri" icon="send" busy={busy} onClick={() => save(true)}>Lưu và nộp</Btn></>}>
                {load ? <Skeleton rows={3} /> : (
                    <div className="tr-form">
                        {v.status === 'returned' && v.review_note && <div className="st-alert bad"><Icon name="alert" /><div><b>Báo cáo bị trả lại:</b> {v.review_note}</div></div>}
                        <Field label="Tiêu đề báo cáo" wide><input className="st-in" autoFocus value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="Ví dụ: Báo cáo chuyên môn tháng 11 – Toán" /></Field>
                        <div className="row">
                            <Field label="Kỳ báo cáo"><select className="st-in" value={v.period_type} onChange={(e) => set('period_type', e.target.value)}>{Object.entries(PT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                            <Field label="Tên kỳ"><input className="st-in" value={v.period_label} onChange={(e) => set('period_label', e.target.value)} placeholder="Tháng 11/2026" /></Field>
                            <Field label="Học kỳ lấy số liệu"><select className="st-in" value={v.semester} onChange={(e) => set('semester', Number(e.target.value))}><option value={1}>Học kỳ 1</option><option value={2}>Học kỳ 2</option></select></Field>
                        </div>
                        <div><Btn icon="star" onClick={suggest}>Điền gợi ý từ số liệu thật</Btn> <span className="rp-note">Số liệu điểm, chuyên cần, bài tập được chụp lại khi bạn lưu và nộp.</span></div>
                        {ta('summary', 'Tổng kết chung *', 'Bắt buộc khi nộp.', 5)}
                        {ta('achievements', 'Kết quả đạt được')}
                        {ta('difficulties', 'Khó khăn, tồn tại')}
                        {ta('solutions', 'Biện pháp khắc phục')}
                        {ta('proposals', 'Đề xuất, kiến nghị', undefined, 3)}
                    </div>
                )}
            </Modal>
        </div>
    );
}

function Viewer({ id, onClose, onChanged, onEdit }: { id: number; onClose: () => void; onChanged: () => void; onEdit: (id: number) => void }) {
    const toast = useToast(); const confirm = useConfirm();
    const [d, setD] = useState<any>(null); const [err, setErr] = useState<string | null>(null);
    const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
    const reload = () => trApi.doc(id).then(setD).catch((e) => setErr(errMsg(e)));
    useEffect(() => { reload(); }, [id]); // eslint-disable-line

    const run = async (fn: () => Promise<any>, ok: string) => {
        setBusy(true);
        try { await fn(); toast('ok', ok); onChanged(); await reload(); } catch (e) { toast('err', 'Thao tác thất bại', errMsg(e)); } finally { setBusy(false); }
    };
    const del = async () => { if (await confirm({ title: 'Xóa báo cáo nháp?', text: 'Thao tác này không thể hoàn tác.', danger: true, okText: 'Xóa' })) { await run(() => trApi.deleteDoc(id), 'Đã xóa'); onClose(); } };
    const m = d?.metrics;
    const mine = d?.is_owner && ['draft', 'returned'].includes(d.status);

    return (
        <div className="tr-modal-wide">
            <Modal title={d ? d.title : 'Báo cáo'} onClose={onClose}
                   footer={d && <>
                       <Btn icon="file" onClick={() => window.print()}>In</Btn>
                       {mine && d.status === 'draft' && <Btn className="dng" icon="trash" onClick={del}>Xóa</Btn>}
                       {mine && <Btn icon="edit" onClick={() => { onClose(); onEdit(id); }}>Sửa</Btn>}
                       {mine && <Btn kind="pri" icon="send" busy={busy} onClick={() => run(() => trApi.submitDoc(id), 'Đã nộp báo cáo')}>Nộp báo cáo</Btn>}
                       {d.can_review && <>
                           <Btn className="dng" icon="undo" busy={busy} onClick={() => run(() => trApi.reviewDoc(id, 'return', note), 'Đã trả lại báo cáo')}>Trả lại</Btn>
                           <Btn kind="pri" icon="check" busy={busy} onClick={() => run(() => trApi.reviewDoc(id, 'approve', note), 'Đã duyệt báo cáo')}>Duyệt</Btn></>}
                   </>}>
                {err && <div className="st-alert bad"><Icon name="alert" /> {err}</div>}
                {!d && !err && <Skeleton rows={3} />}
                {d && (
                    <div className="tr-doc">
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <Badge kind={ST[d.status][1]}>{ST[d.status][0]}</Badge>
                            <span className="tr-pill">Giáo viên <b>{d.teacher_name}</b></span><span className="tr-pill">Bộ môn <b>{d.subject || '—'}</b></span>
                            <span className="tr-pill">Kỳ <b>{PT[d.period_type]} {d.period_label}</b></span><span className="tr-pill">Học kỳ <b>{d.semester}</b></span>
                        </div>
                        {d.status === 'returned' && d.review_note && <div className="st-alert bad" style={{ marginTop: 12 }}><Icon name="alert" /><div><b>Lý do trả lại:</b> {d.review_note}</div></div>}
                        {d.status === 'approved' && <div className="st-alert" style={{ marginTop: 12 }}><Icon name="check" /><div>Duyệt bởi <b>{d.reviewer_name}</b> lúc {fmtDT(d.reviewed_at)}{d.review_note ? ` — ${d.review_note}` : ''}</div></div>}

                        {m && (
                            <>
                                <h4>Số liệu tại thời điểm báo cáo</h4>
                                <div className="rp-kpis" style={{ margin: '8px 0 12px' }}>
                                    <div className="st-stat rp-kpi"><small>Lớp / học sinh</small><b>{m.kpi.classes} / {nf(m.kpi.students)}</b></div>
                                    <div className="st-stat rp-kpi" style={{ ['--c' as any]: 'var(--st-warn)' }}><small>Điểm TB</small><b>{nf(m.kpi.avg, 2)}</b></div>
                                    <div className="st-stat rp-kpi" style={{ ['--c' as any]: 'var(--st-ok)' }}><small>Tỷ lệ đạt</small><b>{pct(m.kpi.pass_rate)}</b></div>
                                    <div className="st-stat rp-kpi" style={{ ['--c' as any]: 'var(--st-accent)' }}><small>Chuyên cần</small><b>{pct(m.kpi.att_rate)}</b></div>
                                </div>
                                <div className="st-tw"><table className="st-table"><thead><tr><th>Lớp – Môn</th><th>Sĩ số</th><th>Điểm TB</th><th>% đạt</th><th>% khá giỏi</th><th>Chuyên cần</th><th>Nộp bài</th></tr></thead>
                                    <tbody>{m.classes.map((c: any) => <tr key={c.cs_id}><td><b>{c.class}</b> · {c.subject}</td><td>{c.students}</td><td>{nf(c.avg, 2)}</td><td>{pct(c.pass_rate)}</td><td>{pct(c.good_rate)}</td><td>{pct(c.att_rate)}</td><td>{pct(c.hw_submit_rate)}</td></tr>)}</tbody></table></div>
                            </>
                        )}
                        {([['summary', 'Tổng kết chung'], ['achievements', 'Kết quả đạt được'], ['difficulties', 'Khó khăn, tồn tại'], ['solutions', 'Biện pháp khắc phục'], ['proposals', 'Đề xuất, kiến nghị']] as const).map(([k, l]) => d[k] ? <div key={k}><h4>{l}</h4><p>{d[k]}</p></div> : null)}

                        {d.can_review && <Field label="Nhận xét của người duyệt" hint="Bắt buộc khi trả lại báo cáo." wide><textarea className="tr-ta" style={{ minHeight: 70 }} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}

                        <h4>Lịch sử</h4>
                        <ul className="tr-tl">{d.logs.map((l: any, i: number) => <li key={i}><i /><div><b>{ACT[l.action] || l.action}</b> · {l.actor_name} <small>· {fmtDT(l.created_at)}</small>{l.note && <div className="rp-note">{l.note}</div>}</div></li>)}</ul>
                    </div>
                )}
            </Modal>
        </div>
    );
}

export default function Documents({ f, meta, tick }: TabProps) {
    const [scope, setScope] = useState<'mine' | 'review'>('mine');
    const [status, setStatus] = useState('');
    const [local, setLocal] = useState(0);
    const [edit, setEdit] = useState<number | null | undefined>(undefined);
    const [view, setView] = useState<number | null>(null);
    const { data: d, loading, err } = useData(() => trApi.docs({ year: f.year, scope, status }), [f.year, scope, status, tick, local]);
    const refresh = () => setLocal((x) => x + 1);
    const c = d?.counts || { draft: 0, submitted: 0, approved: 0, returned: 0 };
    const canCreate = !!meta.my_teacher_id;

    return (
        <>
            <div className="rp-filters">
                {meta.can_review && (
                    <div className="f"><label>Chế độ</label>
                        <div className="rp-seg"><button className={scope === 'mine' ? 'on' : ''} onClick={() => { setScope('mine'); setStatus(''); }}>Của tôi</button><button className={scope === 'review' ? 'on' : ''} onClick={() => { setScope('review'); setStatus('submitted'); }}>Duyệt báo cáo</button></div></div>
                )}
                <div className="f"><label>Trạng thái</label>
                    <select className="st-in" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Tất cả</option>{Object.entries(ST).filter(([k]) => scope === 'mine' || k !== 'draft').map(([k, [l]]) => <option key={k} value={k}>{l} ({c[k]})</option>)}</select></div>
                <span className="grow" />
                <div className="acts">{canCreate && <Btn kind="pri" icon="plus" onClick={() => setEdit(null)}>Soạn báo cáo mới</Btn>}</div>
            </div>

            {err && <div className="st-alert bad"><Icon name="alert" /> {err}<br />Chạy lại file SQL <code>teacher_report_module.sql</code> nếu báo thiếu bảng <code>tr_reports</code>.</div>}
            {!d && loading && <Skeleton rows={3} />}
            {d && (
                <Card icon="file" title={scope === 'mine' ? 'Báo cáo chuyên môn của tôi' : 'Báo cáo chờ xử lý'} desc={`${c.submitted} chờ duyệt · ${c.approved} đã duyệt · ${c.returned} bị trả lại · ${c.draft} nháp`} flush>
                    {d.items.length === 0 ? <Empty icon="file" text={scope === 'mine' ? (canCreate ? 'Bạn chưa có báo cáo nào. Bấm "Soạn báo cáo mới" để bắt đầu.' : 'Tài khoản này chưa liên kết hồ sơ giáo viên.') : 'Không có báo cáo nào cần xử lý'} /> : (
                        <div className="st-tw"><table className="st-table"><thead><tr><th>Báo cáo</th>{scope === 'review' && <th>Giáo viên</th>}<th>Kỳ</th><th>Trạng thái</th><th>Nộp lúc</th><th>Cập nhật</th><th /></tr></thead>
                            <tbody>{d.items.map((x: any) => (
                                <tr key={x.id} className="rp-click" onClick={() => setView(x.id)}>
                                    <td><b>{x.title}</b>{x.status === 'returned' && x.review_note && <div style={{ color: 'var(--st-bad)', fontSize: 12.5 }}>{x.review_note}</div>}</td>
                                    {scope === 'review' && <td>{x.teacher_name}<div className="rp-note">{x.subject}</div></td>}
                                    <td>{PT[x.period_type]} {x.period_label}</td><td><Badge kind={ST[x.status][1]}>{ST[x.status][0]}</Badge></td><td>{fmtDT(x.submitted_at)}</td><td>{fmtDT(x.updated_at)}</td>
                                    <td><Btn className="sm" icon="eye">Xem</Btn></td></tr>))}</tbody></table></div>
                    )}
                </Card>
            )}
            {edit !== undefined && <Editor id={edit} f={f} meta={meta} onClose={() => setEdit(undefined)} onSaved={refresh} />}
            {view != null && <Viewer id={view} onClose={() => setView(null)} onChanged={refresh} onEdit={(id) => setEdit(id)} />}
        </>
    );
}