'use client';

import { useEffect, useState } from 'react';
import { academicContact } from '@/services/academicContact';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Badge, Empty, Field, Spinner } from '@/modules/admin/exams/ui';
import { CtModal, useNotify } from './ui';
import { TOPICS, errMsg } from './lib';
import type { CtCtx } from './lib';

const BLANK = { id: null as number | null, title: '', topic: '', body: '', sort_order: 0 };

export default function TemplatesTab({ ctx }: { ctx: CtCtx }) {
    const notify = useNotify();
    const [d, setD] = useState<any>(null);
    const [form, setForm] = useState<any>(null);
    const [del, setDel] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState<Record<string, string>>({});

    useEffect(() => { setD(null); academicContact.templates().then((r) => setD(r.data)).catch((e) => { notify('err', 'Không tải được mẫu trả lời', errMsg(e)); setD({ items: [], signature: '' }); }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ctx.tick]);

    const save = async () => {
        setBusy(true); setErr({});
        try { const r = await academicContact.templateSave(form.id, { title: form.title, topic: form.topic, body: form.body, sort_order: Number(form.sort_order) || 0 }); notify('ok', r.message || 'Đã lưu mẫu'); setForm(null); ctx.bump(); }
        catch (e: any) { setErr(e?.errors || {}); notify('err', 'Không lưu được mẫu', errMsg(e)); }
        setBusy(false);
    };
    const remove = async () => {
        setBusy(true);
        try { await academicContact.templateDelete(del.id); notify('ok', 'Đã xóa mẫu'); setDel(null); ctx.bump(); } catch (e) { notify('err', 'Không xóa được', errMsg(e)); }
        setBusy(false);
    };

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-bar-row"><div className="ex-grow"><b style={{ fontSize: 16 }}>{d?.items?.length ?? 0} mẫu trả lời</b> <span style={{ color: 'var(--ex-mut)' }}>— dùng nhanh khi ghi nhận trả lời. Gõ {'{ten}'} để tự điền tên người gửi.</span></div>
                <button className="ex-btn pri" onClick={() => setForm({ ...BLANK })}><Icon name="plus" size={15} />Thêm mẫu</button></div>
            {!d ? <Spinner /> : d.items.length === 0 ? <div className="ex-card"><Empty icon="list" title="Chưa có mẫu trả lời" text="Tạo mẫu cho các câu hỏi thường gặp (học phí, tuyển sinh, lịch học…) để trả lời nhanh và thống nhất." action={<button className="ex-btn pri" onClick={() => setForm({ ...BLANK })}>Thêm mẫu đầu tiên</button>} /></div> : (
                <div className="ex-pcards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>{d.items.map((t: any) => (
                    <div key={t.id} className="ct-tpl">
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><h4>{t.title}</h4>{t.topic ? <Badge tone="indigo">{t.topic}</Badge> : <Badge tone="slate">Mọi chủ đề</Badge>}</div>
                        <p>{t.body}</p>
                        <div style={{ display: 'flex', gap: 8 }}><button className="ex-btn sm" onClick={() => { navigator.clipboard?.writeText(t.body); notify('ok', 'Đã sao chép nội dung mẫu'); }}>Sao chép</button><button className="ex-btn sm" onClick={() => { setErr({}); setForm({ ...t, topic: t.topic || '' }); }}>Sửa</button><button className="ex-btn sm dng" onClick={() => setDel(t)}>Xóa</button></div>
                    </div>))}</div>
            )}
            <CtModal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Sửa mẫu trả lời' : 'Thêm mẫu trả lời'} footer={<><button className="ex-btn" onClick={() => setForm(null)}>Hủy</button><button className="ex-btn pri" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu mẫu'}</button></>}>
                {form && <div className="ex ex-form" style={{ minHeight: 0 }}>
                    <Field label="Tên mẫu" hint={err.title}><input className="ex-in" maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
                    <div className="ex-grid2"><Field label="Chủ đề áp dụng" hint={err.topic}><select className="ex-sel" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}><option value="">Mọi chủ đề</option>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></Field>
                        <Field label="Thứ tự hiển thị"><input type="number" className="ex-in" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} /></Field></div>
                    <Field label="Nội dung (10–1500 ký tự)" hint={err.body}><textarea className="ex-in" style={{ height: 160 }} maxLength={1500} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
                </div>}
            </CtModal>
            <CtModal open={!!del} onClose={() => setDel(null)} title="Xóa mẫu trả lời?" subtitle={del?.title} footer={<><button className="ex-btn" onClick={() => setDel(null)}>Không</button><button className="ex-btn dng" disabled={busy} onClick={remove}>Xóa mẫu</button></>}><p>Mẫu sẽ bị xóa khỏi danh sách. Các tin đã trả lời trước đó không bị ảnh hưởng.</p></CtModal>
        </div>
    );
}