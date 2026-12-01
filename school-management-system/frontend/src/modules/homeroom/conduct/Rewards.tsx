'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Modal, Skeleton, useToast } from '../../admin/settings/ui';
import { Kpi } from '../../admin/reports/charts';
import { errMsg, fmtDT, hcApi, KIND, PageProps, useData } from './api';

const ST: Record<string, [string, any]> = { pending: ['Chờ duyệt', 'warn'], approved: ['Đã duyệt', 'ok'], rejected: ['Từ chối', 'bad'] };

export default function Rewards({ ctx, tick, refresh }: PageProps) {
    const toast = useToast();
    const [n, setN] = useState(0); const [add, setAdd] = useState(false); const [busy, setBusy] = useState(false);
    const { data: d, loading, err } = useData(() => hcApi.awards(ctx), [ctx.class_id, ctx.year, tick, n]);
    const { data: ro } = useData(() => hcApi.roster(ctx), [ctx.class_id, ctx.semester, ctx.year]);
    const [v, setV] = useState<any>({ student_id: '', kind: 'khen_thuong', type_id: '', title: '', reason: '' });
    const students = ro?.rows || [];
    const save = async () => {
        setBusy(true);
        try { await hcApi.propose(ctx, v); toast('ok', 'Đã gửi đề xuất', 'Ban giám hiệu sẽ xem xét và duyệt.'); setAdd(false); setV({ student_id: '', kind: 'khen_thuong', type_id: '', title: '', reason: '' }); setN((x) => x + 1); refresh(); } catch (e) { toast('err', 'Không gửi được', errMsg(e)); } finally { setBusy(false); }
    };
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const c = d.count;
    const pick = (id: string) => { const t = d.types.find((x: any) => String(x.id) === id); setV((s: any) => ({ ...s, type_id: id, title: t && !s.title ? t.name : s.title })); };

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Khen thưởng" value={c.khen_thuong} color="var(--st-ok)" /><Kpi label="Nhắc nhở" value={c.nhac_nho} color="var(--st-warn)" />
                <Kpi label="Kỷ luật" value={c.ky_luat} color="var(--st-bad)" /><Kpi label="Chờ BGH duyệt" value={c.pending} color="var(--st-accent)" />
            </div>
            <Card icon="star" title="Khen thưởng & kỷ luật học sinh" desc="Đồng bộ với mục Thi đua – Khen thưởng của nhà trường. Chỉ mục đã được duyệt mới tính vào gợi ý hạnh kiểm." flush
                  actions={d.can_edit && <Btn kind="pri" icon="plus" onClick={() => setAdd(true)}>Đề xuất mới</Btn>}>
                {d.items.length === 0 ? <Empty icon="star" text="Chưa có đề xuất nào cho lớp này" /> : (
                    <div className="st-tw"><table className="st-table"><thead><tr><th>Học sinh</th><th>Loại</th><th>Nội dung</th><th>Trạng thái</th><th>Ngày đề xuất</th></tr></thead>
                        <tbody>{d.items.map((x: any) => (
                            <tr key={x.id}><td><b>{x.student}</b><div className="rp-note">{x.code}</div></td><td><Badge kind={KIND[x.kind]?.[1] as any}>{KIND[x.kind]?.[0]}</Badge></td>
                                <td><b>{x.title}</b><div className="rp-note">{x.reason}</div>{x.status === 'rejected' && x.review_note && <div style={{ color: 'var(--st-bad)', fontSize: 12.5 }}>Lý do từ chối: {x.review_note}</div>}</td>
                                <td><Badge kind={ST[x.status]?.[1]}>{ST[x.status]?.[0] || x.status}</Badge></td><td>{fmtDT(x.created_at)}</td></tr>))}</tbody></table></div>)}
            </Card>
            {add && (
                <Modal title="Đề xuất khen thưởng / kỷ luật" onClose={() => setAdd(false)} footer={<><Btn onClick={() => setAdd(false)}>Hủy</Btn><Btn kind="pri" icon="send" busy={busy} onClick={save}>Gửi đề xuất</Btn></>}>
                    <div className="st-grid">
                        <Field label="Học sinh" wide><select className="st-in" value={v.student_id} onChange={(e) => setV({ ...v, student_id: e.target.value })}><option value="">— chọn học sinh —</option>{students.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}</select></Field>
                        <Field label="Loại"><select className="st-in" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>{Object.entries(KIND).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                        <Field label="Hình thức (mẫu của trường)"><select className="st-in" value={v.type_id} onChange={(e) => pick(e.target.value)}><option value="">— tùy chọn —</option>{d.types.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
                        <Field label="Tiêu đề" wide><input className="st-in" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
                        <Field label="Lý do, thành tích / vi phạm" wide><textarea className="hc-ta" value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} /></Field>
                    </div>
                </Modal>)}
        </>
    );
}