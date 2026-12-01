'use client';

import { useState } from 'react';
import { A } from '../../_lib/api';
import { CAT_COLOR, fInt } from '../../_lib/format';
import { useFeedback } from '../../_lib/feedback';
import type { Template } from '../../_lib/types';
import { useReport } from '../../_lib/useReport';
import { useHub } from '../context';
import { Badge, Card, Drawer, Empty, ErrorBox, Icon, Skeleton } from '../ui';

const BLANK = { name: '', category: 'general', priority: 'normal', title: '', body: '' };

export function TemplatesView() {
    const { meta, compose, version, bump } = useHub();
    const { toast, ask } = useFeedback();
    const { data, loading, error, reload } = useReport(() => A.templates(), [version]);
    const [edit, setEdit] = useState<(typeof BLANK & { id?: number }) | null>(null);
    const [errs, setErrs] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [q, setQ] = useState('');

    const save = async () => {
        if (!edit) return;
        setBusy(true); setErrs({});
        try {
            const { id, ...body } = edit;
            const r = await A.templateSave(body, id);
            toast({ tone: 'success', title: r.message || 'Đã lưu mẫu' });
            setEdit(null); bump(); reload();
        } catch (e: any) { setErrs(e.errors || {}); toast({ tone: 'error', title: 'Chưa lưu được', text: e.errors ? 'Vui lòng kiểm tra các ô báo đỏ.' : e.message }); }
        finally { setBusy(false); }
    };
    const del = async (t: Template) => {
        const ok = await ask({ title: 'Xóa mẫu thông báo?', text: `Mẫu “${t.name}” sẽ bị xóa. Các thông báo đã gửi từ mẫu này không bị ảnh hưởng.`, tone: 'danger', ok: 'Xóa mẫu' });
        if (ok === null) return;
        try { await A.templateDelete(t.id); toast({ tone: 'success', title: 'Đã xóa mẫu' }); bump(); reload(); } catch (e) { toast({ tone: 'error', title: 'Không xóa được', text: (e as Error).message }); }
    };
    const use = (t: Template) => { A.templateUse(t.id).catch(() => undefined); compose({ title: t.title, body: t.body, category: t.category, priority: t.priority }); };

    if (loading && !data) return <Skeleton rows={3} h={150} />;
    if (error || !data) return <ErrorBox message={error || 'Không có dữ liệu'} onRetry={reload} />;
    const list = data.filter((t) => !q.trim() || `${t.name} ${t.title}`.toLowerCase().includes(q.toLowerCase()));

    return (
        <>
            <Card title="Mẫu thông báo" icon="note" sub="Soạn nhanh các thông báo lặp lại: lịch nghỉ, họp phụ huynh, lịch thi, học phí…"
                  actions={<><label className="an-search sm"><Icon n="search" s={15} /><input placeholder="Tìm mẫu…" value={q} onChange={(e) => setQ(e.target.value)} /></label><button className="an-btn sm" onClick={() => { setErrs({}); setEdit({ ...BLANK }); }}><Icon n="plus" s={14} />Tạo mẫu</button></>}>
                {list.length === 0 ? <Empty icon="note" title="Chưa có mẫu nào" action={<button className="an-btn" onClick={() => setEdit({ ...BLANK })}><Icon n="plus" s={15} />Tạo mẫu đầu tiên</button>} /> : (
                    <div className="an-tpls">{list.map((t) => (
                        <article key={t.id} className="an-tpl" style={{ borderTopColor: CAT_COLOR[t.category] || '#0284c7' }}>
                            <header><Badge tone="sky">{t.category_label}</Badge>{t.priority !== 'normal' && <Badge tone="warn">{t.priority === 'urgent' ? 'Khẩn' : 'Quan trọng'}</Badge>}<small>{fInt(t.uses)} lần dùng</small></header>
                            <h4>{t.name}</h4><p><b>{t.title}</b><br />{t.body}</p>
                            <footer><button className="an-btn sm" onClick={() => use(t)}><Icon n="send" s={14} />Dùng mẫu</button><button className="an-btn sm ghost" onClick={() => { setErrs({}); setEdit({ id: t.id, name: t.name, category: t.category, priority: t.priority, title: t.title, body: t.body }); }}><Icon n="edit" s={14} /></button><button className="an-btn sm ghost danger" onClick={() => del(t)}><Icon n="trash" s={14} /></button></footer>
                        </article>
                    ))}</div>
                )}
            </Card>
            <Drawer open={!!edit} onClose={() => setEdit(null)} z={85}>
                {edit && (
                    <div className="an-dr-body">
                        <header className="an-dr-head"><button className="an-x" onClick={() => setEdit(null)}><Icon n="x" /></button><span className="an-cat-ic" style={{ background: 'rgba(255,255,255,.2)' }}><Icon n="note" s={26} /></span><div className="an-dr-id"><h2>{edit.id ? 'Sửa mẫu thông báo' : 'Tạo mẫu thông báo'}</h2><p><span>Dùng [ngoặc vuông] cho phần cần điền khi soạn</span></p></div></header>
                        <div className="an-dr-scroll">
                            <label className="an-fld">Tên mẫu<em>*</em><input value={edit.name} maxLength={80} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className={errs.name ? 'bad' : ''} />{errs.name && <span className="an-err">{errs.name}</span>}</label>
                            <div className="an-form-row">
                                <label className="an-fld">Chuyên mục<select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{meta.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
                                <label className="an-fld">Mức ưu tiên<select value={edit.priority} onChange={(e) => setEdit({ ...edit, priority: e.target.value })}><option value="normal">Bình thường</option><option value="high">Quan trọng</option><option value="urgent">Khẩn</option></select></label>
                            </div>
                            <label className="an-fld">Tiêu đề thông báo<em>*</em><input value={edit.title} maxLength={150} onChange={(e) => setEdit({ ...edit, title: e.target.value })} className={errs.title ? 'bad' : ''} />{errs.title && <span className="an-err">{errs.title}</span>}</label>
                            <label className="an-fld">Nội dung<em>*</em><textarea rows={10} maxLength={8000} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} className={errs.body ? 'bad' : ''} />{errs.body && <span className="an-err">{errs.body}</span>}</label>
                        </div>
                        <footer className="an-dr-foot"><button className="an-btn" disabled={busy} onClick={save}><Icon n="save" s={15} />{busy ? 'Đang lưu…' : 'Lưu mẫu'}</button><button className="an-btn ghost" onClick={() => setEdit(null)}>Hủy</button></footer>
                    </div>
                )}
            </Drawer>
        </>
    );
}