'use client';
// Biểu mẫu tạo / sửa công văn (đến – đi – nội bộ) kèm mẫu soạn sẵn và chọn đối tượng nhận.
import React, { useEffect, useMemo, useState } from 'react';
import { Btn, Drawer, Field, Ico, Loading, Pill, dc, qs, todayISO, useDc, type Detail, type FormState, type Page, type Doc } from './lib';

const empty = (dir: FormState['direction'], today: string): FormState => ({
    direction: dir, title: '', symbol: '', category_id: '', agency_id: '', agency_name: '', doc_date: today, received_date: today, deadline: '', urgency: 'normal', security: 'normal', content: '',
    need_reply: false, pages: '', tags: '', note: '', reply_to_id: '', dept_id: '', aud_all: false, aud_home: dir === 'internal', aud_teachers: [],
});
const TITLE = { in: 'Vào sổ văn bản đến', out: 'Soạn văn bản đi', internal: 'Soạn văn bản nội bộ' } as const;

export function DocForm({ open, dir, editId, pre, onClose }: { open: boolean; dir: FormState['direction']; editId: number | null; pre?: Partial<FormState>; onClose: () => void }) {
    const { meta, toast, bump, openDoc } = useDc();
    const [f, setF] = useState<FormState>(() => empty(dir, meta.today || todayISO()));
    const [err, setErr] = useState<Record<string, string>>({}); const [top, setTop] = useState(''); const [busy, setBusy] = useState(false); const [loading, setLoading] = useState(false);
    const [replyOpts, setReplyOpts] = useState<Doc[]>([]); const [q, setQ] = useState('');
    const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

    useEffect(() => {
        if (!open) return; setErr({}); setTop('');
        if (editId) {
            setLoading(true);
            dc<Detail>(`${editId}`).then(({ doc: d }) => setF({
                direction: d.direction, title: d.title, symbol: d.symbol && d.direction === 'in' ? d.symbol : '', category_id: d.category_id ? String(d.category_id) : '', agency_id: d.agency_id ? String(d.agency_id) : '', agency_name: d.agency_name || '',
                doc_date: d.doc_date, received_date: d.received_date || '', deadline: d.deadline || '', urgency: d.urgency, security: d.security, content: d.content || '', need_reply: d.need_reply, pages: d.pages ? String(d.pages) : '', tags: d.tags || '', note: d.note || '',
                reply_to_id: d.reply_to_id ? String(d.reply_to_id) : '', dept_id: d.dept_id ? String(d.dept_id) : '', aud_all: !!d.audience?.all, aud_home: !!d.audience?.homeroom, aud_teachers: d.audience?.teachers ?? [],
            })).catch((e) => setTop(e.message)).finally(() => setLoading(false));
        } else setF({ ...empty(dir, meta.today || todayISO()), ...pre });
    }, [open, editId, dir, pre, meta.today]);

    useEffect(() => { if (open && dir === 'out') dc<Page<Doc>>(`${qs({ direction: 'in', need_reply: 1, per: 60 })}`).then((r) => setReplyOpts(r.data)).catch(() => setReplyOpts([])); }, [open, dir]);

    const tpls = meta.templates.filter((t) => t.is_active && (t.direction === dir || t.direction === 'any'));
    const fill = (x: string) => x.replace(/\{\{trường\}\}/g, meta.settings.org_name || '').replace(/\{\{năm\}\}/g, String(meta.year)).replace(/\{\{năm học\}\}/g, `${meta.year}-${meta.year + 1}`);
    const applyTpl = (id: number) => {
        const t = meta.templates.find((x) => x.id === id); if (!t) return; const cat = meta.categories.find((c) => c.code === t.category_code);
        setF((s) => ({ ...s, title: fill(t.title_tpl), content: fill(t.body_tpl || ''), category_id: cat ? String(cat.id) : s.category_id }));
        toast(`Đã áp dụng mẫu “${t.name}”.`);
    };
    const teachers = useMemo(() => meta.teachers.filter((t) => !q || `${t.name} ${t.code}`.toLowerCase().includes(q.toLowerCase())), [meta, q]);
    const nAud = f.aud_all ? meta.teachers.length : f.aud_home ? meta.homeroom.length + f.aud_teachers.length : f.aud_teachers.length;

    const check = () => {
        const e: Record<string, string> = {};
        if (!f.title.trim()) e.title = 'Hãy nhập trích yếu nội dung.'; else if (f.title.length > 300) e.title = 'Tối đa 300 ký tự.';
        if (f.direction === 'in') { if (!f.symbol.trim()) e.symbol = 'Nhập số, ký hiệu ghi trên văn bản.'; if (!f.agency_id && !f.agency_name.trim()) e.agency_name = 'Chọn hoặc nhập cơ quan gửi.'; }
        if (f.direction === 'out' && !f.agency_id && !f.agency_name.trim()) e.agency_name = 'Chọn hoặc nhập nơi nhận.';
        if (!f.doc_date) e.doc_date = 'Chọn ngày văn bản.';
        if (f.direction === 'in' && f.received_date && f.doc_date && f.received_date < f.doc_date) e.received_date = 'Ngày đến không được trước ngày văn bản.';
        if (f.deadline && f.deadline < (f.direction === 'in' ? f.received_date || f.doc_date : f.doc_date)) e.deadline = 'Hạn xử lý không được trước ngày đến / ngày văn bản.';
        setErr(e); return Object.keys(e).length === 0;
    };
    const save = async () => {
        if (!check()) { setTop('Vui lòng kiểm tra các trường được đánh dấu đỏ.'); return; }
        setBusy(true); setTop('');
        const body = { direction: f.direction, title: f.title.trim(), symbol: f.direction === 'in' ? f.symbol.trim() : undefined, category_id: Number(f.category_id) || null, agency_id: Number(f.agency_id) || null, agency_name: f.agency_name.trim(),
            doc_date: f.doc_date, received_date: f.direction === 'in' ? f.received_date : null, deadline: f.deadline || null, urgency: f.urgency, security: f.security, content: f.content, need_reply: f.need_reply, pages: Number(f.pages) || null, tags: f.tags, note: f.note,
            reply_to_id: Number(f.reply_to_id) || null, dept_id: Number(f.dept_id) || null, audience: f.direction === 'in' ? null : { all: f.aud_all, homeroom: f.aud_home, teachers: f.aud_teachers } };
        try {
            if (editId) { await dc(`${editId}`, { method: 'PUT', body }); toast('Đã lưu thay đổi.'); bump(); onClose(); }
            else { const r = await dc<{ id: number }>('', { method: 'POST', body }); toast(f.direction === 'in' ? 'Đã vào sổ văn bản đến.' : 'Đã lưu bản nháp.'); bump(); onClose(); openDoc(r.id); }
        } catch (x: any) { setTop(x.message); } finally { setBusy(false); }
    };

    const agencies = meta.agencies.filter((a) => a.is_active);
    return (
        <Drawer open={open} onClose={onClose} wide title={editId ? `Sửa ${f.direction === 'in' ? 'văn bản đến' : 'văn bản'}` : TITLE[dir]} sub={f.direction === 'in' ? 'Số đến được cấp tự động theo sổ công văn đến của năm' : 'Số và ký hiệu được cấp khi phát hành'}
                foot={<><Btn onClick={onClose}>Đóng</Btn><Btn kind="primary" icon="check" onClick={save} disabled={busy || loading}>{busy ? 'Đang lưu…' : editId ? 'Lưu thay đổi' : f.direction === 'in' ? 'Vào sổ' : 'Lưu nháp'}</Btn></>}>
            {loading ? <Loading rows={6} /> : (
                <div className="dc-form">
                    {top && <div className="dc-warnbox" style={{ gridColumn: '1 / -1' }}><Ico n="warn" s={16} /><span>{top}</span></div>}
                    {!editId && tpls.length > 0 && <div className="dc-tplbar"><small style={{ display: 'inline' }}>Dùng mẫu:</small>{tpls.map((t) => <button key={t.id} type="button" onClick={() => applyTpl(t.id)}>{t.name}</button>)}</div>}

                    <Field label="Trích yếu nội dung" req error={err.title} span={6}><input value={f.title} maxLength={300} onChange={(e) => set('title', e.target.value)} placeholder={f.direction === 'in' ? 'V/v …' : 'Thông báo / Kế hoạch / Quyết định về việc …'} /></Field>
                    {f.direction === 'in' && <Field label="Số, ký hiệu văn bản" req error={err.symbol} hint="Ví dụ: 1234/SGDĐT-GDTrH"><input value={f.symbol} onChange={(e) => set('symbol', e.target.value)} /></Field>}
                    <Field label="Loại văn bản"><select value={f.category_id} onChange={(e) => set('category_id', e.target.value)}><option value="">— Chọn loại —</option>{meta.categories.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>

                    <Field label={f.direction === 'in' ? 'Cơ quan gửi' : f.direction === 'out' ? 'Nơi nhận' : 'Nơi nhận (không bắt buộc)'} req={f.direction !== 'internal'} error={err.agency_name}>
                        <select value={f.agency_id} onChange={(e) => { const a = agencies.find((x) => String(x.id) === e.target.value); setF((s) => ({ ...s, agency_id: e.target.value, agency_name: a ? a.name : s.agency_name })); }}><option value="">— Chọn trong danh bạ / nhập tay —</option>{agencies.map((a) => <option key={a.id} value={a.id}>{a.short_name ? `${a.short_name} – ` : ''}{a.name}</option>)}</select>
                    </Field>
                    <Field label="Hoặc nhập tên cơ quan" span={f.direction === 'in' ? 3 : 6}><input value={f.agency_name} onChange={(e) => setF((s) => ({ ...s, agency_name: e.target.value, agency_id: '' }))} placeholder="Tên cơ quan / đơn vị" /></Field>

                    <Field label="Ngày văn bản" req error={err.doc_date} span={f.direction === 'in' ? 2 : 3}><input type="date" value={f.doc_date} onChange={(e) => set('doc_date', e.target.value)} /></Field>
                    {f.direction === 'in' && <Field label="Ngày đến" error={err.received_date} span={2}><input type="date" value={f.received_date} onChange={(e) => set('received_date', e.target.value)} /></Field>}
                    <Field label="Hạn xử lý" error={err.deadline} span={f.direction === 'in' ? 2 : 3}><input type="date" value={f.deadline} onChange={(e) => set('deadline', e.target.value)} /></Field>

                    <Field label="Mức khẩn" span={2}><select value={f.urgency} onChange={(e) => set('urgency', e.target.value)}><option value="normal">Thường</option><option value="urgent">Khẩn</option><option value="flash">Hỏa tốc</option></select></Field>
                    <Field label="Độ mật" span={2}><select value={f.security} onChange={(e) => set('security', e.target.value)}><option value="normal">Thường</option><option value="confidential">Mật</option></select></Field>
                    <Field label="Số trang" span={2}><input type="number" min={0} value={f.pages} onChange={(e) => set('pages', e.target.value)} /></Field>

                    <Field label="Đơn vị soạn thảo" span={3}><select value={f.dept_id} onChange={(e) => set('dept_id', e.target.value)}><option value="">— Văn phòng nhà trường —</option>{meta.departments.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
                    <Field label="Từ khóa" span={3}><input value={f.tags} onChange={(e) => set('tags', e.target.value)} placeholder="thi đua, học phí, tuyển sinh…" /></Field>

                    {f.direction === 'out' && replyOpts.length > 0 && <Field label="Trả lời cho văn bản đến" span={6}><select value={f.reply_to_id} onChange={(e) => set('reply_to_id', e.target.value)}><option value="">— Không —</option>{replyOpts.map((r) => <option key={r.id} value={r.id}>{r.symbol} · {r.title.slice(0, 80)}</option>)}</select></Field>}
                    {f.direction === 'in' && <label className="dc-chk" style={{ gridColumn: '1 / -1' }}><input type="checkbox" checked={f.need_reply} onChange={(e) => set('need_reply', e.target.checked)} />Văn bản yêu cầu phải có văn bản trả lời</label>}

                    <Field label="Nội dung / tóm tắt" span={6} hint={f.direction === 'in' ? 'Có thể bỏ trống và đính kèm bản scan sau khi vào sổ.' : 'Cần có nội dung hoặc tệp đính kèm trước khi trình ký.'}><textarea rows={8} value={f.content} onChange={(e) => set('content', e.target.value)} /></Field>

                    {f.direction !== 'in' && (
                        <div className="dc-aud">
                            <b style={{ fontSize: 13 }}>Đối tượng nhận khi phát hành <Pill c="info">{nAud} giáo viên</Pill></b>
                            <label className="dc-chk"><input type="checkbox" checked={f.aud_all} onChange={(e) => set('aud_all', e.target.checked)} />Toàn bộ giáo viên trong trường</label>
                            {!f.aud_all && <label className="dc-chk"><input type="checkbox" checked={f.aud_home} onChange={(e) => set('aud_home', e.target.checked)} />Giáo viên chủ nhiệm ({meta.homeroom.length} lớp)</label>}
                            {!f.aud_all && (
                                <>
                                    <input className="dc-inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm giáo viên để thêm…" />
                                    <div className="dc-pick">{teachers.map((t) => <label key={t.id} className="dc-chk"><input type="checkbox" checked={f.aud_teachers.includes(t.id)} onChange={(e) => set('aud_teachers', e.target.checked ? [...f.aud_teachers, t.id] : f.aud_teachers.filter((x) => x !== t.id))} /><span>{t.name}<small>{t.position || t.code}</small></span></label>)}</div>
                                </>
                            )}
                            <small>Khi phát hành, hệ thống gửi thông báo tới từng giáo viên (mục Thông báo) và theo dõi ai đã xem, ai đã xác nhận.</small>
                        </div>
                    )}
                    <Field label="Ghi chú nội bộ" span={6}><input value={f.note} maxLength={500} onChange={(e) => set('note', e.target.value)} /></Field>
                </div>
            )}
        </Drawer>
    );
}