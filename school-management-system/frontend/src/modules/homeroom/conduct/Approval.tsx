'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Skeleton, useConfirm, useToast } from '../../admin/settings/ui';
import { Kpi, Meter } from '../../admin/reports/charts';
import { errMsg, fmtDT, hcApi, LEVELS, LV_KIND, nf, PageProps, STATUS, useData } from './api';

const ACT: Record<string, string> = { review: 'Đánh giá HS', bulk: 'Thao tác hàng loạt', submit: 'Nộp kết quả', approve: 'Duyệt', return: 'Trả lại', reopen: 'Mở lại', note: 'Ghi sổ theo dõi', note_del: 'Xóa ghi nhận', award: 'Đề xuất khen/kỷ luật', settings: 'Đổi quy tắc xếp loại' };
const RULES: [string, string, string][] = [['base_score', 'Điểm rèn luyện khởi đầu', 'number'], ['thr_tot', 'Từ điểm này: Tốt', 'number'], ['thr_kha', 'Từ điểm này: Khá', 'number'], ['thr_dat', 'Từ điểm này: Đạt', 'number'],
    ['discipline_cap', 'Có kỷ luật đã duyệt → tối đa', 'level'], ['absent_days_cap', 'Vắng không phép từ (buổi)', 'number'], ['absent_cap_level', 'Vắng nhiều → tối đa', 'level']];

