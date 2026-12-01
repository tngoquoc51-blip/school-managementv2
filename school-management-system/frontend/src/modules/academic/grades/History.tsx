'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Skeleton } from '../../admin/settings/ui';
import { Bars } from '../../admin/reports/charts';
import { ACTION, errMsg, fmtDT, gcApi, nf, PageProps, useData } from './api';
import { Dialog } from './shared';

function Log({ ctx, meta, go }: PageProps) {
    const [f, setF] = useState({ q: '', action: '', class_id: '', page: 1, all_sem: '' });
    const { data: d, loading, err } = useData(() => gcApi.history(ctx, { ...f, per: 30 }), [ctx.year_id, ctx.semester, f.q, f.action, f.class_id, f.page, f.all_sem]);
    const pages = d ? Math.max(1, Math.ceil(d.total / d.per)) : 1;
    return (
        <>
            {d && <div className="gc-grid2"><Card icon="calendar" title="Số thay đổi 14 ngày gần nhất"><Bars data={d.per_day.map((x: any) => ({ label: x.d.slice(8), value: x.n }))} height={150} /></Card>
                <Card icon="user" title="Người sửa điểm nhiều nhất">{d.top_actors.length ? <div style={{ display: 'grid', gap: 8 }}>{d.top_actors.map((a: any) => <div key={a.actor_name} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{a.actor_name}</span><b>{nf(a.n)}</b></div>)}</div> : <Empty icon="user" text="Chưa có dữ liệu" />}</Card></div>}
            <Card icon="file" title="Nhật ký thay đổi điểm" desc="Mọi lần sửa điểm, tính lại, khóa/mở cổng đều được ghi lại" flush>
                <div className="gc-bar">
                    <input className="st-in grow" placeholder="Tìm học sinh, người sửa, lý do…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} />
                    <select className="st-in" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value, page: 1 })}><option value="">Mọi thao tác</option>{Object.entries(ACTION).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
                    <select className="st-in" value={f.class_id} onChange={(e) => setF({ ...f, class_id: e.target.value, page: 1 })}><option value="">Mọi lớp</option>{meta.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                    <label style={{ fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={f.all_sem === '1'} onChange={(e) => setF({ ...f, all_sem: e.target.checked ? '1' : '', page: 1 })} />Cả hai học kỳ</label>
                </div>
                {loading ? <Skeleton rows={3} /> : err ? <div className="st-alert bad"><div>{err}</div></div> : (
                    <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Thời gian</th><th>Thao tác</th><th>Học sinh</th><th>Lớp</th><th>Môn</th><th>Thay đổi</th><th>Người thực hiện</th><th>Lý do</th></tr></thead>
                        <tbody>{d.items.map((h: any) => { const [l, k] = ACTION[h.action] || [h.action, '']; return (
                            <tr key={h.id}><td>{fmtDT(h.created_at)}</td><td><Badge kind={k as any}>{l}</Badge></td><td>{h.student || '—'}<small style={{ display: 'block', color: 'var(--st-muted)' }}>{h.code}</small></td><td>{h.class || '—'}</td><td>{h.subject || '—'}</td>
                                <td>{h.field ? <>{String(h.field).toUpperCase()}: {h.old_value ?? '–'} → <b>{h.new_value ?? '–'}</b></> : '—'}</td><td>{h.actor_name || '—'}</td><td style={{ maxWidth: 240 }}>{h.reason || ''}</td></tr>); })}
                        {!d.items.length && <tr><td colSpan={8}><Empty icon="file" text="Chưa có bản ghi" /></td></tr>}</tbody></table></div>)}
                <div className="gc-bar"><small style={{ color: 'var(--st-muted)' }}>{d ? nf(d.total) : 0} bản ghi</small><span className="sp" /><Btn disabled={f.page <= 1} onClick={() => setF({ ...f, page: f.page - 1 })}>‹ Trước</Btn><b style={{ fontSize: 13 }}>{f.page}/{pages}</b><Btn disabled={f.page >= pages} onClick={() => setF({ ...f, page: f.page + 1 })}>Sau ›</Btn></div>
            </Card>
        </>
    );
}

function Requests({ ctx, meta, toast, refresh }: PageProps) {
    const [st, setSt] = useState('pending'); const [n, setN] = useState(0);
    const { data: d, loading, err } = useData(() => gcApi.requests(ctx, st), [ctx.year_id, st, n]);
    const [dec, setDec] = useState<null | { r: any; decision: 'approve' | 'reject'; note: string }>(null);
    const [busy, setBusy] = useState(false);
    const can = meta.actor.can_decide;
    const run = async () => {
        if (!dec) return; setBusy(true);
        try { const r = await gcApi.decide(dec.r.id, { decision: dec.decision, note: dec.note }); toast('ok', 'Đã xử lý', r.message); setDec(null); setN(n + 1); refresh(); } catch (e) { toast('err', 'Không xử lý được', errMsg(e)); } finally { setBusy(false); }
    };
    const SB: Record<string, [string, any]> = { pending: ['Chờ duyệt', 'warn'], approved: ['Đã duyệt', 'ok'], rejected: ['Từ chối', 'bad'] };
    return (
        <Card icon="edit" title="Yêu cầu sửa điểm" desc={can ? 'Duyệt yêu cầu sẽ cập nhật điểm ngay và ghi nhật ký.' : 'Chỉ Ban giám hiệu / quản trị mới duyệt được. Tạo yêu cầu mới trong tab Hồ sơ học lực.'} flush>
            <div className="gc-bar"><div className="gc-seg">{[['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['', 'Tất cả']].map(([k, l]) => <button key={k} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{l}{d && k && <em>{d.counts[k]}</em>}</button>)}</div></div>
            {loading ? <Skeleton rows={2} /> : err ? <div className="st-alert bad"><div>{err}</div></div> : (
                <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Học sinh</th><th>Lớp / Môn</th><th>Cột</th><th>Thay đổi</th><th>Lý do</th><th>Người gửi</th><th>Trạng thái</th><th /></tr></thead>
                    <tbody>{d.items.map((r: any) => (
                        <tr key={r.id}><td><b>{r.student}</b><small style={{ display: 'block', color: 'var(--st-muted)' }}>{r.code}</small></td><td>{r.class} · {r.subject}<small style={{ display: 'block', color: 'var(--st-muted)' }}>HK{r.semester}</small></td><td>{String(r.field).toUpperCase()}</td>
                            <td>{r.old_value ?? '–'} → <b>{r.new_value ?? '–'}</b></td><td style={{ maxWidth: 240 }}>{r.reason}</td><td>{r.requested_by}<small style={{ display: 'block', color: 'var(--st-muted)' }}>{fmtDT(r.created_at)}</small></td>
                            <td><Badge kind={SB[r.status]?.[1]}>{SB[r.status]?.[0] || r.status}</Badge>{r.decided_by && <small style={{ display: 'block', color: 'var(--st-muted)' }}>{r.decided_by}{r.decided_note ? `: ${r.decided_note}` : ''}</small>}</td>
                            <td>{r.status === 'pending' && can && <div style={{ display: 'flex', gap: 6 }}><Btn kind="pri" onClick={() => setDec({ r, decision: 'approve', note: '' })}>Duyệt</Btn><Btn onClick={() => setDec({ r, decision: 'reject', note: '' })}>Từ chối</Btn></div>}</td></tr>))}
                    {!d.items.length && <tr><td colSpan={8}><Empty icon="edit" text="Không có yêu cầu nào" /></td></tr>}</tbody></table></div>)}
            {dec && <Dialog title={dec.decision === 'approve' ? 'Duyệt yêu cầu sửa điểm' : 'Từ chối yêu cầu'} sub={`${dec.r.student} — ${dec.r.subject} ${String(dec.r.field).toUpperCase()}: ${dec.r.old_value ?? '–'} → ${dec.r.new_value ?? '–'}`} onClose={() => setDec(null)}
                            footer={<><Btn onClick={() => setDec(null)}>Hủy</Btn><Btn kind="pri" busy={busy} onClick={run}>{dec.decision === 'approve' ? 'Duyệt & áp dụng' : 'Từ chối'}</Btn></>}>
                <Field label={dec.decision === 'approve' ? 'Ghi chú (tuỳ chọn)' : 'Lý do từ chối (bắt buộc)'}><textarea className="st-in" rows={3} style={{ height: 'auto' }} value={dec.note} onChange={(e) => setDec({ ...dec, note: e.target.value })} /></Field>
            </Dialog>}
        </Card>
    );
}

function Settings({ meta, toast, refresh }: PageProps) {
    const [s, setS] = useState<Record<string, string>>(Object.fromEntries(Object.entries(meta.settings).map(([k, v]) => [k, String(v)])));
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: string) => setS({ ...s, [k]: v });
    const save = async () => { setBusy(true); try { const r = await gcApi.saveSettings(s); toast('ok', 'Đã lưu cài đặt', r.message); refresh(); } catch (e) { toast('err', 'Không lưu được', errMsg(e)); } finally { setBusy(false); } };
    const row = (label: string, a: string, m: string) => <tr key={a}><td><b>{label}</b></td><td className="c"><input className="st-in" style={{ width: 90, textAlign: 'center' }} value={s[a]} onChange={(e) => set(a, e.target.value)} /></td><td className="c"><input className="st-in" style={{ width: 90, textAlign: 'center' }} value={s[m]} onChange={(e) => set(m, e.target.value)} /></td></tr>;
    return (
        <div className="gc-grid2">
            <Card icon="award" title="Ngưỡng xếp loại học lực" desc="Học sinh đạt mức khi ĐTB ≥ ngưỡng ĐTB và điểm môn thấp nhất ≥ ngưỡng điểm thấp nhất" flush
                  actions={<Btn kind="pri" busy={busy} icon="check" onClick={save}>Lưu cài đặt</Btn>}>
                <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Mức</th><th className="c">ĐTB ≥</th><th className="c">Điểm thấp nhất ≥</th></tr></thead>
                    <tbody>{row('Giỏi', 'gioi_avg', 'gioi_min')}{row('Khá', 'kha_avg', 'kha_min')}{row('Trung bình', 'tb_avg', 'tb_min')}{row('Yếu', 'yeu_avg', 'yeu_min')}</tbody></table></div>
            </Card>
            <Card icon="wrench" title="Tham số khác">
                <div style={{ display: 'grid', gap: 12 }}>
                    <Field label="Ngưỡng đạt môn (điểm)" hint="Dùng để tính tỷ lệ đạt và cảnh báo môn dưới ngưỡng"><input className="st-in" value={s.pass_line} onChange={(e) => set('pass_line', e.target.value)} /></Field>
                    <Field label="Hệ số học kỳ 2 (tính điểm cả năm)" hint="Cả năm = (HK1 + hệ số × HK2) ÷ (1 + hệ số)"><input className="st-in" value={s.hk2_weight} onChange={(e) => set('hk2_weight', e.target.value)} /></Field>
                    <Field label="Số cột điểm thường xuyên mặc định" hint="Dùng khi môn chưa khai báo trong chương trình"><input className="st-in" value={s.default_tx_count} onChange={(e) => set('default_tx_count', e.target.value)} /></Field>
                </div>
            </Card>
        </div>
    );
}

export default function History(p: PageProps) {
    const [sub, setSub] = useState<'log' | 'req' | 'set'>(p.focus?.sub || 'log');
    return (
        <>
            <div style={{ marginBottom: 14 }}><div className="gc-seg">{([['log', 'Nhật ký thay đổi'], ['req', 'Yêu cầu sửa điểm'], ['set', 'Cài đặt xếp loại']] as const).map(([k, l]) => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{l}</button>)}</div></div>
            {sub === 'log' && <Log {...p} />}{sub === 'req' && <Requests {...p} />}{sub === 'set' && <Settings {...p} />}
        </>
    );
}