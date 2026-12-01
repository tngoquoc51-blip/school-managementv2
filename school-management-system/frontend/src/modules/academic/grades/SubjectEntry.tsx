'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Skeleton, useConfirm } from '../../admin/settings/ui';
import { errMsg, gcApi, PageProps, sc, useData } from './api';
import { Dialog, Score, Stat } from './shared';

const F = ['tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck'] as const;
type Vals = Record<string, string>;

const r1 = (v: number) => Math.floor(v * 10 + 0.5 + 1e-9) / 10;
function calc(v: Vals, cur: any): number | null {
    const tx = ['tx1', 'tx2', 'tx3', 'tx4'].map((f) => v[f]).filter((x) => x !== '' && x != null && !isNaN(+x.replace(',', '.'))).map((x) => +x.replace(',', '.'));
    const gk = v.gk, ck = v.ck;
    if (!tx.length || gk === '' || ck === '' || gk == null || ck == null || isNaN(+gk.replace(',', '.')) || isNaN(+ck.replace(',', '.'))) return null;
    return r1((cur.w_tx * tx.reduce((a, b) => a + b, 0) + cur.w_gk * +gk.replace(',', '.') + cur.w_ck * +ck.replace(',', '.')) / (cur.w_tx * tx.length + cur.w_gk + cur.w_ck));
}
const bad = (x: string) => x !== '' && (isNaN(+x.replace(',', '.')) || +x.replace(',', '.') < 0 || +x.replace(',', '.') > 10);
const str = (n: any) => (n == null ? '' : String(n));

