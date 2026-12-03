'use client';

import { useEffect, useMemo, useState } from 'react';
import { A } from '../../_lib/api';
import { CAT_COLOR, fInt, PRIORITY_LABEL, STATUS_LABEL } from '../../_lib/format';
import { useFeedback } from '../../_lib/feedback';
import { toInputTime, toServerTime } from '../../_lib/http';
import type { Audience, Prefill, Template } from '../../_lib/types';
import { useReport } from '../../_lib/useReport';
import { useHub } from '../context';
import { Badge, Card, ErrorBox, Icon, Skeleton } from '../ui';

interface Form {
    title: string; body: string; category: string; priority: string;
    to_teachers: boolean; to_students: boolean; to_parents: boolean; to_staff: boolean;
    scope: 'all' | 'grades' | 'classes'; grades: number[]; class_ids: number[];
    pinned: boolean; require_ack: boolean; scheduled_at: string; expires_at: string; links: { label: string; url: string }[];
}
const EMPTY: Form = { title: '', body: '', category: 'general', priority: 'normal', to_teachers: false, to_students: false, to_parents: false, to_staff: false, scope: 'all', grades: [], class_ids: [], pinned: false, require_ack: false, scheduled_at: '', expires_at: '', links: [] };

const GROUPS: { k: 'to_teachers' | 'to_students' | 'to_parents' | 'to_staff'; label: string; icon: string; stat: keyof Audience; hint: string }[] = [
    { k: 'to_teachers', label: 'Giáo viên', icon: 'briefcase', stat: 'teachers', hint: 'Gồm cả 18 GVCN' },
    { k: 'to_students', label: 'Học sinh', icon: 'student', stat: 'students', hint: 'Theo lớp / khối' },
    { k: 'to_parents', label: 'Phụ huynh', icon: 'users', stat: 'parents', hint: 'Chưa có trang thông báo trên cổng phụ huynh' },
    { k: 'to_staff', label: 'Cán bộ, nhân viên', icon: 'shield', stat: 'staff', hint: 'Vào hộp thư; không theo dõi lượt đọc' },
];

