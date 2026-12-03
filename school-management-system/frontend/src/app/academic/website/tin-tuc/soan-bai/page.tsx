'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/app/academic/_lib/api';
import { Field, Modal, useToast } from '@/app/academic/website/_wm';
import { BASE, NH, Empty, StatePill, Thumb, ago, dmy, nowInput, paras, toInput, words } from '../_tt';

type Form = {
    id?: number; kind: string; category: string; tags: string; author: string; title: string; slug: string; summary: string; seo_desc: string; body: string;
    tone: string; cover: string; event_date: string; event_place: string; reg_open: boolean; reg_limit: string; is_featured: boolean; audience: string; state: string; published_at: string;
};
const blank = (kind: string): Form => ({ kind, category: kind === 'event' ? 'Sự kiện' : 'Thông báo', tags: '', author: '', title: '', slug: '', summary: '', seo_desc: '', body: '', tone: 'a', cover: '', event_date: '', event_place: '', reg_open: false, reg_limit: '', is_featured: false, audience: 'public', state: 'published', published_at: '' });

/** Chuyển chữ có dấu / khoảng trắng thành đường dẫn hợp lệ ngay khi gõ. */
const toSlug = (v: string) => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').replace(/-{2,}/g, '-').slice(0, 120);

function Counter({ n, max, min }: { n: number; max: number; min?: number }) {
    const bad = n > max || (min !== undefined && n > 0 && n < min);
    return <div className="tt-count"><span>{min ? `Tối thiểu ${min}, tối đa ${max} ký tự` : `Tối đa ${max} ký tự`}</span><span className={bad ? 'bad' : ''}>{n}/{max}</span></div>;
}