export default function SubjectEntry({ ctx, go, focus, toast }: PageProps) {
    const confirm = useConfirm();
    const cid = ctx.class_id;
    const [sid, setSid] = useState<number | null>(focus?.subject_id || null);
    const book = useData(() => (cid ? gcApi.book({ ...ctx, semester: ctx.semester || 1 }, cid) : Promise.resolve(null)), [cid]);
    const [sheet, setSheet] = useState<any>(null);
    const [vals, setVals] = useState<Record<number, Vals>>({});
    const [orig, setOrig] = useState<Record<number, Vals>>({});
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [lockAsk, setLockAsk] = useState<null | { reason: string }>(null);
    const [errors, setErrors] = useState<string[]>([]);
    const box = useRef<HTMLDivElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    const load = (cls: number, sub: number) => {
        setLoading(true); setErrors([]);
        gcApi.sheet(ctx, cls, sub).then((s) => {
            setSheet(s);
            const v: Record<number, Vals> = {};
            s.rows.forEach((r: any) => { v[r.student_id] = { ...Object.fromEntries(F.map((f) => [f, str(r[f])])), assessment: r.assessment || '' }; });
            setVals(JSON.parse(JSON.stringify(v))); setOrig(v);
        }).catch((e) => { setSheet(null); toast('err', 'Không tải được bảng điểm', errMsg(e)); }).finally(() => setLoading(false));
    };
    useEffect(() => { if (cid && sid && ctx.semester > 0) load(cid, sid); }, [cid, sid, ctx.semester]); // eslint-disable-line

    const dirty = useMemo(() => Object.keys(vals).filter((k) => JSON.stringify(vals[+k]) !== JSON.stringify(orig[+k])).map(Number), [vals, orig]);
    const cur = sheet?.cur || { w_tx: 1, w_gk: 2, w_ck: 3 };
    const isPass = sheet?.subject?.kind === 'pass';

    if (ctx.semester === 0) return <Card><Empty icon="edit" text="Chọn Học kỳ 1 hoặc Học kỳ 2 ở thanh phía trên để nhập điểm (chế độ Cả năm chỉ để xem)." /></Card>;
    if (!cid) return <Card><Empty icon="edit" text="Chọn lớp ở thanh phía trên để bắt đầu nhập điểm." /></Card>;
    if (book.loading) return <Skeleton rows={3} />;
    const subjects: any[] = book.data?.subjects || [];

    const set = (stId: number, f: string, v: string) => setVals((p) => ({ ...p, [stId]: { ...p[stId], [f]: v } }));
    const focusCell = (r: number, c: number) => { const el = box.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`); el?.focus(); el?.select?.(); };
    const onKey = (e: any, r: number, c: number) => {
        if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); focusCell(r + 1, c); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); focusCell(r - 1, c); }
        else if (e.key === 'ArrowRight' && (e.target as HTMLInputElement).selectionStart === (e.target as HTMLInputElement).value.length) focusCell(r, c + 1);
        else if (e.key === 'ArrowLeft' && (e.target as HTMLInputElement).selectionStart === 0) focusCell(r, c - 1);
    };
    const onPaste = (e: any, r: number, c: number) => {
        const t = e.clipboardData.getData('text'); if (!t.includes('\n') && !t.includes('\t')) return;
        e.preventDefault();
        const lines = t.replace(/\r/g, '').split('\n').filter((l, i, a) => l !== '' || i < a.length - 1);
        setVals((p) => {
            const n = { ...p };
            lines.forEach((ln, i) => { const row = sheet.rows[r + i]; if (!row) return; n[row.student_id] = { ...n[row.student_id] };
                ln.split('\t').forEach((cell, j) => { const f = F[c + j]; if (f) n[row.student_id][f] = cell.trim().replace(',', '.'); }); });
            return n;
        });
        toast('info', 'Đã dán dữ liệu', `${lines.length} dòng — kiểm tra rồi bấm Lưu`);
    };

    const validate = (): string[] => {
        const out: string[] = [];
        sheet.rows.forEach((r: any) => { const v = vals[r.student_id]; F.forEach((f) => { if (bad(v[f])) out.push(`${r.name}: ${f.toUpperCase()} = "${v[f]}" không hợp lệ (0–10)`); }); });
        return out;
    };

    const save = async (override?: string) => {
        const errs = validate(); setErrors(errs);
        if (errs.length) { toast('err', 'Có điểm không hợp lệ', `${errs.length} ô cần sửa`); return; }
        setSaving(true);
        try {
            const rows = dirty.map((id) => ({ student_id: id, ...(isPass ? { assessment: vals[id].assessment || null } : Object.fromEntries(F.map((f) => [f, vals[id][f] === '' ? null : vals[id][f]]))) }));
            const r = await gcApi.saveSheet(ctx, { class_id: cid, subject_id: sid, rows, ...(override ? { override: true, reason: override } : {}) });
            toast('ok', 'Đã lưu điểm', r.message); setLockAsk(null); load(cid, sid!);
        } catch (e: any) {
            if (e?.response?.status === 423) setLockAsk({ reason: '' });
            else { toast('err', 'Không lưu được', errMsg(e)); if (e?.response?.data?.errors) setErrors(e.response.data.errors); }
        } finally { setSaving(false); }
    };

    const importCsv = async (file: File) => {
        const text = (await file.text()).replace(/^﻿/, '');
        const lines = text.split(/\r?\n/).filter((l) => l.trim());
        if (lines.length < 2) { toast('err', 'File rỗng'); return; }
        const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : lines[0].includes('\t') ? '\t' : ',';
        const split = (l: string) => l.split(sep).map((x) => x.trim().replace(/^"|"$/g, ''));
        const head = split(lines[0]).map((h) => h.toLowerCase());
        const col = (k: string, alt: number) => { const i = head.findIndex((h) => h === k || h.includes(k)); return i >= 0 ? i : alt; };
        const iCode = head.findIndex((h) => h.includes('mã')), idx = Object.fromEntries(F.map((f, i) => [f, col(f, (iCode >= 0 ? iCode : 0) + 1 + i)]));
        let n = 0, miss = 0;
        setVals((p) => {
            const nx = { ...p };
            lines.slice(1).forEach((l) => {
                const c = split(l); const code = c[iCode >= 0 ? iCode : 0]; const row = sheet.rows.find((r: any) => r.code === code);
                if (!row) { miss++; return; }
                nx[row.student_id] = { ...nx[row.student_id], ...Object.fromEntries(F.map((f) => [f, (c[idx[f]] ?? '').replace(',', '.')])) }; n++;
            });
            return nx;
        });
        toast(miss ? 'info' : 'ok', 'Đã nhập từ file', `${n} học sinh khớp mã${miss ? `, ${miss} dòng không khớp` : ''}. Kiểm tra rồi bấm Lưu.`);
    };

    const recompute = async () => {
        const dry = await gcApi.recompute(ctx, { class_id: cid, subject_id: sid, dry_run: true });
        if (!dry.data.fixed) { toast('ok', 'TBM đã khớp công thức'); return; }
        if (await confirm({ title: 'Tính lại TBM?', text: `${dry.data.fixed} dòng có TBM lệch công thức sẽ được cập nhật.`, okText: 'Tính lại' })) {
            const r = await gcApi.recompute(ctx, { class_id: cid, subject_id: sid }); toast('ok', 'Hoàn tất', r.message); load(cid, sid!);
        }
    };

    const filled = sheet ? sheet.rows.filter((r: any) => { const v = vals[r.student_id]; return isPass ? !!v.assessment : calc(v, cur) != null; }).length : 0;

    return (
        <>
            <Card icon="edit" title="Chọn môn học" desc={`Lớp ${book.data?.class?.name || ''} — ${subjects.length} môn, mỗi môn do một giáo viên phụ trách`}>
                <div className="gc-tiles">{subjects.map((s: any) => (
                    <button key={s.subject_id} className="gc-tile" style={sid === s.subject_id ? { borderColor: 'var(--st-primary)', background: 'rgba(11,99,206,.07)' } : undefined}
                            onClick={async () => { if (dirty.length && !(await confirm({ title: 'Bỏ thay đổi chưa lưu?', text: `${dirty.length} học sinh đang sửa dở.`, okText: 'Bỏ & chuyển môn', danger: true }))) return; setSid(s.subject_id); }}>
                        <b>{s.name}</b><small>{s.teacher || 'Chưa phân công GV'}</small>{s.kind === 'pass' && <small>Đánh giá Đạt / Chưa đạt</small>}
                    </button>))}</div>
            </Card>

            {!sid && <div style={{ marginTop: 16 }}><Card><Empty icon="edit" text="Chọn một môn để mở bảng nhập điểm." /></Card></div>}
            {sid && loading && <div style={{ marginTop: 16 }}><Skeleton rows={3} /></div>}
            {sid && sheet && !loading && (
                <div style={{ marginTop: 16 }}>
                    <div className="gc-stats">
                        <Stat icon="user" label="Học sinh" value={sheet.rows.length} sub={`Lớp ${sheet.class.name}`} />
                        <Stat icon="check" tone="ok" label="Đã có TBM" value={`${filled}/${sheet.rows.length}`} sub={sheet.subject.name} />
                        <Stat icon={sheet.lock.can_edit ? 'edit' : 'lock'} tone={sheet.lock.can_edit ? 'ok' : 'bad'} label="Trạng thái" value={sheet.lock.can_edit ? 'Đang mở' : 'Đã khóa'} sub={sheet.lock.via === 'exception' ? 'Ngoại lệ riêng cho lớp' : sheet.lock.can_edit ? 'Cổng nhập điểm mở' : 'Ghi đè cần lý do'} />
                        <Stat icon="user" tone="vio" label="Giáo viên" value={<span style={{ fontSize: 16 }}>{sheet.subject.teacher || '—'}</span>} />
                    </div>
                    <Card icon="edit" title={`${sheet.subject.name} — Lớp ${sheet.class.name} — Học kỳ ${ctx.semester}`} flush
                          desc={isPass ? 'Môn đánh giá bằng nhận xét: chọn Đạt / Chưa đạt cho từng học sinh.' : 'Gõ điểm 0–10 (một chữ số thập phân). Enter/↑/↓ di chuyển, có thể dán từ Excel. TBM tính tự động.'}
                          actions={<div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {!isPass && <Btn icon="download" onClick={() => fileRef.current?.click()}>Nhập CSV</Btn>}
                              <Btn icon="download" onClick={() => gcApi.download(ctx, { type: 'sheet', class_id: cid, subject_id: sid }, `nhap-diem-${sheet.class.name}-${sheet.subject.name}.csv`)}>Xuất CSV</Btn>
                              {!isPass && <Btn icon="refresh" onClick={recompute}>Tính lại TBM</Btn>}
                              <input ref={fileRef} type="file" accept=".csv,.txt" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = ''; }} />
                          </div>}>
                        {!isPass && <div className="gc-bar"><span className="gc-formula">TBM = ({cur.w_tx}×ΣTX + {cur.w_gk}×GK + {cur.w_ck}×CK) ÷ ({cur.w_tx}×số cột TX + {cur.w_gk + cur.w_ck}) — làm tròn 1 chữ số</span></div>}
                        {!sheet.lock.can_edit && <div className="st-alert warn" style={{ margin: '0 14px 12px' }}><Icon name="lock" /><div>Cổng nhập điểm HK{ctx.semester} đang khóa. Bạn vẫn có thể ghi đè kèm lý do, hoặc <a href="#windows" onClick={() => go('windows')}>mở cổng / cấp ngoại lệ</a>.</div></div>}
                        <div className="st-tw gc-scroll" ref={box}><table className="st-table gc-tbl">
                            <thead><tr><th className="c">STT</th><th className="stick">Học sinh</th>
                                {isPass ? <th className="c">Nhận xét</th> : <>{['TX1', 'TX2', 'TX3', 'TX4', 'GK', 'CK'].map((h) => <th key={h} className="c">{h}</th>)}<th className="c">TBM</th></>}</tr></thead>
                            <tbody>{sheet.rows.map((r: any, i: number) => {
                                const v = vals[r.student_id] || {}; const isDirty = dirty.includes(r.student_id); const t = calc(v, cur);
                                return (<tr key={r.student_id}>
                                    <td className="c">{r.stt}</td>
                                    <td className="stick"><span className="gc-person" style={{ cursor: 'pointer' }} onClick={() => go('students', { student_id: r.student_id, q: r.name })}><span><b>{r.name}</b><small>{r.code}{isDirty ? ' · đã sửa' : ''}</small></span></span></td>
                                    {isPass ? <td className="c"><select className="st-in" style={{ width: 130, height: 32 }} value={v.assessment || ''} onChange={(e) => set(r.student_id, 'assessment', e.target.value)}><option value="">—</option><option>Đạt</option><option>Chưa đạt</option></select></td>
                                        : <>{F.map((f, c) => <td key={f} className="c"><input className={`gc-grid-in ${v[f] !== orig[r.student_id]?.[f] ? 'dirty' : ''} ${bad(v[f]) ? 'err' : ''}`} data-cell={`${i}-${c}`} inputMode="decimal" value={v[f] ?? ''}
                                                                                              onChange={(e) => set(r.student_id, f, e.target.value.replace(',', '.'))} onKeyDown={(e) => onKey(e, i, c)} onPaste={(e) => onPaste(e, i, c)} onFocus={(e) => e.target.select()} /></td>)}
                                            <td className="c"><Score v={t} /></td></>}
                                </tr>);
                            })}</tbody>
                        </table></div>
                    </Card>

                    {errors.length > 0 && <div className="st-alert bad" style={{ marginTop: 12 }}><Icon name="alert" /><div><b>Cần sửa trước khi lưu:</b><ul style={{ margin: '4px 0 0 18px' }}>{errors.slice(0, 6).map((x, i) => <li key={i}>{x}</li>)}</ul></div></div>}
                    <div className="gc-savebar">
                        <span className="grow">{dirty.length ? <><b>{dirty.length}</b> học sinh có thay đổi chưa lưu</> : 'Chưa có thay đổi'}</span>
                        <Btn disabled={!dirty.length} onClick={() => { setVals(JSON.parse(JSON.stringify(orig))); setErrors([]); }}>Hoàn tác</Btn>
                        <Btn kind="pri" icon="check" busy={saving} disabled={!dirty.length} onClick={() => save()}>Lưu điểm</Btn>
                    </div>
                </div>
            )}

            {lockAsk && (
                <Dialog title="Cổng nhập điểm đang khóa" sub="Ghi đè sẽ được lưu vào nhật ký kèm lý do để Ban giám hiệu kiểm tra." onClose={() => setLockAsk(null)}
                        footer={<><Btn onClick={() => setLockAsk(null)}>Hủy</Btn><Btn kind="pri" busy={saving} disabled={lockAsk.reason.trim().length < 5} onClick={() => save(lockAsk.reason.trim())}>Ghi đè & lưu</Btn></>}>
                    <Field label="Lý do ghi đè (bắt buộc)" hint="Ví dụ: Điều chỉnh theo biên bản phúc khảo ngày …"><textarea className="st-in" rows={3} style={{ height: 'auto' }} value={lockAsk.reason} onChange={(e) => setLockAsk({ reason: e.target.value })} /></Field>
                    <Badge kind="warn">{dirty.length} học sinh sẽ được cập nhật</Badge>
                </Dialog>
            )}
        </>
    );
}