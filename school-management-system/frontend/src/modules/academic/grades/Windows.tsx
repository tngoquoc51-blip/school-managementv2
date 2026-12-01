'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Skeleton, useConfirm } from '../../admin/settings/ui';
import { errMsg, fmtDT, gcApi, PageProps, useData } from './api';
import { Dialog } from './shared';
import ExpiryPicker from './ExpiryPicker';

export default function Windows({ ctx, meta, toast, refresh }: PageProps) {
    const confirm = useConfirm();
    const [n, setN] = useState(0);
    const { data: d, loading, err } = useData(() => gcApi.windows(ctx), [ctx.year_id, n]);
    const [dlg, setDlg] = useState<null | { kind: 'open' | 'ex'; sem: number }>(null);
    const [f, setF] = useState<any>({ closes_at: '', note: '', class_id: '', subject_id: '', expires_at: '' });
    const [busy, setBusy] = useState(false);
    const reload = () => { setN(n + 1); refresh(); };
    if (loading) return <Skeleton rows={3} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /><div>{err}</div></div>;
    const run = async (fn: () => Promise<any>, ok: string) => { setBusy(true); try { const r = await fn(); toast('ok', ok, r?.message); setDlg(null); reload(); } catch (e) { toast('err', 'Không thực hiện được', errMsg(e)); } finally { setBusy(false); } };
    const C = (sem: number) => ({ ...ctx, semester: sem });
    return (
        <>
            <div className="st-alert info" style={{ marginBottom: 16 }}><Icon name="info" /><div>Giáo viên chỉ nhập/sửa điểm được khi cổng của học kỳ <b>đang mở</b> (còn hạn) hoặc lớp–môn của họ được cấp <b>ngoại lệ</b>. Giáo vụ vẫn có thể ghi đè khi khóa nhưng bắt buộc nêu lý do và được ghi nhật ký.</div></div>
            <div className="gc-grid2" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))' }}>
                {d.windows.map((w: any) => (
                    <div key={w.semester} className={`gc-win ${w.open ? 'open' : 'closed'}`}>
                        <h3><Icon name={w.open ? 'check' : 'lock'} />Học kỳ {w.semester}<Badge kind={w.open ? 'ok' : 'bad'}>{w.open ? 'Đang mở' : w.exists ? 'Đã khóa' : 'Chưa mở'}</Badge></h3>
                        <dl className="gc-kv"><dt>Mở lúc</dt><dd>{fmtDT(w.opened_at)}</dd><dt>Hạn đóng</dt><dd>{w.closes_at ? fmtDT(w.closes_at) : w.open ? 'Không giới hạn' : '—'}</dd><dt>Ghi chú</dt><dd>{w.note || '—'}</dd></dl>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <Btn kind="pri" icon="check" onClick={() => { setF({ closes_at: '', note: '', class_id: '', subject_id: '', expires_at: '' }); setDlg({ kind: 'open', sem: w.semester }); }}>{w.open ? 'Đổi hạn / ghi chú' : 'Mở cổng nhập điểm'}</Btn>
                            {w.open && <Btn icon="lock" onClick={async () => { if (await confirm({ title: `Khóa cổng nhập điểm HK${w.semester}?`, text: 'Giáo viên sẽ không nhập/sửa điểm được nữa (trừ lớp được cấp ngoại lệ).', okText: 'Khóa cổng', danger: true })) run(() => gcApi.closeWindow(C(w.semester)), 'Đã khóa cổng'); }}>Khóa ngay</Btn>}
                            <Btn icon="plus" onClick={() => { setF({ closes_at: '', note: '', class_id: '', subject_id: '', expires_at: '' }); setDlg({ kind: 'ex', sem: w.semester }); }}>Cấp ngoại lệ</Btn>
                        </div>
                        <div>
                            <b style={{ fontSize: 12.5 }}>Ngoại lệ theo lớp ({w.exceptions.length})</b>
                            {w.exceptions.length ? <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>{w.exceptions.map((e: any) => (
                                <div key={e.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '7px 10px', borderRadius: 12, background: 'var(--st-soft)', border: '1px solid var(--st-line)', opacity: e.expired ? .55 : 1 }}>
                                    <span style={{ flex: 1, fontSize: 13 }}><b>Lớp {e.class}</b> · {e.subject}<small style={{ display: 'block', color: 'var(--st-muted)' }}>{e.expires_at ? `Hết hạn ${fmtDT(e.expires_at)}${e.expired ? ' (đã hết)' : ''}` : 'Không thời hạn'}</small></span>
                                    <Btn onClick={async () => { if (await confirm({ title: 'Thu hồi ngoại lệ?', okText: 'Thu hồi', danger: true })) run(() => gcApi.delException(e.id), 'Đã thu hồi'); }}>Thu hồi</Btn></div>))}</div> : <div style={{ marginTop: 6 }}><small style={{ color: 'var(--st-muted)' }}>Chưa có ngoại lệ</small></div>}
                        </div>
                    </div>))}
            </div>
            <div style={{ marginTop: 16 }}>
                <Card icon="file" title="Nhật ký đóng / mở cổng" flush>
                    {d.activity.length ? <div className="st-tw"><table className="st-table gc-tbl"><thead><tr><th>Thời gian</th><th>Học kỳ</th><th>Thao tác</th><th>Chi tiết</th></tr></thead><tbody>{d.activity.map((a: any, i: number) => <tr key={i}><td>{fmtDT(a.created_at)}</td><td>HK{a.semester}</td><td><Badge kind={a.action === 'open' ? 'ok' : a.action === 'close' ? 'bad' : 'warn'}>{a.action}</Badge></td><td>{a.detail}</td></tr>)}</tbody></table></div> : <Empty icon="file" text="Chưa có thao tác nào" />}
                </Card>
            </div>

            {dlg?.kind === 'open' && <Dialog title={`Mở cổng nhập điểm HK${dlg.sem}`} onClose={() => setDlg(null)} footer={<><Btn onClick={() => setDlg(null)}>Hủy</Btn><Btn kind="pri" busy={busy} onClick={() => run(() => gcApi.openWindow(C(dlg.sem), { closes_at: f.closes_at || null, note: f.note }), 'Đã mở cổng')}>Mở cổng</Btn></>}>
                <ExpiryPicker label="Hạn đóng cổng" value={f.closes_at} onChange={(v) => setF({ ...f, closes_at: v })} />
                <Field label="Ghi chú"><input className="st-in" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Ví dụ: Nhập điểm giữa kỳ" /></Field>
            </Dialog>}
            {dlg?.kind === 'ex' && <Dialog title={`Cấp ngoại lệ nhập điểm HK${dlg.sem}`} sub="Lớp (và môn) được nhập điểm dù cổng đang khóa." onClose={() => setDlg(null)} footer={<><Btn onClick={() => setDlg(null)}>Hủy</Btn><Btn kind="pri" busy={busy} disabled={!f.class_id} onClick={() => run(() => gcApi.addException(C(dlg.sem), { class_id: +f.class_id, subject_id: f.subject_id ? +f.subject_id : null, expires_at: f.expires_at || null }), 'Đã cấp ngoại lệ')}>Cấp ngoại lệ</Btn></>}>
                <div className="gc-row2"><Field label="Lớp"><select className="st-in" value={f.class_id} onChange={(e) => setF({ ...f, class_id: e.target.value })}><option value="">— Chọn lớp —</option>{meta.classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                    <Field label="Môn"><select className="st-in" value={f.subject_id} onChange={(e) => setF({ ...f, subject_id: e.target.value })}><option value="">Tất cả môn</option>{meta.subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field></div>
                <ExpiryPicker label="Hết hạn lúc" value={f.expires_at} onChange={(v) => setF({ ...f, expires_at: v })} />
            </Dialog>}
        </>
    );
}