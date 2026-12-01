'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Modal, Skeleton, useConfirm, useToast } from '../../admin/settings/ui';
import { Kpi } from '../../admin/reports/charts';
import { errMsg, fmtD, hcApi, NOTE_TYPES, PageProps, useData } from './api';

export default function Notes({ ctx, tick, refresh }: PageProps) {
    const toast = useToast(); const confirm = useConfirm();
    const [n, setN] = useState(0);
    const [type, setType] = useState(''); const [sid, setSid] = useState(''); const [add, setAdd] = useState(false);
    const { data: d, loading, err } = useData(() => hcApi.notes(ctx, { type, student_id: sid }), [ctx.class_id, ctx.year, type, sid, tick, n]);
    const { data: ro } = useData(() => hcApi.roster(ctx), [ctx.class_id, ctx.semester, ctx.year]);
    const [v, setV] = useState<any>({ student_id: '', type: 'warning', severity: 1, note_date: new Date().toISOString().slice(0, 10), content: '' });
    const [busy, setBusy] = useState(false);
    const students = ro?.rows || [];

    const save = async () => {
        setBusy(true);
        try { await hcApi.addNote(ctx, v); toast('ok', 'Đã ghi vào sổ theo dõi'); setAdd(false); setV((x: any) => ({ ...x, content: '' })); setN((x) => x + 1); refresh(); } catch (e) { toast('err', 'Không lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    const del = async (id: number) => {
        if (!(await confirm({ title: 'Xóa ghi nhận này?', text: 'Thao tác không thể hoàn tác.', danger: true, okText: 'Xóa' }))) return;
        try { await hcApi.delNote(id, ctx); toast('ok', 'Đã xóa'); setN((x) => x + 1); } catch (e) { toast('err', 'Không xóa được', errMsg(e)); }
    };
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const c = d.by_type || {};

    return (
        <>
            <div className="rp-kpis">
                {Object.entries(NOTE_TYPES).slice(0, 5).map(([k, [l]]) => <Kpi key={k} label={l} value={c[k] || 0} color={k === 'violation' ? 'var(--st-bad)' : k === 'warning' ? 'var(--st-warn)' : k === 'praise' ? 'var(--st-ok)' : 'var(--st-accent)'} />)}
            </div>
            <div className="rp-filters">
                <div className="f"><label>Học sinh</label><select className="st-in" value={sid} onChange={(e) => setSid(e.target.value)}><option value="">Cả lớp</option>{students.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                <div className="f"><label>Loại ghi nhận</label><select className="st-in" value={type} onChange={(e) => setType(e.target.value)}><option value="">Tất cả</option>{Object.entries(NOTE_TYPES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
                <span className="grow" /><div className="acts">{d.can_edit && <Btn kind="pri" icon="plus" onClick={() => setAdd(true)}>Ghi nhận mới</Btn>}</div>
            </div>

            <Card icon="clipboard" title="Sổ theo dõi nề nếp" desc="Các ghi nhận này được tính vào gợi ý hạnh kiểm và hiện trong hồ sơ học sinh">
                {d.items.length === 0 ? <Empty icon="clipboard" text="Chưa có ghi nhận nào" /> : (
                    <div style={{ display: 'grid', gap: 10 }}>{d.items.map((x: any) => (
                        <div key={x.id} className={`hc-note ${NOTE_TYPES[x.type]?.[1]}`}>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                                <b>{x.student}</b> <small className="rp-note">{x.code}</small><Badge kind={NOTE_TYPES[x.type]?.[1] as any}>{NOTE_TYPES[x.type]?.[0]}</Badge>
                                {x.severity > 1 && <Badge kind="bad">{x.severity === 3 ? 'Nghiêm trọng' : 'Mức vừa'}</Badge>}
                                <span className="rp-note">{fmtD(x.note_date)} · {x.created_by}</span><span style={{ flex: 1 }} />
                                {d.can_edit && <Btn className="sm dng" icon="trash" onClick={() => del(x.id)} />}
                            </div>
                            <div>{x.content}</div>
                        </div>))}</div>)}
            </Card>

            {add && (
                <Modal title="Ghi nhận mới" onClose={() => setAdd(false)} footer={<><Btn onClick={() => setAdd(false)}>Hủy</Btn><Btn kind="pri" busy={busy} icon="check" onClick={save}>Lưu ghi nhận</Btn></>}>
                    <div className="st-grid">
                        <Field label="Học sinh" wide><select className="st-in" value={v.student_id} onChange={(e) => setV({ ...v, student_id: e.target.value })}><option value="">— chọn học sinh —</option>{students.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}</select></Field>
                        <Field label="Loại"><select className="st-in" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>{Object.entries(NOTE_TYPES).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                        <Field label="Mức độ"><select className="st-in" value={v.severity} onChange={(e) => setV({ ...v, severity: Number(e.target.value) })}><option value={1}>Nhẹ</option><option value={2}>Vừa</option><option value={3}>Nghiêm trọng</option></select></Field>
                        <Field label="Ngày"><input type="date" className="st-in" value={v.note_date} onChange={(e) => setV({ ...v, note_date: e.target.value })} /></Field>
                        <Field label="Nội dung" wide><textarea className="hc-ta" value={v.content} onChange={(e) => setV({ ...v, content: e.target.value })} placeholder="Mô tả sự việc, cách xử lý, trao đổi với phụ huynh…" /></Field>
                    </div>
                </Modal>)}
        </>
    );
}