function Editor() {
    const sp = useSearchParams();
    const router = useRouter();
    const id = Number(sp.get('id')) || 0;
    const toast = useToast();
    const [f, setF] = useState<Form>(() => blank(sp.get('kind') === 'event' ? 'event' : 'news'));
    const [orig, setOrig] = useState('');
    const [prevState, setPrevState] = useState('');
    const [meta, setMeta] = useState<any>(null);
    const [cats, setCats] = useState<string[]>(['Thông báo', 'Tuyển sinh', 'Hoạt động', 'Học tập', 'Sự kiện', 'Khác']);
    const [loading, setLoading] = useState(!!id);
    const [errs, setErrs] = useState<Record<string, string>>({});
    const [top, setTop] = useState('');
    const [busy, setBusy] = useState(false);
    const [tab, setTab] = useState<'edit' | 'preview'>('edit');
    const [tagIn, setTagIn] = useState('');
    const [notify, setNotify] = useState(false);
    const [aud, setAud] = useState('student');
    const [revs, setRevs] = useState<any[] | null>(null);
    const bodyRef = useRef<HTMLTextAreaElement>(null);
    const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

    // cài đặt chung: chuyên mục, tác giả mặc định, có gửi thông báo mặc định không
    useEffect(() => {
        api<any>(`${NH}/settings`).then((s) => {
            if (s.categories?.length) setCats(s.categories);
            if (!id) { setF((x) => ({ ...x, author: x.author || s.author_default || '' })); setNotify(!!s.notify_default); }
        }).catch(() => {});
    }, [id]);

    const load = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        try {
            const r = await api<any>(`${NH}/posts/${id}`);
            const next: Form = {
                id: r.id, kind: r.kind, category: r.category, tags: r.tags || '', author: r.author || '', title: r.title, slug: r.slug, summary: r.summary, seo_desc: r.seo_desc || '',
                body: (r.body || '').replace(/\\n/g, '\n'), tone: r.tone, cover: r.cover || '', event_date: r.event_date ? String(r.event_date).slice(0, 10) : '', event_place: r.event_place || '',
                reg_open: !!r.reg_open, reg_limit: r.reg_limit ? String(r.reg_limit) : '', is_featured: !!r.is_featured, audience: r.audience || 'public',
                state: r.state === 'trash' ? 'draft' : r.state, published_at: toInput(r.published_at),
            };
            setF(next); setOrig(JSON.stringify(next)); setPrevState(r.state); setMeta(r);
        } catch (e: any) { toast.fail(e.message); } finally { setLoading(false); }
    }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { load(); }, [load]);
    useEffect(() => { if (!id) setOrig(JSON.stringify(blank(sp.get('kind') === 'event' ? 'event' : 'news'))); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const dirty = useMemo(() => orig !== '' && JSON.stringify(f) !== orig && !(f.author && !id && JSON.stringify({ ...f, author: '' }) === orig), [f, orig, id]);
    useEffect(() => {
        if (!dirty) return;
        const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h);
    }, [dirty]);

    const tags = f.tags ? f.tags.split(',').filter(Boolean) : [];
    const addTag = (raw: string) => { const t = raw.replace(/[,#]/g, '').trim().slice(0, 24); if (!t || tags.includes(t) || tags.length >= 8) return; set('tags', [...tags, t].join(',')); };
    const wc = words(f.body);
    const slugAuto = f.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
    const trashed = prevState === 'trash';

    async function save(forceState?: string) {
        setBusy(true); setErrs({}); setTop('');
        const state = forceState || f.state;
        const body: any = { ...f, state, reg_limit: f.reg_limit, published_at: state === 'scheduled' ? f.published_at : state === 'published' && prevState === 'published' ? f.published_at : '' };
        try {
            const r: any = await api(`${NH}/posts${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body });
            const nid: number = id || r?.id;
            toast.ok(state === 'draft' ? 'Đã lưu nháp.' : state === 'scheduled' ? 'Đã hẹn giờ đăng bài.' : id ? 'Đã lưu bài viết.' : 'Đã đăng bài.');
            if (notify && state === 'published' && f.audience === 'public' && nid) {
                try { await api(`${NH}/posts/${nid}/notify`, { method: 'POST', body: { audience: aud } }); toast.ok('Đã đăng bài và gửi thông báo.'); setNotify(false); } catch (e: any) { toast.fail('Đã lưu bài nhưng chưa gửi được thông báo: ' + e.message); }
            }
            setOrig(JSON.stringify({ ...f, state })); setF((x) => ({ ...x, state }));
            if (!id && nid) router.replace(`${BASE}/soan-bai?id=${nid}`); else load();
        } catch (e: any) { setErrs(e.errors || {}); setTop(e.message); window.scrollTo({ top: 0, behavior: 'smooth' }); } finally { setBusy(false); }
    }
    async function openRevs() { setRevs([]); try { const r = await api<any>(`${NH}/posts/${id}/revisions`); setRevs(r.items); } catch (e: any) { toast.fail(e.message); setRevs(null); } }
    async function revert(rid: number) {
        if (dirty && !confirm('Bạn đang có chỉnh sửa chưa lưu. Khôi phục phiên bản cũ sẽ ghi đè phần đó. Tiếp tục?')) return;
        try { await api(`${NH}/posts/${id}/revisions/${rid}/restore`, { method: 'POST', body: {} }); toast.ok('Đã khôi phục phiên bản cũ.'); setRevs(null); load(); } catch (e: any) { toast.fail(e.message); }
    }
    function wrapSel(a: string, b = a) {
        const el = bodyRef.current; if (!el) return;
        const { selectionStart: s, selectionEnd: e, value } = el;
        set('body', value.slice(0, s) + a + value.slice(s, e) + b + value.slice(e));
        setTimeout(() => { el.focus(); el.setSelectionRange(s + a.length, e + a.length); }, 0);
    }

    if (loading) return <div className="wm-card"><Empty>Đang tải bài viết…</Empty></div>;
    const isEvent = f.kind === 'event';
    const pri = f.state === 'draft' ? 'Lưu nháp' : f.state === 'scheduled' ? 'Hẹn giờ đăng' : id && prevState === 'published' ? 'Lưu thay đổi' : 'Đăng bài';

    return (
        <>
            {toast.node}
            <p style={{ margin: '0 0 12px', color: 'var(--wm-mut)' }}><Link href={`${BASE}/bai-viet`} style={{ color: 'var(--wm-pri)' }}>← Danh sách bài viết</Link> · <b style={{ color: 'var(--wm-ink)' }}>{id ? 'Chỉnh sửa bài' : isEvent ? 'Tạo sự kiện mới' : 'Soạn tin mới'}</b> {id ? <StatePill s={prevState} /> : null} {dirty && <span className="tt-pill dr">Chưa lưu</span>}</p>
            {trashed && <p className="wm-state err" style={{ borderRadius: 12, marginBottom: 12 }}>Bài này đang ở thùng rác. Hãy khôi phục ở trang Bài viết trước khi chỉnh sửa.</p>}
            {top && <p className="wm-state err" style={{ padding: 12, borderRadius: 12, marginBottom: 12 }}>{top}</p>}
            <div className="tt-edit">
                <div>
                    <section className="tt-card">
                        <input className="tt-title-in" placeholder={isEvent ? 'Nhập tên sự kiện (bỏ trống sẽ lấy từ phần tóm tắt)…' : 'Nhập tiêu đề bài viết (bỏ trống sẽ lấy từ phần tóm tắt)…'} maxLength={200} value={f.title} onChange={(e) => set('title', e.target.value)} aria-label="Tiêu đề" aria-invalid={!!errs.title} />
                        {errs.title && <small className="er" style={{ color: 'var(--wm-err)' }}>{errs.title}</small>}
                        <div className="tt-seg" style={{ margin: '4px 0 14px' }} role="tablist"><button className={tab === 'edit' ? 'on' : ''} onClick={() => setTab('edit')}>✏️ Soạn thảo</button><button className={tab === 'preview' ? 'on' : ''} onClick={() => setTab('preview')}>👁 Xem trước</button></div>
                        {tab === 'edit' ? <>
                            <Field label="Tóm tắt" req err={errs.summary} hint="Hiện ở danh sách tin và thông báo, 1 đến 2 câu."><textarea className="wm-ta" style={{ minHeight: 76 }} maxLength={400} value={f.summary} onChange={(e) => set('summary', e.target.value)} /><Counter n={f.summary.length} max={400} min={10} /></Field>
                            <Field label="Nội dung" req err={errs.body} hint="Mỗi đoạn văn cách nhau một dòng trống.">
                                <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
                                    <button type="button" className="wm-btn ghost sm" onClick={() => wrapSel('\n\n')} title="Thêm đoạn mới">¶ Đoạn mới</button>
                                    <button type="button" className="wm-btn ghost sm" onClick={() => wrapSel('“', '”')}>“ ” Trích dẫn</button>
                                    <button type="button" className="wm-btn ghost sm" onClick={() => wrapSel('• ', '')}>• Gạch đầu dòng</button>
                                </div>
                                <textarea ref={bodyRef} className="wm-ta" style={{ minHeight: 320, fontSize: 15.5 }} value={f.body} onChange={(e) => set('body', e.target.value)} />
                                <div className="tt-count"><span>{wc} từ · khoảng {Math.max(1, Math.round(wc / 200))} phút đọc · {paras(f.body).length} đoạn</span></div>
                            </Field>
                        </> : (
                            <article className="tt-pv">
                                <Thumb row={f} big />
                                <span className="tt-pill ok">{f.category}</span>
                                <h1>{f.title || 'Tiêu đề bài viết'}</h1>
                                <div className="m"><span>{f.author || 'Văn phòng nhà trường'}</span><span>{f.published_at ? dmy(f.published_at) : dmy(new Date().toISOString())}</span>{isEvent && f.event_date && <span>📅 {dmy(f.event_date)}{f.event_place ? ` · ${f.event_place}` : ''}</span>}</div>
                                <p className="lead">{f.summary || 'Tóm tắt của bài viết sẽ hiện ở đây.'}</p>
                                {paras(f.body).map((p, i) => <p key={i}>{p}</p>)}
                                {tags.length > 0 && <div className="tt-chips">{tags.map((t) => <span className="tt-chip" key={t} style={{ paddingRight: 12 }}>#{t}</span>)}</div>}
                            </article>
                        )}
                    </section>

                    {isEvent && (
                        <section className="tt-card" style={{ marginTop: 18 }}>
                            <h3 style={{ marginBottom: 12 }}>Thông tin sự kiện</h3>
                            <div className="wm-row2">
                                <Field label="Ngày diễn ra" req err={errs.event_date}><input className="wm-in" type="date" value={f.event_date} onChange={(e) => set('event_date', e.target.value)} /></Field>
                                <Field label="Địa điểm" err={errs.event_place}><input className="wm-in" maxLength={120} value={f.event_place} onChange={(e) => set('event_place', e.target.value)} placeholder="Sân trường, hội trường A…" /></Field>
                            </div>
                            <label className="wm-chk"><input type="checkbox" checked={f.reg_open} onChange={(e) => set('reg_open', e.target.checked)} />Quản lý danh sách đăng ký / tham dự cho sự kiện này</label>
                            {f.reg_open && <Field label="Số chỗ tối đa" err={errs.reg_limit} hint="Để trống nếu không giới hạn. Hệ thống chặn thêm khi hết chỗ."><input className="wm-in" type="number" min={1} max={5000} value={f.reg_limit} onChange={(e) => set('reg_limit', e.target.value)} style={{ maxWidth: 200 }} /></Field>}
                            {id && f.reg_open && <p style={{ marginTop: 8 }}><Link className="wm-btn ghost sm" href={`${BASE}/su-kien?open=${id}`}>👥 Mở danh sách đăng ký ({meta?.regs ?? 0})</Link></p>}
                        </section>
                    )}

                    <section className="tt-card" style={{ marginTop: 18 }}>
                        <h3 style={{ marginBottom: 12 }}>Tối ưu hiển thị trên Google</h3>
                        <Field label="Đường dẫn bài viết" err={errs.slug} hint={id ? 'Đổi đường dẫn sẽ làm link cũ của bài này không mở được nữa. Gõ chữ có dấu cũng được, hệ thống tự chuyển.' : 'Để trống để hệ thống tự tạo từ tiêu đề. Gõ chữ có dấu cũng được, hệ thống tự chuyển.'}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ color: 'var(--wm-mut)' }}>/tin-tuc/</span><input className="wm-in" value={f.slug} placeholder={slugAuto || 'tieu-de-bai-viet'} onChange={(e) => set('slug', toSlug(e.target.value))} onBlur={() => set('slug', f.slug.replace(/-+$/, ''))} /></div>
                        </Field>
                        <Field label="Mô tả cho công cụ tìm kiếm" err={errs.seo_desc} hint="Để trống thì dùng phần tóm tắt."><textarea className="wm-ta" style={{ minHeight: 60 }} maxLength={200} value={f.seo_desc} onChange={(e) => set('seo_desc', e.target.value)} /><Counter n={f.seo_desc.length} max={200} /></Field>
                        <div className="tt-seo" aria-label="Xem trước kết quả tìm kiếm"><div className="u">truongthpt.edu.vn › tin-tuc › {f.slug || slugAuto || '…'}</div><div className="t">{f.title || 'Tiêu đề bài viết'}</div><div className="d">{(f.seo_desc || f.summary || 'Mô tả bài viết.').slice(0, 160)}</div></div>
                    </section>
                </div>

                <aside className="side">
                    <section className="tt-card">
                        <h3>Đăng bài</h3>
                        <div className="tt-radio" role="radiogroup">
                            {([['published', 'Đăng ngay', 'Hiện trên website ngay khi lưu'], ['scheduled', 'Hẹn giờ', 'Tự lên website đúng thời điểm chọn'], ['draft', 'Bản nháp', 'Chỉ nhân viên thấy, chưa công khai']] as const).map(([k, t, s]) => (
                                <label key={k} className={f.state === k ? 'on' : ''}><input type="radio" name="st" checked={f.state === k} onChange={() => { set('state', k); if (k === 'scheduled' && !f.published_at) set('published_at', nowInput(60)); }} /><span><b>{t}</b><small>{s}</small></span></label>
                            ))}
                        </div>
                        {f.state === 'scheduled' && <Field label="Thời điểm đăng" err={errs.published_at}><input className="wm-in" type="datetime-local" min={nowInput(1)} value={f.published_at} onChange={(e) => set('published_at', e.target.value)} /></Field>}
                        {f.state === 'published' && prevState === 'published' && <Field label="Ngày đăng hiển thị" err={errs.published_at}><input className="wm-in" type="datetime-local" value={f.published_at} onChange={(e) => set('published_at', e.target.value)} /></Field>}
                        <label className="wm-chk"><input type="checkbox" checked={f.is_featured} onChange={(e) => set('is_featured', e.target.checked)} />⭐ Đặt làm tin nổi bật</label>
                        <Field label="Hiển thị cho"><select className="wm-sel" value={f.audience} onChange={(e) => set('audience', e.target.value)}><option value="public">Công khai trên website</option><option value="internal">Chỉ nội bộ (không lên website)</option></select></Field>
                        {f.state === 'published' && f.audience === 'public' && (
                            <div style={{ background: '#f1f9ff', borderRadius: 12, padding: 10 }}>
                                <label className="wm-chk" style={{ margin: 0 }}><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />🔔 Gửi thông báo khi đăng</label>
                                {notify && <select className="wm-sel" style={{ marginTop: 8 }} value={aud} onChange={(e) => setAud(e.target.value)} aria-label="Đối tượng nhận"><option value="student">Học sinh</option><option value="teacher">Giáo viên</option><option value="all">Toàn trường</option></select>}
                            </div>
                        )}
                        <div style={{ display: 'grid', gap: 8, marginTop: 14 }}>
                            <button className="wm-btn" disabled={busy || trashed} onClick={() => save()}>{busy ? 'Đang lưu…' : pri}</button>
                            {f.state !== 'draft' && <button className="wm-btn ghost" disabled={busy || trashed} onClick={() => save('draft')}>Lưu nháp (không đăng)</button>}
                            {id > 0 && <button className="wm-btn ghost" onClick={openRevs}>🕘 Lịch sử chỉnh sửa</button>}
                        </div>
                        {meta && <p className="wm-sub" style={{ marginTop: 10 }}>Tạo bởi {meta.created_by || '—'} · Sửa lần cuối {ago(meta.updated_at)}{meta.updated_by ? ` bởi ${meta.updated_by}` : ''} · {meta.views} lượt xem</p>}
                    </section>

                    <section className="tt-card">
                        <h3>Phân loại</h3>
                        <Field label="Loại bài" err={errs.kind}><select className="wm-sel" value={f.kind} onChange={(e) => { set('kind', e.target.value); if (e.target.value === 'event' && f.category === 'Thông báo') set('category', 'Sự kiện'); }}><option value="news">Tin tức</option><option value="event">Sự kiện</option></select></Field>
                        <Field label="Chuyên mục" req err={errs.category}><select className="wm-sel" value={f.category} onChange={(e) => set('category', e.target.value)}>{Array.from(new Set([...cats, f.category])).map((c) => <option key={c}>{c}</option>)}</select></Field>
                        <Field label="Thẻ" err={errs.tags} hint="Nhấn Enter hoặc dấu phẩy để thêm, tối đa 8 thẻ.">
                            {tags.length > 0 && <div className="tt-chips">{tags.map((t) => <span className="tt-chip" key={t}>#{t}<button type="button" aria-label={`Xóa thẻ ${t}`} onClick={() => set('tags', tags.filter((x) => x !== t).join(','))}>×</button></span>)}</div>}
                            <input className="wm-in" value={tagIn} placeholder="vd: khai giảng" onChange={(e) => { if (e.target.value.includes(',')) { addTag(e.target.value); setTagIn(''); } else setTagIn(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(tagIn); setTagIn(''); } }} onBlur={() => { addTag(tagIn); setTagIn(''); }} />
                        </Field>
                        <Field label="Tác giả" err={errs.author}><input className="wm-in" maxLength={80} value={f.author} onChange={(e) => set('author', e.target.value)} /></Field>
                    </section>

                    <section className="tt-card">
                        <h3>Ảnh bìa</h3>
                        <Thumb row={f} big />
                        <Field label="Đường dẫn ảnh" err={errs.cover} hint="Bỏ ảnh vào frontend/public/images/ rồi gõ đường dẫn, ví dụ /images/tin-hop-phu-huynh.jpg."><input className="wm-in" value={f.cover} onChange={(e) => set('cover', e.target.value)} placeholder="/images/ten-anh.jpg" /></Field>
                        <Field label="Màu nền khi chưa có ảnh"><div className="tt-tones">{['a', 'b', 'c', 'd'].map((t) => <button type="button" key={t} className={`tt-tone-${t} ${f.tone === t ? 'on' : ''}`} onClick={() => set('tone', t)} aria-label={`Màu ${t}`} />)}</div></Field>
                    </section>
                </aside>
            </div>

            {revs && (
                <Modal title="Lịch sử chỉnh sửa" onClose={() => setRevs(null)}>
                    {revs.length === 0 ? <Empty>Chưa có phiên bản cũ nào. Mỗi lần bạn sửa tiêu đề, tóm tắt hoặc nội dung, bản trước đó sẽ được lưu lại (tối đa 20).</Empty> : revs.map((v) => (
                        <div className="tt-log" key={v.id}><div style={{ flex: 1, minWidth: 0 }}><b>{v.title}</b><div style={{ color: 'var(--wm-mut)', fontSize: 13 }}>{v.actor} · {ago(v.created_at)} · {words(v.body)} từ</div><div style={{ color: 'var(--wm-mut)', fontSize: 13.5, marginTop: 4, maxHeight: 40, overflow: 'hidden' }}>{v.summary}</div></div><button className="wm-btn ghost sm" onClick={() => revert(v.id)}>Khôi phục</button></div>
                    ))}
                </Modal>
            )}
        </>
    );
}

export default function SoanBaiPage() { return <Suspense fallback={<div className="wm-card"><Empty>Đang tải…</Empty></div>}><Editor /></Suspense>; }