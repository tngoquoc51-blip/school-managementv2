'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import s from '../notices.module.css';
import { errText, nApi, type NoticeInput } from '../api';
import { applyVars, AUDS, CATS, dtvn, dvn, PRIOS, toLocalInput, VARS } from '../format';
import { useNotify } from '../../students/notify';
import { Avatar, Badge, Icon, Spinner } from '../../students/ui';
import type { Aud, Cat, Draft, MiniStudent, Prio, Template } from '../types';
import { TemplateDialog } from './dialogs';

interface Props {
    init: Draft;
    templates: Template[] | null;
    cls: string;
    teacher: string;
    onClose: () => void;
    onDone: (message: string, id: number | null) => void;
    onTplSaved: () => void;
}

const BODY_MAX = 5000;

export default function Composer({ init, templates, cls, teacher, onClose, onDone, onTplSaved }: Props) {
    const nt = useNotify();
    const [f, setF] = useState<Draft>(init);
    const [base] = useState(() => JSON.stringify(init));
    const [roster, setRoster] = useState<MiniStudent[] | null>(null);
    const [groups, setGroups] = useState<Partial<Record<Aud, number[]>>>({});
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState<'' | 'draft' | 'send'>('');
    const [err, setErr] = useState('');
    const [tplOpen, setTplOpen] = useState(false);
    const [saveTpl, setSaveTpl] = useState(false);
    const bodyRef = useRef<HTMLTextAreaElement>(null);

    const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setF((p) => ({ ...p, [k]: v }));

    /* Tải danh sách lớp và sĩ số từng nhóm đối tượng */
    useEffect(() => {
        let live = true;
        nApi.audience('class').then((r) => { if (live) setRoster(r.data); }).catch((e) => { if (live) { setRoster([]); setErr(errText(e)); } });
        (['flagged', 'low_att', 'weak'] as Aud[]).forEach((a) => {
            nApi.audience(a).then((r) => { if (live) setGroups((g) => ({ ...g, [a]: r.data.map((x) => x.id) })); }).catch(() => undefined);
        });
        return () => { live = false; };
    }, []);

    /* Gợi ý từ cảnh báo có thể truyền sẵn danh sách em được chọn */
    const recipientIds: number[] = useMemo(() => {
        if (f.audience === 'selected') return f.student_ids;
        if (f.audience === 'class') return (roster ?? []).map((x) => x.id);
        return groups[f.audience] ?? [];
    }, [f.audience, f.student_ids, roster, groups]);

    const countOf = (a: Aud): number | null => (a === 'class' ? (roster ? roster.length : null) : a === 'selected' ? f.student_ids.length : groups[a] ? (groups[a] as number[]).length : null);

    const dirty = JSON.stringify(f) !== base;

    const tryClose = async () => {
        if (busy) return;
        if (dirty) {
            const ok = await nt.confirm({ title: 'Bỏ thay đổi?', text: 'Nội dung bạn vừa soạn chưa được lưu và sẽ mất.', confirmLabel: 'Bỏ thay đổi', danger: true });
            if (!ok) return;
        }
        onClose();
    };

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape') tryClose(); };
        window.addEventListener('keydown', k);
        return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', k); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dirty, busy]);

    const insertVar = (v: string) => {
        const el = bodyRef.current;
        if (!el) return set('body', f.body + v);
        const a = el.selectionStart ?? f.body.length;
        const b = el.selectionEnd ?? a;
        set('body', f.body.slice(0, a) + v + f.body.slice(b));
        requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + v.length, a + v.length); });
    };

    const useTemplate = (t: Template) => {
        setF((p) => ({ ...p, title: t.title, body: t.body, category: t.category, priority: t.priority, require_ack: t.require_ack }));
        setTplOpen(false);
        nt.info(`Đã áp dụng mẫu “${t.name}”. Hãy điền nốt các chỗ còn trống (......).`);
    };

    const visible = useMemo(() => {
        const kw = q.trim().toLowerCase();
        return (roster ?? []).filter((x) => !kw || x.full_name.toLowerCase().includes(kw) || x.code.toLowerCase().includes(kw));
    }, [roster, q]);
    const allOn = visible.length > 0 && visible.every((x) => f.student_ids.includes(x.id));
    const toggle = (id: number) => set('student_ids', f.student_ids.includes(id) ? f.student_ids.filter((x) => x !== id) : [...f.student_ids, id]);
    const toggleAll = (on: boolean) => {
        const vis = visible.map((x) => x.id);
        set('student_ids', on ? Array.from(new Set([...f.student_ids, ...vis])) : f.student_ids.filter((x) => !vis.includes(x)));
    };

    const validate = (action: 'draft' | 'send'): string => {
        if (!f.title.trim()) return 'Vui lòng nhập tiêu đề thông báo.';
        if (!f.body.trim()) return 'Vui lòng nhập nội dung thông báo.';
        if (action === 'send') {
            if (f.audience === 'selected' && f.student_ids.length === 0) return 'Hãy chọn ít nhất một học sinh nhận thông báo.';
            if (f.audience !== 'selected' && countOf(f.audience) === 0) return 'Nhóm đối tượng này hiện chưa có học sinh nào. Hãy chọn nhóm khác.';
            if (f.schedule) {
                const t = new Date(f.scheduled_at);
                if (!f.scheduled_at || Number.isNaN(t.getTime())) return 'Vui lòng chọn thời điểm gửi.';
                if (t.getTime() <= Date.now() + 60_000) return 'Thời điểm hẹn giờ phải sau thời điểm hiện tại ít nhất 1 phút.';
            }
        }
        if (f.deadline && f.require_ack === false) return 'Bạn đã đặt hạn xác nhận nhưng chưa bật “Yêu cầu xác nhận”.';
        return '';
    };

    const submit = async (action: 'draft' | 'send') => {
        const bad = validate(action);
        if (bad) { setErr(bad); return; }
        setErr('');

        const n = recipientIds.length;
        if (action === 'send') {
            const ok = await nt.confirm({
                title: f.schedule ? 'Hẹn giờ gửi thông báo?' : 'Gửi thông báo ngay?',
                text: f.schedule
                    ? `Thông báo sẽ tự động gửi tới ${n} học sinh vào ${dtvn(f.scheduled_at)}.`
                    : `Thông báo sẽ được gửi tới ${n} học sinh và không thể thu hồi sau khi gửi.`,
                confirmLabel: f.schedule ? 'Hẹn giờ' : 'Gửi ngay',
            });
            if (!ok) return;
        }

        const schedule = action === 'send' && f.schedule;
        const payload: NoticeInput = {
            title: f.title.trim(), body: f.body.trim(), category: f.category, priority: f.priority, audience: f.audience,
            student_ids: f.audience === 'selected' ? f.student_ids : [], require_ack: f.require_ack, deadline: f.deadline || null,
        };
        setBusy(action === 'draft' ? 'draft' : 'send');
        try {
            let id = f.id ?? null;
            let msg = '';
            if (f.id) {
                const r = await nApi.update(f.id, { ...payload, scheduled_at: schedule ? f.scheduled_at : '' });
                msg = r.message;
                if (action === 'send' && !schedule) msg = (await nApi.send(f.id)).message;
                else if (schedule) msg = 'Đã hẹn giờ gửi thông báo.';
                else msg = 'Đã lưu bản nháp.';
            } else {
                const r = await nApi.create({ ...payload, action: action === 'draft' ? 'draft' : schedule ? 'schedule' : 'send', scheduled_at: schedule ? f.scheduled_at : null });
                id = r.id;
                msg = r.message;
            }
            onDone(msg, id);
        } catch (e) {
            setErr(errText(e));
        } finally {
            setBusy('');
        }
    };

    const pr = PRIOS[f.priority];
    const sample = (roster ?? []).filter((x) => recipientIds.includes(x.id)).slice(0, 6);
    const minLocal = toLocalInput(new Date(Date.now() + 120_000));

    return (
        <div className={s.composerBg}>
            <section className={s.composer} role="dialog" aria-modal="true" aria-label="Soạn thông báo">
                <header className={s.cHead}>
                    <div className={s.cTitle}>
                        <span className={s.cIcon}><Icon name="megaphone" size={22} /></span>
                        <div>
                            <h2>{f.id ? 'Sửa thông báo' : 'Soạn thông báo mới'}</h2>
                            <p>Gửi tới lớp {cls}{dirty ? ' · có thay đổi chưa lưu' : ''}</p>
                        </div>
                    </div>
                    <div className={s.cHeadActs}>
                        <div className={s.tplPick}>
                            <button type="button" className={s.cBtn} onClick={() => setTplOpen((v) => !v)} aria-expanded={tplOpen}><Icon name="layers" size={16} />Dùng mẫu</button>
                            {tplOpen && (
                                <div className={s.tplMenu} role="menu">
                                    {!templates ? <Spinner label="Đang tải mẫu…" /> : templates.length === 0 ? <p className={s.dim}>Chưa có mẫu nào.</p> : templates.map((t) => (
                                        <button type="button" role="menuitem" key={t.id} onClick={() => useTemplate(t)}>
                                            <b>{t.name}</b>
                                            <small>{t.system ? 'Nhà trường' : 'Của tôi'} · {CATS[t.category].label}</small>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <button type="button" className={s.cBtn} onClick={tryClose} aria-label="Đóng" title="Đóng (Esc)"><Icon name="close" size={18} /></button>
                    </div>
                </header>

                <div className={s.cBody}>
                    <div className={s.cForm}>
                        <label className={s.field}>
                            <span className={s.fieldLabel}>Tiêu đề *</span>
                            <input className={s.input} maxLength={160} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Ví dụ: Thông báo họp phụ huynh cuối học kỳ" autoFocus />
                            <small className={s.counter}>{f.title.length}/160</small>
                        </label>

                        <div className={s.field}>
                            <span className={s.fieldLabel}>Nội dung *</span>
                            <div className={s.varBar}>
                                <span>Chèn nhanh:</span>
                                {VARS.map((v) => <button type="button" key={v.key} onClick={() => insertVar(v.key)} title={v.label}>{v.key}</button>)}
                            </div>
                            <textarea ref={bodyRef} className={s.input} rows={9} maxLength={BODY_MAX} value={f.body} onChange={(e) => set('body', e.target.value)} placeholder="Nhập nội dung thông báo gửi tới học sinh và phụ huynh…" />
                            <small className={s.counter}>{f.body.length}/{BODY_MAX}</small>
                        </div>

                        <div className={s.field}>
                            <span className={s.fieldLabel}>Loại thông báo</span>
                            <div className={s.pills}>
                                {(Object.keys(CATS) as Cat[]).map((k) => (
                                    <button type="button" key={k} className={`${s.pill} ${f.category === k ? s.pillOn : ''}`} onClick={() => set('category', k)} aria-pressed={f.category === k}><Icon name={CATS[k].icon} size={14} />{CATS[k].label}</button>
                                ))}
                            </div>
                        </div>

                        <div className={s.field}>
                            <span className={s.fieldLabel}>Mức độ ưu tiên</span>
                            <div className={s.levels} role="radiogroup" aria-label="Mức độ ưu tiên">
                                {(Object.keys(PRIOS) as Prio[]).map((k) => (
                                    <button type="button" key={k} role="radio" aria-checked={f.priority === k} className={`${s.level} ${s['pl_' + k]} ${f.priority === k ? s.levelOn : ''}`} onClick={() => set('priority', k)}>
                                        <Icon name="bell" size={18} /><b>{PRIOS[k].label}</b><small>{PRIOS[k].hint}</small>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className={s.field}>
                            <span className={s.fieldLabel}>Gửi tới</span>
                            <div className={s.audGrid} role="radiogroup" aria-label="Đối tượng nhận">
                                {(Object.keys(AUDS) as Aud[]).map((k) => {
                                    const c = countOf(k);
                                    return (
                                        <button type="button" key={k} role="radio" aria-checked={f.audience === k} className={`${s.aud} ${f.audience === k ? s.audOn : ''}`} onClick={() => set('audience', k)}>
                                            <Icon name={AUDS[k].icon} size={18} />
                                            <b>{AUDS[k].label}</b>
                                            <small>{AUDS[k].hint}</small>
                                            <em>{c === null ? '…' : `${c} em`}</em>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {f.audience === 'selected' && (
                            <div className={s.picker}>
                                <div className={s.toolRow}>
                                    <label className={s.search}>
                                        <Icon name="search" size={16} />
                                        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm học sinh theo tên hoặc mã…" aria-label="Tìm học sinh" />
                                    </label>
                                    <label className={s.check}><input type="checkbox" checked={allOn} onChange={(e) => toggleAll(e.target.checked)} />Chọn tất cả ({visible.length})</label>
                                </div>
                                {!roster ? <Spinner label="Đang tải danh sách lớp…" /> : (
                                    <ul className={s.pickList}>
                                        {visible.map((x) => (
                                            <li key={x.id}>
                                                <label className={f.student_ids.includes(x.id) ? s.pickOn : ''}>
                                                    <input type="checkbox" checked={f.student_ids.includes(x.id)} onChange={() => toggle(x.id)} />
                                                    <Avatar name={x.full_name} gender={null} size={28} />
                                                    <span><b>{x.full_name}</b><small>{x.code}</small></span>
                                                </label>
                                            </li>
                                        ))}
                                        {visible.length === 0 && <li className={s.dim} style={{ padding: 12 }}>Không tìm thấy học sinh nào.</li>}
                                    </ul>
                                )}
                            </div>
                        )}

                        <div className={s.optBox}>
                            <label className={s.switch}>
                                <input type="checkbox" checked={f.require_ack} onChange={(e) => { set('require_ack', e.target.checked); if (!e.target.checked) set('deadline', ''); }} />
                                <span><b>Yêu cầu xác nhận đã nhận</b><small>Học sinh / phụ huynh phải xác nhận, bạn theo dõi được ai chưa xác nhận.</small></span>
                            </label>
                            {f.require_ack && (
                                <label className={s.inline}>
                                    <span>Hạn xác nhận</span>
                                    <input className={s.input} type="date" value={f.deadline} min={new Date().toISOString().slice(0, 10)} onChange={(e) => set('deadline', e.target.value)} />
                                </label>
                            )}
                            <label className={s.switch}>
                                <input type="checkbox" checked={f.schedule} onChange={(e) => set('schedule', e.target.checked)} />
                                <span><b>Hẹn giờ gửi</b><small>Thông báo tự động gửi vào thời điểm bạn chọn.</small></span>
                            </label>
                            {f.schedule && (
                                <label className={s.inline}>
                                    <span>Gửi lúc</span>
                                    <input className={s.input} type="datetime-local" value={f.scheduled_at} min={minLocal} onChange={(e) => set('scheduled_at', e.target.value)} />
                                </label>
                            )}
                        </div>

                        {err && <p className={s.formErr} role="alert">{err}</p>}
                    </div>

                    <aside className={s.cSide}>
                        <h4><Icon name="eye" size={16} />Xem trước</h4>
                        <div className={`${s.phone} ${s['p_' + f.priority]}`}>
                            <div className={s.phoneTop}>
                                <span><Icon name="bell" size={14} />Thông báo từ GVCN lớp {cls}</span>
                                <Badge tone={pr.tone}>{pr.label}</Badge>
                            </div>
                            <h3>{f.title.trim() ? applyVars(f.title, { cls, teacher }) : 'Tiêu đề thông báo'}</h3>
                            <div className={s.phoneBody}>{f.body.trim() ? applyVars(f.body, { cls, teacher }) : 'Nội dung thông báo sẽ hiện ở đây khi bạn soạn.'}</div>
                            {f.require_ack && (
                                <div className={s.phoneAck}>
                                    <span><Icon name="check" size={15} />Tôi đã đọc và xác nhận</span>
                                    {f.deadline && <small>Hạn xác nhận: {dvn(f.deadline)}</small>}
                                </div>
                            )}
                            <div className={s.phoneFoot}>{teacher || 'GVCN'} · {f.schedule && f.scheduled_at ? dtvn(f.scheduled_at) : 'Gửi ngay khi bấm gửi'}</div>
                        </div>

                        <div className={s.sumBox}>
                            <div><small>Người nhận</small><b>{countOf(f.audience) === null ? '…' : recipientIds.length} học sinh</b></div>
                            <div><small>Nhóm</small><b>{AUDS[f.audience].label}</b></div>
                            <div><small>Gửi</small><b>{f.schedule ? 'Hẹn giờ' : 'Ngay lập tức'}</b></div>
                        </div>
                        {sample.length > 0 && (
                            <div className={s.faces}>
                                {sample.map((x) => <span key={x.id} title={x.full_name}><Avatar name={x.full_name} gender={null} size={30} /></span>)}
                                {recipientIds.length > sample.length && <em>+{recipientIds.length - sample.length}</em>}
                            </div>
                        )}
                        <button type="button" className={s.linkBtn} onClick={() => setSaveTpl(true)} disabled={!f.title.trim() || !f.body.trim()}><Icon name="layers" size={14} />Lưu nội dung này thành mẫu</button>
                    </aside>
                </div>

                <footer className={s.cFoot}>
                    <span className={s.dim}>{dirty ? 'Có thay đổi chưa lưu' : 'Chưa có thay đổi'}</span>
                    <div className={s.cFootBtns}>
                        <button type="button" className={s.btnGhost} onClick={tryClose} disabled={!!busy}>Hủy</button>
                        <button type="button" className={s.btnGhost} onClick={() => submit('draft')} disabled={!!busy}>{busy === 'draft' ? 'Đang lưu…' : 'Lưu nháp'}</button>
                        <button type="button" className={s.btnPrimary} onClick={() => submit('send')} disabled={!!busy}>
                            <Icon name={f.schedule ? 'clock' : 'send'} size={16} />{busy === 'send' ? 'Đang gửi…' : f.schedule ? 'Hẹn giờ gửi' : 'Gửi ngay'}
                        </button>
                    </div>
                </footer>
            </section>

            {saveTpl && (
                <TemplateDialog
                    template={null}
                    seed={{ title: f.title, body: f.body, category: f.category, priority: f.priority, require_ack: f.require_ack }}
                    onClose={() => setSaveTpl(false)}
                    onSaved={() => { onTplSaved(); nt.info('Mẫu mới đã có trong mục “Mẫu thông báo”.'); }}
                />
            )}
        </div>
    );
}