/** Soạn / sửa thông báo chính thức: chọn người nhận theo nhóm – khối – lớp, hẹn giờ, xác nhận đã đọc, đính kèm liên kết, xem trước. */
export function ComposeView({ prefill, editId, onDone }: { prefill?: Prefill; editId?: number; onDone: (id?: number) => void }) {
    const { meta, bump } = useHub();
    const { toast, ask } = useFeedback();
    const [f, setF] = useState<Form>(EMPTY);
    const [status, setStatus] = useState<string | null>(null);
    const [code, setCode] = useState('');
    const [errs, setErrs] = useState<Record<string, string>>({});
    const [aud, setAud] = useState<Audience | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const tpl = useReport(() => A.templates(), []);
    const loadEdit = useReport(async () => {
        const r = await A.notice(editId as number);
        return { data: r.data.notice as any };
    }, [editId], !!editId);

    const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));

    useEffect(() => {
        if (editId || !prefill) return;
        setF({ ...EMPTY, ...prefill, scope: prefill.class_ids?.length ? 'classes' : prefill.grades?.length ? 'grades' : 'all', grades: prefill.grades || [], class_ids: prefill.class_ids || [] } as Form);
    }, [prefill, editId]);
    useEffect(() => {
        const n = loadEdit.data as any;
        if (!n) return;
        setStatus(n.status); setCode(n.code);
        setF({ title: n.title, body: n.body, category: n.category, priority: n.priority, to_teachers: !!n.to_teachers, to_students: !!n.to_students, to_parents: !!n.to_parents, to_staff: !!n.to_staff,
            scope: n.class_ids.length ? 'classes' : n.grades.length ? 'grades' : 'all', grades: n.grades, class_ids: n.class_ids, pinned: !!n.pinned, require_ack: !!n.require_ack,
            scheduled_at: toInputTime(n.scheduled_at), expires_at: toInputTime(n.expires_at), links: n.links || [] });
    }, [loadEdit.data]);

    const payload = (action: 'draft' | 'send') => ({
        action, title: f.title.trim(), body: f.body.trim(), category: f.category, priority: f.priority,
        to_teachers: f.to_teachers, to_students: f.to_students, to_parents: f.to_parents, to_staff: f.to_staff,
        grades: f.scope === 'grades' ? f.grades : [], class_ids: f.scope === 'classes' ? f.class_ids : [],
        pinned: f.pinned, require_ack: f.require_ack, scheduled_at: toServerTime(f.scheduled_at), expires_at: toServerTime(f.expires_at),
        links: f.links.filter((l) => l.url.trim()),
    });

    // Xem trước số người nhận (gọi API đếm thật, chờ 350ms sau lần chọn cuối)
    useEffect(() => {
        const p = payload('draft');
        if (!(p.to_teachers || p.to_students || p.to_parents || p.to_staff)) { setAud(null); return; }
        const t = setTimeout(() => A.audience({ to_teachers: p.to_teachers, to_students: p.to_students, to_parents: p.to_parents, to_staff: p.to_staff, grades: p.grades, class_ids: p.class_ids }).then((r) => setAud(r.data)).catch(() => setAud(null)), 350);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [f.to_teachers, f.to_students, f.to_parents, f.to_staff, f.scope, f.grades, f.class_ids]);

    const submit = async (action: 'draft' | 'send') => {
        setBusy(action); setErrs({});
        if (action === 'send') {
            const ok = await ask({
                title: f.scheduled_at ? 'Hẹn giờ gửi thông báo?' : 'Gửi thông báo ngay?',
                text: `“${f.title.trim() || 'Chưa có tiêu đề'}” sẽ ${f.scheduled_at ? `được gửi tự động lúc ${f.scheduled_at.replace('T', ' ')}` : 'hiển thị ngay'} tới ${aud ? `${fInt(aud.total)} người nhận` : 'người nhận đã chọn'}.`,
                ok: f.scheduled_at ? 'Hẹn giờ' : 'Gửi ngay',
            });
            if (ok === null) { setBusy(null); return; }
        }
        try {
            const r = await A.save(payload(action), editId);
            toast({ tone: 'success', title: r.message || 'Đã lưu', text: action === 'send' && aud ? `${fInt(aud.total)} người nhận` : undefined });
            bump();
            onDone(r.data?.id);
        } catch (e: any) {
            setErrs(e.errors || {});
            toast({ tone: 'error', title: 'Chưa gửi được', text: e.errors ? 'Vui lòng kiểm tra các ô báo đỏ.' : e.message });
        } finally { setBusy(null); }
    };

    const applyTemplate = (id: number) => {
        const t = (tpl.data || []).find((x: Template) => x.id === id);
        if (!t) return;
        set({ title: t.title, body: t.body, category: t.category, priority: t.priority });
        A.templateUse(id).catch(() => undefined);
        toast({ tone: 'info', title: 'Đã dùng mẫu', text: t.name });
    };

    const grades = useMemo(() => [10, 11, 12].map((g) => ({ g, classes: meta.classes.filter((c) => c.grade === g) })), [meta.classes]);
    const needClass = f.to_students || f.to_parents;
    const noAudience = !(f.to_teachers || f.to_students || f.to_parents || f.to_staff);
    const catLabel = meta.categories.find((c) => c.key === f.category)?.label || '';
    const checks = [
        { ok: f.title.trim().length >= 3, text: 'Tiêu đề từ 3 ký tự' }, { ok: f.body.trim().length >= 5, text: 'Nội dung từ 5 ký tự' },
        { ok: !noAudience, text: 'Đã chọn người nhận' }, { ok: !needClass || f.scope === 'all' || (f.scope === 'grades' ? f.grades.length > 0 : f.class_ids.length > 0), text: 'Đã chọn khối / lớp nhận' },
    ];
    const ready = checks.every((c) => c.ok);

    if (editId && loadEdit.loading && !loadEdit.data) return <Skeleton rows={3} h={140} />;
    if (editId && loadEdit.error) return <ErrorBox message={loadEdit.error} onRetry={loadEdit.reload} />;

    return (
        <div className="an-cmp">
            <div className="an-cmp-main">
                <Card title={editId ? `Sửa thông báo ${code}` : 'Soạn thông báo mới'} icon="edit" sub={editId && status ? `Trạng thái hiện tại: ${STATUS_LABEL[status]}` : 'Thông báo chính thức: giáo viên nhận ở cổng giáo viên và hộp thư GVCN, học sinh nhận ở trang Thông báo của em'}
                      actions={<select className="an-miniselect" value="" onChange={(e) => e.target.value && applyTemplate(Number(e.target.value))}><option value="">📑 Dùng mẫu…</option>{(tpl.data || []).map((t: Template) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}>
                    <div className="an-form">
                        <label className="an-fld">Tiêu đề<em>*</em><input value={f.title} maxLength={150} onChange={(e) => set({ title: e.target.value })} placeholder="VD: Lịch họp phụ huynh cuối học kỳ I" className={errs.title ? 'bad' : ''} />{errs.title ? <span className="an-err">{errs.title}</span> : <small>{f.title.length}/150</small>}</label>
                        <label className="an-fld">Nội dung<em>*</em><textarea rows={9} maxLength={8000} value={f.body} onChange={(e) => set({ body: e.target.value })} placeholder="Nhập nội dung thông báo…" className={errs.body ? 'bad' : ''} />{errs.body ? <span className="an-err">{errs.body}</span> : <small>{f.body.length}/8000 ký tự</small>}</label>
                        <div className="an-form-row">
                            <label className="an-fld">Chuyên mục<select value={f.category} onChange={(e) => set({ category: e.target.value })}>{meta.categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
                            <div className="an-fld">Mức ưu tiên<div className="an-chips">{(['normal', 'high', 'urgent'] as const).map((p) => <button key={p} className={`an-chipbtn ${p === 'normal' ? 'sky' : p === 'high' ? 'warn' : 'bad'} ${f.priority === p ? 'on' : ''}`} onClick={() => set({ priority: p })}>{PRIORITY_LABEL[p]}</button>)}</div></div>
                        </div>
                    </div>
                </Card>

                <Card title="Người nhận" icon="users" sub="Chọn nhóm người nhận – số lượng đếm trực tiếp từ dữ liệu học sinh, giáo viên thật của trường">
                    {errs.audience && <p className="an-err">{errs.audience}</p>}
                    <div className="an-aud-grid">{GROUPS.map((g) => (
                        <button key={g.k} className={`an-aud ${f[g.k] ? 'on' : ''} ${g.k === 'to_parents' && !f.to_parents ? 'off' : ''}`} disabled={g.k === 'to_parents' && !f.to_parents} title={g.k === 'to_parents' ? 'Cổng phụ huynh hiện chỉ có trang tổng quan, chưa nhận được thông báo' : undefined} onClick={() => set({ [g.k]: !f[g.k] } as Partial<Form>)}>
                            <Icon n={g.icon} s={22} /><b>{g.label}</b><small>{g.hint}</small>{f[g.k] && aud ? <em>{fInt(aud[g.stat] as number)} người</em> : null}<i className="an-aud-tick"><Icon n="check" s={13} /></i>
                        </button>
                    ))}</div>
                    {needClass && (
                        <div className="an-scope">
                            <div className="an-scope-h"><b>Phạm vi học sinh / phụ huynh</b>
                                <div className="an-seg sm">{([['all', 'Toàn trường'], ['grades', 'Theo khối'], ['classes', 'Theo lớp']] as const).map(([v, l]) => <button key={v} className={f.scope === v ? 'on' : ''} onClick={() => set({ scope: v })}>{l}</button>)}</div></div>
                            {f.scope === 'grades' && <div className="an-chips">{[10, 11, 12].map((g) => <button key={g} className={`an-chipbtn sky ${f.grades.includes(g) ? 'on' : ''}`} onClick={() => set({ grades: f.grades.includes(g) ? f.grades.filter((x) => x !== g) : [...f.grades, g] })}>Khối {g} · {meta.classes.filter((c) => c.grade === g).reduce((a, c) => a + c.students, 0)} HS</button>)}</div>}
                            {f.scope === 'classes' && (
                                <div className="an-cls-pick">{grades.map(({ g, classes }) => (
                                    <div key={g}><header><b>Khối {g}</b><button className="an-link" onClick={() => { const ids = classes.map((c) => c.id); const all = ids.every((i) => f.class_ids.includes(i)); set({ class_ids: all ? f.class_ids.filter((i) => !ids.includes(i)) : Array.from(new Set([...f.class_ids, ...ids])) }); }}>Chọn cả khối</button></header>
                                        <div className="an-cls-grid">{classes.map((c) => (
                                            <button key={c.id} className={`an-cls-chip ${f.class_ids.includes(c.id) ? 'on' : ''}`} onClick={() => set({ class_ids: f.class_ids.includes(c.id) ? f.class_ids.filter((i) => i !== c.id) : [...f.class_ids, c.id] })}><b>{c.name}</b><small>{c.students} HS</small></button>
                                        ))}</div></div>
                                ))}</div>
                            )}
                        </div>
                    )}
                </Card>

                <Card title="Tùy chọn gửi" icon="clock">
                    <div className="an-form">
                        <div className="an-form-row">
                            <label className="an-fld">Hẹn giờ gửi (để trống = gửi ngay)<input type="datetime-local" value={f.scheduled_at} onChange={(e) => set({ scheduled_at: e.target.value })} />{errs.scheduled_at && <span className="an-err">{errs.scheduled_at}</span>}</label>
                            <label className="an-fld">Hết hạn hiển thị<input type="datetime-local" value={f.expires_at} min={f.scheduled_at || undefined} onChange={(e) => set({ expires_at: e.target.value })} />{errs.expires_at && <span className="an-err">{errs.expires_at}</span>}</label>
                        </div>
                        <div className="an-switches">
                            <label className="an-switch"><input type="checkbox" checked={f.require_ack} onChange={(e) => set({ require_ack: e.target.checked })} /><span /><div><b>Yêu cầu xác nhận đã đọc</b><small>Người nhận phải bấm “Đã đọc & xác nhận”</small></div></label>
                            <label className="an-switch"><input type="checkbox" checked={f.pinned} onChange={(e) => set({ pinned: e.target.checked })} /><span /><div><b>Ghim lên đầu</b><small>Luôn hiện đầu danh sách của người nhận</small></div></label>
                        </div>
                        <div className="an-fld">Liên kết đính kèm (tối đa 5)
                            {f.links.map((l, i) => (
                                <div key={i} className="an-link-row"><input placeholder="Tên hiển thị" value={l.label} onChange={(e) => set({ links: f.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} /><input placeholder="https://…" value={l.url} onChange={(e) => set({ links: f.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} /><button className="an-btn sm ghost danger" onClick={() => set({ links: f.links.filter((_, j) => j !== i) })}><Icon n="trash" s={14} /></button></div>
                            ))}
                            {errs.links && <span className="an-err">{errs.links}</span>}
                            {f.links.length < 5 && <button className="an-btn sm ghost" onClick={() => set({ links: [...f.links, { label: '', url: '' }] })}><Icon n="plus" s={14} />Thêm liên kết</button>}
                        </div>
                    </div>
                </Card>
            </div>

            <aside className="an-cmp-side">
                <Card title="Xem trước" icon="eye" sub="Người nhận sẽ thấy như thế này">
                    <div className="an-pv"><div className="an-pv-h"><span style={{ background: CAT_COLOR[f.category] || '#0284c7' }}><Icon n="bell" s={18} /></span><div><b>{f.title.trim() || 'Tiêu đề thông báo'}</b><small>{catLabel} · Giáo vụ</small></div>{f.pinned && <Icon n="pin" s={16} />}</div>
                        <p>{f.body.trim() || 'Nội dung thông báo sẽ hiển thị ở đây…'}</p>
                        <div className="an-chips">{f.priority !== 'normal' && <Badge tone={f.priority === 'urgent' ? 'bad' : 'warn'}>{PRIORITY_LABEL[f.priority]}</Badge>}{f.require_ack && <Badge tone="violet">Cần xác nhận</Badge>}{f.links.filter((l) => l.url).map((l, i) => <Badge key={i} tone="sky">🔗 {l.label || 'Liên kết'}</Badge>)}</div></div>
                </Card>
                <Card title="Người nhận" icon="users">
                    {noAudience ? <p className="an-muted">Chưa chọn nhóm nào.</p> : aud ? (
                        <ul className="an-sum">{GROUPS.filter((g) => f[g.k]).map((g) => <li key={g.k}><span>{g.label}</span><b>{fInt(aud[g.stat] as number)}</b></li>)}<li className="tot"><span>Tổng cộng</span><b>{fInt(aud.total)}</b></li></ul>
                    ) : <p className="an-muted">Đang đếm…</p>}
                </Card>
                <Card title="Kiểm tra trước khi gửi" icon="check"><ul className="an-checks">{checks.map((c, i) => <li key={i} className={c.ok ? 'ok' : ''}><Icon n={c.ok ? 'check' : 'alert'} s={15} />{c.text}</li>)}</ul></Card>
                <div className="an-cmp-btns">
                    <button className="an-btn ok" disabled={!ready || !!busy} onClick={() => submit('send')}><Icon n="send" s={15} />{busy === 'send' ? 'Đang gửi…' : f.scheduled_at ? 'Hẹn giờ gửi' : 'Gửi ngay'}</button>
                    <button className="an-btn ghost" disabled={!!busy || f.title.trim().length < 3 || !f.body.trim()} onClick={() => submit('draft')}><Icon n="save" s={15} />{busy === 'draft' ? 'Đang lưu…' : 'Lưu bản nháp'}</button>
                    <button className="an-btn ghost" disabled={!!busy} onClick={() => onDone()}>Hủy</button>
                </div>
            </aside>
        </div>
    );
}