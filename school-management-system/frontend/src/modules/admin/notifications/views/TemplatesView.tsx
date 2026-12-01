'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { getErrorMessage } from '@/modules/admin/categories/catalogApi';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Badge, EmptyState, ErrorState, Modal, Switch } from '@/modules/admin/categories/components/ui';
import s from '../notices.module.css';
import { noticeApi, type TemplateInput } from '../noticeApi';
import { CATEGORY_META, PRIORITY_META, categoryOf } from '../constants';
import type { Template } from '../types';
import NIcon from '../components/NIcon';

const BLANK: TemplateInput = { name: '', category: 'general', priority: 'normal', title_tpl: '', body_tpl: '', is_active: true };

export default function TemplatesView({ onUse, onChanged }: { onUse: (t: Template) => void; onChanged: () => void }) {
    const fb = useFeedback();
    const [items, setItems] = useState<Template[] | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [edit, setEdit] = useState<{ id: number | null; form: TemplateInput } | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => { setErr(null); noticeApi.templates().then(setItems).catch((e) => setErr(getErrorMessage(e))); }, []);
    useEffect(load, [load]);

    const save = async () => {
        if (!edit) return;
        setBusy(true);
        try {
            if (edit.id) await noticeApi.updateTemplate(edit.id, edit.form); else await noticeApi.createTemplate(edit.form);
            fb.success('Đã lưu mẫu'); setEdit(null); load(); onChanged();
        } catch (e) { fb.error('Không lưu được', getErrorMessage(e)); } finally { setBusy(false); }
    };

    const del = async (t: Template) => {
        if (!(await fb.confirm({ title: `Xóa mẫu “${t.name}”?`, tone: 'danger', confirmLabel: 'Xóa' }))) return;
        try { await noticeApi.deleteTemplate(t.id); fb.success('Đã xóa mẫu'); load(); onChanged(); } catch (e) { fb.error('Không xóa được', getErrorMessage(e)); }
    };

    if (err) return <ErrorState message={err} onRetry={load} />;
    if (!items) return <div className={s.empty}>Đang tải…</div>;

    const f = edit?.form;
    const setF = (p: Partial<TemplateInput>) => setEdit((e) => (e ? { ...e, form: { ...e.form, ...p } } : e));

    return (
        <>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button className={c.btnPrimary} onClick={() => setEdit({ id: null, form: BLANK })}><NIcon name="plus" size={16} /> Thêm mẫu</button>
            </div>
            {items.length === 0 ? <EmptyState icon="file" title="Chưa có mẫu thông báo" /> : (
                <div className={s.hrGrid}>
                    {items.map((t) => {
                        const m = categoryOf(t.category);
                        return (
                            <div key={t.id} className={s.hrCard} style={{ opacity: t.is_active ? 1 : 0.6 }}>
                                <div className={s.hrHead}>
                                    <span className={s.catDot} style={{ background: m.color }}><NIcon name={m.icon} size={18} /></span>
                                    <div><b>{t.name}</b><small>{m.label}</small></div>
                                </div>
                                <div className={s.hrMeta}>
                                    <Badge tone={PRIORITY_META[t.priority].tone}>{PRIORITY_META[t.priority].label}</Badge>
                                    {t.is_system && <Badge tone="info">Mẫu hệ thống</Badge>}
                                    {!t.is_active && <Badge>Đang tắt</Badge>}
                                </div>
                                <p className={s.muted} style={{ margin: 0, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}><b>{t.title_tpl}</b> — {t.body_tpl}</p>
                                <div className={s.actionRow}>
                                    <button className={c.btnPrimary} onClick={() => onUse(t)}>Dùng mẫu</button>
                                    <button className={c.btnSoft} onClick={() => setEdit({ id: t.id, form: { name: t.name, category: t.category, priority: t.priority, title_tpl: t.title_tpl, body_tpl: t.body_tpl, is_active: t.is_active } })}>Sửa</button>
                                    {!t.is_system && <button className={c.btnDangerSoft} onClick={() => del(t)}>Xóa</button>}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            <Modal open={!!edit} title={edit?.id ? 'Sửa mẫu thông báo' : 'Thêm mẫu thông báo'} onClose={() => setEdit(null)} wide>
                {f && (
                    <>
                        <div className={c.formGrid}>
                            <div className={`${c.field} ${c.fieldWide}`}><label>Tên mẫu <em>*</em></label><input value={f.name} onChange={(e) => setF({ name: e.target.value })} /></div>
                            <div className={c.field}><label>Nhóm</label><select value={f.category} onChange={(e) => setF({ category: e.target.value })}>{Object.entries(CATEGORY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
                            <div className={c.field}><label>Ưu tiên</label><select value={f.priority} onChange={(e) => setF({ priority: e.target.value })}>{Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
                            <div className={`${c.field} ${c.fieldWide}`}><label>Tiêu đề mẫu <em>*</em></label><input value={f.title_tpl} onChange={(e) => setF({ title_tpl: e.target.value })} /></div>
                            <div className={`${c.field} ${c.fieldWide}`}><label>Nội dung mẫu <em>*</em></label><textarea rows={8} value={f.body_tpl} onChange={(e) => setF({ body_tpl: e.target.value })} /><small className={s.muted}>Biến: {'{hoc_ky}'} {'{nam_hoc}'} {'{ngay}'}</small></div>
                            <div className={c.field}><label>Đang dùng</label><Switch checked={f.is_active} onChange={(v) => setF({ is_active: v })} label="Đang dùng" /></div>
                        </div>
                        <div className={c.dialogActions}>
                            <button className={c.btnGhost} onClick={() => setEdit(null)}>Hủy</button>
                            <button className={c.btnPrimary} disabled={busy || !f.name || !f.title_tpl || !f.body_tpl} onClick={save}>Lưu mẫu</button>
                        </div>
                    </>
                )}
            </Modal>
        </>
    );
}