'use client';

import { useEffect, useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Modal, Skeleton, useConfirm, useToast } from '../../admin/settings/ui';
import { errMsg, fmtD, hcApi, KIND, LEVELS, LV_KIND, NOTE_TYPES, nf, PageProps, useData } from './api';

function StudentModal({ id, ids, ctx, canEdit, onClose, onSaved, onOpen }: { id: number; ids: number[]; ctx: any; canEdit: boolean; onClose: () => void; onSaved: () => void; onOpen: (id: number) => void }) {
    const toast = useToast();
    const [n, setN] = useState(0);
    const { data: d, loading, err } = useData(() => hcApi.student(id, ctx), [id, n]);
    const { data: tp } = useData(() => hcApi.templates({}), []);
    const [v, setV] = useState<any>(null); const [busy, setBusy] = useState(false);
    useEffect(() => { if (d) setV({ conduct: d.student.conduct || '', score: d.student.score ?? '', comment: d.student.comment || '', strengths: d.student.strengths || '', improvements: d.student.improvements || '' }); }, [d]);
    const set = (k: string, x: any) => setV((s: any) => ({ ...s, [k]: x }));
    const idx = ids.indexOf(id);

    const save = async (next?: number) => {
        setBusy(true);
        try { await hcApi.save(id, ctx, { ...v, source: 'manual' }); toast('ok', 'Đã lưu đánh giá', d.student.name); onSaved(); if (next) onOpen(next); } catch (e) { toast('err', 'Không lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    const auto = async () => {
        setBusy(true);
        try { await hcApi.bulk(ctx, { action: 'auto_comment', ids: [id], only_empty: false }); toast('ok', 'Đã tạo nhận xét từ dữ liệu thật'); setN((x) => x + 1); onSaved(); } catch (e) { toast('err', 'Không tạo được', errMsg(e)); } finally { setBusy(false); }
    };
    const s = d?.student; const sg = s?.sig;
    const tpls = (tp?.items || []).filter((t: any) => t.is_active && (!t.conduct || t.conduct === (v?.conduct || s?.suggest)));

    return (
        <div className="hc-wide">
            <Modal title={s ? `${s.name} · ${s.code}` : 'Hồ sơ học sinh'} onClose={onClose}
                   footer={<>
                       <Btn disabled={idx <= 0} onClick={() => onOpen(ids[idx - 1])}>‹ Trước</Btn><Btn disabled={idx < 0 || idx >= ids.length - 1} onClick={() => onOpen(ids[idx + 1])}>Sau ›</Btn>
                       <span style={{ flex: 1 }} /><Btn onClick={onClose}>Đóng</Btn>
                       {canEdit && <><Btn busy={busy} icon="check" onClick={() => save()}>Lưu</Btn><Btn kind="pri" busy={busy} disabled={idx < 0 || idx >= ids.length - 1} onClick={() => save(ids[idx + 1])}>Lưu & học sinh sau</Btn></>}
                   </>}>
                {loading && !d && <Skeleton rows={3} />}
                {err && <div className="st-alert bad"><Icon name="alert" /> {err}</div>}
                {d && v && (
                    <>
                        <div className="hc-chips">
                            <div className="hc-chip">Học lực<b>{s.learning || '—'}</b></div>
                            <div className="hc-chip">Điểm TB<b>{nf(sg.avg, 2)}</b></div>
                            <div className="hc-chip">Điểm thi đua<b>{sg.emu >= 0 ? '+' : ''}{sg.emu}</b></div>
                            <div className="hc-chip">Vắng KP / CP<b>{sg.unexcused} / {sg.excused}</b></div>
                            <div className="hc-chip">Đi muộn<b>{sg.late}</b></div>
                            <div className="hc-chip">Khen / kỷ luật<b>{sg.praise} / {sg.discipline}</b></div>
                            {d.other_semester?.conduct && <div className="hc-chip">Học kỳ còn lại<b>{d.other_semester.conduct}</b></div>}
                        </div>
                        <div className="st-alert" style={{ marginBottom: 12 }}><Icon name="star" />
                            <div><b>Hệ thống gợi ý: {s.suggest}</b> ({s.suggest_score} điểm rèn luyện)<ul className="hc-why">{s.suggest_why.map((w: string, i: number) => <li key={i}>{w}</li>)}</ul></div>
                            {canEdit && <Btn className="sm" onClick={() => setV((x: any) => ({ ...x, conduct: s.suggest, score: s.suggest_score }))}>Dùng gợi ý</Btn>}
                        </div>

                        <div className="hc-cols">
                            <div>
                                <div className="hc-sec" style={{ marginTop: 0 }}>Đánh giá của GVCN</div>
                                <Field label="Hạnh kiểm">
                                    <div className="hc-seg">{LEVELS.map((l) => <button key={l} data-lv={l} disabled={!canEdit} className={v.conduct === l ? 'on' : ''} onClick={() => set('conduct', v.conduct === l ? '' : l)}>{l}</button>)}</div>
                                </Field>
                                <Field label="Điểm rèn luyện (0–100)"><input className="st-in" type="number" min={0} max={100} disabled={!canEdit} value={v.score} onChange={(e) => set('score', e.target.value)} /></Field>
                                <Field label="Nhận xét" wide>
                                    {canEdit && (
                                        <div className="hc-bar">
                                            <select className="st-in" style={{ maxWidth: 260 }} value="" onChange={(e) => { const t = tpls.find((x: any) => String(x.id) === e.target.value); if (t) set('comment', v.comment ? `${v.comment} ${t.content}` : t.content); }}>
                                                <option value="">+ Chèn mẫu nhận xét…</option>{tpls.map((t: any) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
                                            <Btn className="sm" icon="star" busy={busy} onClick={auto}>Tạo từ dữ liệu</Btn>
                                        </div>)}
                                    <textarea className="hc-ta" disabled={!canEdit} value={v.comment} onChange={(e) => set('comment', e.target.value)} placeholder="Nhận xét về ý thức rèn luyện, học tập, quan hệ bạn bè…" />
                                </Field>
                                <div className="hc-cols">
                                    <Field label="Ưu điểm"><input className="st-in" disabled={!canEdit} value={v.strengths} onChange={(e) => set('strengths', e.target.value)} /></Field>
                                    <Field label="Cần cải thiện"><input className="st-in" disabled={!canEdit} value={v.improvements} onChange={(e) => set('improvements', e.target.value)} /></Field>
                                </div>
                            </div>

                            <div>
                                <div className="hc-sec" style={{ marginTop: 0 }}>Điểm học tập học kỳ</div>
                                {d.grades.length === 0 ? <div className="rp-note">Chưa có điểm.</div> : <div className="st-tw"><table className="st-table"><thead><tr><th>Môn</th><th>TBM</th></tr></thead><tbody>{d.grades.map((g: any, i: number) => <tr key={i}><td>{g.subject}</td><td className={g.tbm != null && g.tbm < 5 ? 'tr-sc low' : ''}><b>{g.tbm ?? g.assessment ?? '—'}</b></td></tr>)}</tbody></table></div>}
                                <div className="hc-sec">Điểm thi đua gần đây</div>
                                {d.emu.length === 0 ? <div className="rp-note">Chưa có ghi nhận thi đua.</div> : <ul className="hc-tl">{d.emu.slice(0, 8).map((e: any, i: number) => <li key={i}><i style={{ background: e.points < 0 ? 'var(--st-bad)' : 'var(--st-ok)' }} /><div><b style={{ color: e.points < 0 ? 'var(--st-bad)' : 'var(--st-ok)' }}>{e.points > 0 ? '+' : ''}{e.points}</b> {e.name} <small>· {fmtD(e.record_date)}</small>{e.note && <div className="rp-note">{e.note}</div>}</div></li>)}</ul>}
                            </div>
                        </div>

                        <div className="hc-cols">
                            <div>
                                <div className="hc-sec">Vắng / đi muộn</div>
                                {d.absent.length === 0 ? <div className="rp-note">Không có.</div> : <div className="hc-bar">{d.absent.slice(0, 14).map((a: any, i: number) => <Badge key={i} kind={a.status === 'unexcused' ? 'bad' : a.status === 'late' ? 'warn' : 'info'}>{fmtD(a.att_date)} · {a.status === 'unexcused' ? 'KP' : a.status === 'late' ? 'Muộn' : 'CP'}</Badge>)}</div>}
                                <div className="hc-sec">Khen thưởng / kỷ luật</div>
                                {d.awards.length === 0 ? <div className="rp-note">Chưa có.</div> : d.awards.map((a: any, i: number) => <div key={i} style={{ marginBottom: 6 }}><Badge kind={KIND[a.kind]?.[1] as any}>{KIND[a.kind]?.[0]}</Badge> {a.title} <small className="rp-note">({a.status === 'approved' ? 'đã duyệt' : a.status === 'pending' ? 'chờ duyệt' : 'từ chối'})</small></div>)}
                            </div>
                            <div>
                                <div className="hc-sec">Sổ theo dõi</div>
                                {d.notes.length === 0 ? <div className="rp-note">Chưa có ghi nhận.</div> : <div style={{ display: 'grid', gap: 8 }}>{d.notes.slice(0, 6).map((nn: any) => <div key={nn.id} className={`hc-note ${NOTE_TYPES[nn.type]?.[1]}`}><div><Badge kind={NOTE_TYPES[nn.type]?.[1] as any}>{NOTE_TYPES[nn.type]?.[0]}</Badge> <small className="rp-note">{fmtD(nn.note_date)}</small></div><div>{nn.content}</div></div>)}</div>}
                            </div>
                        </div>
                    </>
                )}
            </Modal>
        </div>
    );
}

export default function Evaluate({ ctx, tick, refresh, focus }: PageProps) {
    const toast = useToast(); const confirm = useConfirm();
    const [n, setN] = useState(0);
    const { data: d, loading, err } = useData(() => hcApi.roster(ctx), [ctx.class_id, ctx.semester, ctx.year, tick, n]);
    const { data: tp } = useData(() => hcApi.templates({}), []);
    const [q, setQ] = useState(''); const [flt, setFlt] = useState(focus?.only === 'attention' ? 'attention' : '');
    const [open, setOpen] = useState<number | null>(focus?.student_id ? Number(focus.student_id) : null);
    const [busy, setBusy] = useState(false); const [lvl, setLvl] = useState('Tốt'); const [tpl, setTpl] = useState('');
    const [sel, setSel] = useState<number[]>([]);
    const reload = () => { setN((x) => x + 1); refresh(); };

    if (loading && !d) return <Skeleton rows={5} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const can = d.can_edit; const rows: any[] = d.rows;
    const shown = rows.filter((r) => (!q || (r.name + r.code).toLowerCase().includes(q.toLowerCase())) &&
        (!flt || (flt === 'none' ? !r.conduct : flt === 'attention' ? r.attention.length > 0 : flt === 'diff' ? r.conduct && r.conduct !== r.suggest : flt === 'nocmt' ? !(r.comment || '').trim() : true)));
    const done = rows.filter((r) => r.conduct).length;

    const run = async (label: string, body: any, ask?: string) => {
        if (ask && !(await confirm({ title: label, text: ask, danger: body.action === 'clear', okText: 'Thực hiện' }))) return;
        setBusy(true);
        try { const r = await hcApi.bulk(ctx, { ...body, ids: sel }); toast('ok', label, `Đã cập nhật ${r.affected} học sinh`); reload(); } catch (e) { toast('err', 'Không thực hiện được', errMsg(e)); } finally { setBusy(false); }
    };
    const quick = async (r: any, conduct: string) => {
        try { await hcApi.save(r.id, ctx, { conduct, score: r.score ?? r.suggest_score, comment: r.comment, strengths: r.strengths, improvements: r.improvements, source: 'manual' }); reload(); } catch (e) { toast('err', 'Không lưu được', errMsg(e)); }
    };
    const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

    return (
        <>
            {!can && <div className="st-alert"><Icon name="info" /> {d.status.status === 'submitted' ? 'Kết quả đã nộp và đang chờ duyệt, tạm thời không sửa được.' : d.status.status === 'approved' ? 'Kết quả học kỳ đã được duyệt. Nhờ Ban giám hiệu mở lại nếu cần chỉnh.' : 'Bạn chỉ có quyền xem lớp này.'}</div>}
            {can && (
                <Card icon="star" title="Thao tác nhanh" desc={sel.length ? `Áp dụng cho ${sel.length} học sinh đã tick` : 'Áp dụng cho cả lớp (chỉ các em còn trống). Tick học sinh để áp dụng riêng.'}>
                    <div className="hc-bar">
                        <Btn kind="pri" icon="star" busy={busy} onClick={() => run('Áp dụng gợi ý hạnh kiểm', { action: 'apply_suggest', only_empty: true }, 'Điền hạnh kiểm và điểm rèn luyện theo gợi ý cho các em chưa xếp loại?')}>Áp dụng gợi ý</Btn>
                        <select className="st-in" style={{ maxWidth: 120 }} value={lvl} onChange={(e) => setLvl(e.target.value)}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
                        <Btn busy={busy} onClick={() => run(`Đặt hạnh kiểm ${lvl}`, { action: 'set_level', conduct: lvl, only_empty: true }, `Đặt "${lvl}" cho các em chưa xếp loại?`)}>Đặt cho HS chưa xếp loại</Btn>
                        <Btn icon="edit" busy={busy} onClick={() => run('Nhận xét tự động', { action: 'auto_comment', only_empty: true }, 'Tạo nhận xét từ dữ liệu thật cho các em chưa có nhận xét?')}>Nhận xét tự động</Btn>
                        <select className="st-in" style={{ maxWidth: 200 }} value={tpl} onChange={(e) => setTpl(e.target.value)}><option value="">Chọn mẫu nhận xét…</option>{(tp?.items || []).map((t: any) => <option key={t.id} value={t.id}>{t.title}{t.conduct ? ` (${t.conduct})` : ''}</option>)}</select>
                        <Btn busy={busy} disabled={!tpl} onClick={() => run('Áp dụng mẫu nhận xét', { action: 'apply_template', template_id: tpl, only_empty: true }, 'Áp dụng mẫu này cho các em chưa có nhận xét?')}>Áp mẫu</Btn>
                        <Btn className="dng" busy={busy} icon="trash" onClick={() => run('Xóa đánh giá', { action: 'clear' }, sel.length ? 'Xóa đánh giá của các em đã tick?' : 'Xóa TOÀN BỘ đánh giá hạnh kiểm và nhận xét của lớp trong học kỳ này?')}>Xóa</Btn>
                    </div>
                </Card>
            )}

            <div className="rp-filters">
                <div className="f"><label>Tìm học sinh</label><input className="st-in" placeholder="Tên hoặc mã…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                <div className="f"><label>Lọc</label><select className="st-in" value={flt} onChange={(e) => setFlt(e.target.value)}><option value="">Tất cả ({rows.length})</option><option value="none">Chưa xếp loại ({rows.length - done})</option><option value="attention">Cần quan tâm</option><option value="diff">Khác gợi ý</option><option value="nocmt">Chưa có nhận xét</option></select></div>
                <span className="grow" /><div className="acts"><Badge kind={done === rows.length ? 'ok' : 'info'}>{done}/{rows.length} đã xếp loại</Badge></div>
            </div>

            <Card icon="award" title="Bảng đánh giá hạnh kiểm" desc="Chọn hạnh kiểm ngay trên dòng, hoặc bấm tên học sinh để mở hồ sơ và viết nhận xét" flush>
                {shown.length === 0 ? <Empty text="Không có học sinh phù hợp" /> : (
                    <div className="st-tw"><table className="st-table">
                        <thead><tr>{can && <th><input type="checkbox" checked={sel.length === shown.length && shown.length > 0} onChange={(e) => setSel(e.target.checked ? shown.map((x) => x.id) : [])} /></th>}<th>STT</th><th>Học sinh</th><th>Học lực</th><th>Thi đua</th><th>Vắng KP</th><th>Gợi ý</th><th>Hạnh kiểm</th><th>Nhận xét</th></tr></thead>
                        <tbody>{shown.map((r) => (
                            <tr key={r.id}>
                                {can && <td><input type="checkbox" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} /></td>}
                                <td>{r.no}</td>
                                <td className="rp-click" onClick={() => setOpen(r.id)}><b>{r.name}</b> <small className="rp-note">{r.code}</small>{r.attention.length > 0 && <div style={{ color: 'var(--st-bad)', fontSize: 12 }} title={r.attention.join(' · ')}>⚠ {r.attention[0]}{r.attention.length > 1 ? ` (+${r.attention.length - 1})` : ''}</div>}</td>
                                <td>{r.learning || '—'}<div className="rp-note">{nf(r.sig.avg, 2)}</div></td>
                                <td style={{ color: r.sig.emu < 0 ? 'var(--st-bad)' : undefined }}>{r.sig.emu > 0 ? '+' : ''}{r.sig.emu}</td>
                                <td>{r.sig.unexcused || 0}</td>
                                <td><Badge kind={LV_KIND[r.suggest]}>{r.suggest}</Badge><div className="rp-note">{r.suggest_score}đ</div></td>
                                <td><select className="hc-sel" data-lv={r.conduct || ''} disabled={!can} value={r.conduct || ''} onChange={(e) => e.target.value && quick(r, e.target.value)}><option value="">— chưa xếp —</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></td>
                                <td className="rp-click" onClick={() => setOpen(r.id)}><div className="hc-cmt">{r.comment || <span style={{ opacity: .6 }}>Bấm để viết nhận xét…</span>}</div></td>
                            </tr>))}</tbody></table></div>)}
            </Card>
            {open != null && <StudentModal id={open} ids={shown.map((x) => x.id)} ctx={ctx} canEdit={can} onClose={() => setOpen(null)} onSaved={reload} onOpen={setOpen} />}
        </>
    );
}