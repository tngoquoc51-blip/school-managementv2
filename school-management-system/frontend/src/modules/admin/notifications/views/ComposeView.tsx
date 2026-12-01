'use client';

import { useEffect, useMemo, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { getErrorMessage, getFieldErrors } from '@/modules/admin/categories/catalogApi';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Switch } from '@/modules/admin/categories/components/ui';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../notices.module.css';
import { noticeApi, type NoticeInput } from '../noticeApi';
import { CATEGORY_META, PRIORITY_META, categoryOf, toLocalInput } from '../constants';
import type { Audience, AudiencePreview, Lookups, NoticeDetail, Template } from '../types';
import AudiencePicker from '../components/AudiencePicker';
import NIcon from '../components/NIcon';

interface Props { lookups: Lookups; yearId: number; editing: NoticeDetail | null; preset?: { audience: Audience; title?: string; category?: string } | null; onDone: (id: number | null) => void }

const EMPTY_AUD: Audience = { type: 'all_students' };

export default function ComposeView({ lookups, yearId, editing, preset, onDone }: Props) {
    const fb = useFeedback();
    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');
    const [category, setCategory] = useState('general');
    const [priority, setPriority] = useState('normal');
    const [audience, setAudience] = useState<Audience>(EMPTY_AUD);
    const [tplId, setTplId] = useState<number | null>(null);
    const [pinned, setPinned] = useState(false);
    const [ack, setAck] = useState(false);
    const [expires, setExpires] = useState('');
    const [when, setWhen] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [prev, setPrev] = useState<AudiencePreview | null>(null);
    const daud = useDebounce(audience, 350);

    useEffect(() => {
        if (editing) {
            setTitle(editing.title); setBody(editing.body); setCategory(editing.category); setPriority(editing.priority);
            setAudience(editing.audience_filter ?? { type: editing.audience_type }); setTplId(editing.template_id);
            setPinned(editing.is_pinned); setAck(editing.require_ack); setExpires(toLocalInput(editing.expires_at)); setWhen(toLocalInput(editing.scheduled_at));
        } else if (preset) {
            setAudience(preset.audience); if (preset.title) setTitle(preset.title); if (preset.category) setCategory(preset.category);
        }
    }, [editing, preset]);

    useEffect(() => {
        let live = true;
        noticeApi.preview(daud, yearId).then((p) => live && setPrev(p)).catch(() => live && setPrev(null));
        return () => { live = false; };
    }, [daud, yearId]);

    const applyTpl = (t: Template) => {
        setTplId(t.id); setTitle(t.title_tpl); setBody(t.body_tpl); setCategory(t.category); setPriority(t.priority);
        if (t.category === 'fee' || t.category === 'exam') setAck(true);
    };

    const m = categoryOf(category);
    const placeholders = useMemo(() => ['{hoc_ky}', '{nam_hoc}', '{ngay}'], []);

    const submit = async (mode: 'draft' | 'send' | 'schedule') => {
        setErrors({});
        if (mode === 'schedule' && !when) { setErrors({ scheduled_at: 'Chọn thời điểm gửi.' }); fb.warning('Thiếu thời gian', 'Chọn thời điểm gửi để lên lịch.'); return; }
        if (mode === 'send') {
            const ok = await fb.confirm({ title: 'Gửi thông báo ngay?', message: `Sẽ gửi tới ${prev?.total.toLocaleString('vi-VN') ?? '?'} người nhận.`, confirmLabel: 'Gửi ngay' });
            if (!ok) return;
        }
        const payload: NoticeInput = {
            title, body, category, priority, audience, is_pinned: pinned, require_ack: ack, template_id: tplId, school_year_id: yearId, mode,
            expires_at: expires ? expires.replace('T', ' ') + ':00' : null, scheduled_at: mode === 'schedule' ? when.replace('T', ' ') + ':00' : null,
        };
        setBusy(true);
        try {
            const r = editing ? await noticeApi.update(editing.id, payload) : await noticeApi.create(payload);
            fb.success(mode === 'draft' ? 'Đã lưu bản nháp' : mode === 'send' ? 'Đã gửi thông báo' : 'Đã lên lịch gửi');
            onDone(r.id);
        } catch (e) {
            const fe = getFieldErrors(e);
            setErrors(Object.fromEntries(Object.entries(fe).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)])));
            fb.error('Không lưu được', getErrorMessage(e));
        } finally { setBusy(false); }
    };

    return (
        <div className={s.compose}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <section className={s.card}>
                    <h2 className={s.step}><i>1</i> Nội dung {editing && <em style={{ fontSize: 15, fontStyle: 'normal', color: '#587187' }}>— đang sửa {editing.code}</em>}</h2>
                    <div className={s.sectionTitle} style={{ marginTop: 0 }}>Dùng mẫu có sẵn</div>
                    <div className={s.tplGrid}>
                        {lookups.templates.filter((t) => t.is_active).map((t) => (
                            <button key={t.id} type="button" className={`${s.tpl} ${tplId === t.id ? s.tplOn : ''}`} onClick={() => applyTpl(t)}>
                                <span className={s.catDot} style={{ background: categoryOf(t.category).color, width: 34, height: 34 }}><NIcon name={categoryOf(t.category).icon} size={16} /></span>
                                <b>{t.name}</b>
                            </button>
                        ))}
                    </div>
                    <div className={c.formGrid} style={{ marginTop: 18 }}>
                        <div className={`${c.field} ${c.fieldWide}`}>
                            <label>Tiêu đề <em>*</em></label>
                            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="VD: Thông báo họp phụ huynh học sinh {hoc_ky}" />
                            {errors.title && <small style={{ color: '#dc2626' }}>{errors.title}</small>}
                        </div>
                        <div className={`${c.field} ${c.fieldWide}`}>
                            <label>Nội dung <em>*</em></label>
                            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={9} placeholder="Nhập nội dung thông báo…" />
                            <small className={s.muted}>Biến tự động thay: {placeholders.join(' · ')}. {body.length} ký tự.</small>
                            {errors.body && <small style={{ color: '#dc2626' }}>{errors.body}</small>}
                        </div>
                        <div className={c.field}>
                            <label>Nhóm nội dung</label>
                            <select value={category} onChange={(e) => setCategory(e.target.value)}>{Object.entries(CATEGORY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                        </div>
                        <div className={c.field}>
                            <label>Mức ưu tiên</label>
                            <select value={priority} onChange={(e) => setPriority(e.target.value)}>{Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                        </div>
                    </div>
                </section>

                <section className={s.card}>
                    <h2 className={s.step}><i>2</i> Người nhận</h2>
                    <AudiencePicker value={audience} onChange={setAudience} classes={lookups.classes} yearId={yearId} />
                    {errors.audience && <small style={{ color: '#dc2626' }}>{errors.audience}</small>}
                </section>

                <section className={s.card}>
                    <h2 className={s.step}><i>3</i> Tùy chọn gửi</h2>
                    <div className={s.switchRow}><span>Ghim lên đầu<small>Hiển thị nổi bật trong hộp thông báo của người nhận</small></span><Switch checked={pinned} onChange={setPinned} label="Ghim" /></div>
                    <div className={s.switchRow}><span>Yêu cầu xác nhận đã nhận<small>Theo dõi ai đã bấm “Đã nhận” (nên dùng cho học phí, lịch thi)</small></span><Switch checked={ack} onChange={setAck} label="Xác nhận" /></div>
                    <div className={c.formGrid} style={{ marginTop: 14 }}>
                        <div className={c.field}><label>Hẹn giờ gửi</label><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />{errors.scheduled_at && <small style={{ color: '#dc2626' }}>{errors.scheduled_at}</small>}</div>
                        <div className={c.field}><label>Tự hết hạn</label><input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></div>
                    </div>
                </section>

                <div className={s.stickyBar}>
                    <button className={c.btnGhost} disabled={busy} onClick={() => onDone(null)}>Hủy</button>
                    <button className={c.btnSoft} disabled={busy} onClick={() => submit('draft')}>Lưu nháp</button>
                    <button className={c.btnSoft} disabled={busy} onClick={() => submit('schedule')}><NIcon name="clock" size={16} /> Lên lịch</button>
                    <button className={c.btnPrimary} disabled={busy || !prev?.total} onClick={() => submit('send')}><NIcon name="send" size={16} /> Gửi ngay{prev ? ` (${prev.total.toLocaleString('vi-VN')})` : ''}</button>
                </div>
            </div>

            <aside className={s.preview}>
                <section className={s.card}>
                    <h3><NIcon name="users" /> Phạm vi gửi</h3>
                    <div className={s.bigNum}>{prev ? prev.total.toLocaleString('vi-VN') : '…'}</div>
                    <p className={s.muted}>người nhận · {prev?.students ?? 0} học sinh · {prev?.teachers ?? 0} giáo viên · {prev?.classes ?? 0} lớp</p>
                    {prev && prev.sample.length > 0 && <p className={s.muted}>VD: {prev.sample.join(', ')}…</p>}
                </section>
                <div className={s.phone}>
                    <div className={s.phoneIn}>
                        <div className={s.push} style={{ '--pc': m.color } as React.CSSProperties}>
                            <small><NIcon name={m.icon} size={14} /> {m.label} · bây giờ</small>
                            <b>{title || 'Tiêu đề thông báo'}</b>
                            <p>{body || 'Nội dung sẽ hiển thị tại đây…'}</p>
                        </div>
                    </div>
                </div>
            </aside>
        </div>
    );
}