export default function Approval({ ctx, meta, cls, tick, refresh, go }: PageProps) {
    const toast = useToast(); const confirm = useConfirm();
    const [n, setN] = useState(0); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
    const { data: ro, loading, err } = useData(() => hcApi.roster(ctx), [ctx.class_id, ctx.semester, ctx.year, tick, n]);
    const { data: logs } = useData(() => hcApi.logs(ctx), [ctx.class_id, ctx.year, tick, n]);
    const { data: board } = useData(() => (meta.is_reviewer ? hcApi.board(ctx) : Promise.resolve(null)), [ctx.semester, ctx.year, tick, n]);
    const [rules, setRules] = useState<any>(null);
    const reload = () => { setN((x) => x + 1); refresh(); };
    const mine = meta.my_class_ids.includes(Number(ctx.class_id)) || meta.me.roles.includes('super_admin');

    if (loading && !ro) return <Skeleton rows={4} />;
    if (err || !ro) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const st = ro.status; const rows: any[] = ro.rows; const [stL, stK] = STATUS[st.status] || STATUS.open;
    const done = rows.filter((r) => r.conduct).length; const cm = rows.filter((r) => (r.comment || '').trim()).length;
    const act = async (fn: () => Promise<any>, ok: string) => { setBusy(true); try { const r = await fn(); toast('ok', ok, r?.synced ? `Đã ghi ${r.synced} học sinh vào sổ hạnh kiểm` : undefined); setNote(''); reload(); } catch (e) { toast('err', 'Thao tác thất bại', errMsg(e)); } finally { setBusy(false); } };
    const submit = async () => {
        if (cm < rows.length && !(await confirm({ title: 'Còn học sinh chưa có nhận xét', text: `${rows.length - cm} học sinh chưa có nhận xét. Vẫn nộp?`, okText: 'Vẫn nộp' }))) return;
        if (!(await confirm({ title: 'Nộp kết quả hạnh kiểm?', text: 'Sau khi nộp bạn không sửa được cho đến khi Ban giám hiệu trả lại.', okText: 'Nộp' }))) return;
        act(() => hcApi.submit(ctx, { allow_no_comment: true }), 'Đã nộp kết quả cho Ban giám hiệu');
    };
    const saveRules = async () => { try { await hcApi.saveSettings(rules); toast('ok', 'Đã lưu quy tắc xếp loại'); setRules(null); refresh(); } catch (e) { toast('err', 'Không lưu được', errMsg(e)); } };
    const cfg = rules || meta.settings;

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Trạng thái" value={<Badge kind={stK as any}>{stL}</Badge>} sub={st.submitted_at ? `Nộp ${fmtDT(st.submitted_at)} bởi ${st.submitted_by}` : 'Chưa nộp'} />
                <Kpi label="Đã xếp loại" value={`${done}/${rows.length}`} sub={<Meter value={rows.length ? (done / rows.length) * 100 : 0} />} color="var(--st-primary)" />
                <Kpi label="Đã có nhận xét" value={`${cm}/${rows.length}`} sub={<Meter value={rows.length ? (cm / rows.length) * 100 : 0} />} color="var(--st-accent)" />
                <Kpi label="Khác gợi ý hệ thống" value={rows.filter((r) => r.conduct && r.conduct !== r.suggest).length} sub="GVCN điều chỉnh thủ công" color="var(--st-warn)" />
            </div>

            <div className="rp-grid2">
                <Card icon="send" title={`Chốt kết quả lớp ${cls.name} · HK${ctx.semester}`} desc="Quy trình: GVCN nhập → nộp → Ban giám hiệu / giáo vụ duyệt → ghi vào sổ hạnh kiểm chính thức">
                    {st.status === 'returned' && st.review_note && <div className="st-alert bad" style={{ marginBottom: 12 }}><Icon name="alert" /><div><b>Bị trả lại bởi {st.reviewed_by}:</b> {st.review_note}</div></div>}
                    {st.status === 'approved' && <div className="st-alert" style={{ marginBottom: 12 }}><Icon name="check" /><div>Đã duyệt bởi <b>{st.reviewed_by}</b> lúc {fmtDT(st.reviewed_at)}. Kết quả đã được ghi vào sổ hạnh kiểm của học sinh.</div></div>}
                    <ol className="hc-why" style={{ fontSize: 14, lineHeight: 1.9, color: 'var(--st-ink)' }}>
                        <li>{done === rows.length ? '✅' : '⬜'} Xếp loại đủ {rows.length} học sinh ({done}/{rows.length})</li>
                        <li>{cm === rows.length ? '✅' : '⬜'} Viết nhận xét ({cm}/{rows.length})</li>
                        <li>{['submitted', 'approved'].includes(st.status) ? '✅' : '⬜'} Nộp cho Ban giám hiệu</li>
                        <li>{st.status === 'approved' ? '✅' : '⬜'} Ban giám hiệu duyệt</li>
                    </ol>
                    <div className="hc-bar" style={{ marginTop: 12 }}>
                        {mine && ['open', 'returned'].includes(st.status) && <><Btn icon="edit" onClick={() => go('evaluate')}>Về bảng đánh giá</Btn><Btn kind="pri" icon="send" busy={busy} disabled={done < rows.length} onClick={submit}>Nộp kết quả</Btn></>}
                    </div>
                    {meta.is_reviewer && (st.status === 'submitted' || st.status === 'approved') && (
                        <div style={{ marginTop: 14 }}>
                            <Field label="Ý kiến của người duyệt" hint="Bắt buộc khi trả lại hoặc mở lại." wide><textarea className="hc-ta" style={{ minHeight: 70 }} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
                            <div className="hc-bar">
                                {st.status === 'submitted' && <><Btn className="dng" icon="undo" busy={busy} onClick={() => act(() => hcApi.review(ctx, 'return', note), 'Đã trả lại GVCN')}>Trả lại</Btn><Btn kind="pri" icon="check" busy={busy} onClick={() => act(() => hcApi.review(ctx, 'approve', note), 'Đã duyệt kết quả')}>Duyệt & ghi vào sổ</Btn></>}
                                {st.status === 'approved' && <Btn className="dng" icon="undo" busy={busy} onClick={() => act(() => hcApi.review(ctx, 'reopen', note), 'Đã mở lại để chỉnh sửa')}>Mở lại để chỉnh sửa</Btn>}
                            </div>
                        </div>)}
                </Card>

                <Card icon="shield" title="Quy tắc gợi ý hạnh kiểm" desc="Điểm rèn luyện = điểm khởi đầu + điểm thi đua trong học kỳ. Các mức trần áp dụng khi có kỷ luật hoặc vắng nhiều."
                      actions={meta.is_reviewer && (rules ? <><Btn className="sm" onClick={() => setRules(null)}>Hủy</Btn><Btn className="sm" kind="pri" onClick={saveRules}>Lưu</Btn></> : <Btn className="sm" icon="edit" onClick={() => setRules({ ...meta.settings })}>Sửa</Btn>)}>
                    <div className="st-grid">{RULES.map(([k, l, t]) => (
                        <Field key={k} label={l}>{t === 'level'
                            ? <select className="st-in" disabled={!rules} value={cfg[k]} onChange={(e) => setRules({ ...rules, [k]: e.target.value })}>{LEVELS.map((x) => <option key={x}>{x}</option>)}</select>
                            : <input className="st-in" type="number" disabled={!rules} value={cfg[k]} onChange={(e) => setRules({ ...rules, [k]: e.target.value })} />}</Field>))}</div>
                    {!meta.is_reviewer && <div className="rp-note" style={{ marginTop: 8 }}>Chỉ Ban giám hiệu / giáo vụ được thay đổi quy tắc.</div>}
                </Card>
            </div>

            {meta.is_reviewer && board && (
                <Card icon="school" title={`Tiến độ các lớp · HK${ctx.semester}`} desc="Bấm một lớp để mở và duyệt" flush>
                    <div className="st-tw"><table className="st-table"><thead><tr><th>Lớp</th><th>GVCN</th><th>Tiến độ</th><th>Tốt</th><th>Khá</th><th>Đạt</th><th>Chưa đạt</th><th>Trạng thái</th></tr></thead>
                        <tbody>{board.rows.map((r: any) => (
                            <tr key={r.id} className="rp-click" onClick={() => go('approval', { class_id: r.id })}>
                                <td><b>{r.class}</b></td><td>{r.homeroom || '—'}</td><td style={{ minWidth: 130 }}>{r.reviewed}/{r.students}<Meter value={r.students ? (r.reviewed / r.students) * 100 : 0} /></td>
                                <td>{r.tot}</td><td>{r.kha}</td><td>{r.dat}</td><td>{r.chua}</td><td><Badge kind={(STATUS[r.status] || STATUS.open)[1] as any}>{(STATUS[r.status] || STATUS.open)[0]}</Badge></td></tr>))}</tbody></table></div>
                </Card>)}

            <Card icon="clipboard" title="Lịch sử thao tác" desc="Nhật ký của lớp trong năm học">
                {!logs || logs.length === 0 ? <Empty icon="clipboard" text="Chưa có thao tác nào" /> : (
                    <ul className="hc-tl">{logs.slice(0, 40).map((l: any, i: number) => <li key={i}><i /><div><b>{ACT[l.action] || l.action}</b>{l.student ? ` · ${l.student}` : ''}{l.semester ? ` · HK${l.semester}` : ''} <small>· {l.actor_name} · {fmtDT(l.created_at)}</small>{l.detail && <div className="rp-note">{l.detail}</div>}</div></li>)}</ul>)}
            </Card>
        </>
    );
}