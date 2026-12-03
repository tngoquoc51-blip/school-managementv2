'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api, qs } from '@/app/academic/_lib/api';
import { Field, Modal, Pager, useDebounced, useList, useToast } from '@/app/academic/website/_wm';
import { BASE, NH, Empty, StatePill, Thumb, ago, dmy, nowInput } from '../_tt';

const TABS: [string, string][] = [['', 'Tất cả'], ['published', 'Đang hiển thị'], ['scheduled', 'Hẹn giờ'], ['draft', 'Bản nháp'], ['trash', 'Thùng rác']];
const TAB_KEY: Record<string, string> = { '': 'all', published: 'published', scheduled: 'scheduled', draft: 'draft', trash: 'trash' };

function Posts() {
    const sp = useSearchParams();
    const router = useRouter();
    const [state, setState] = useState(sp.get('state') || '');
    const [kind, setKind] = useState('');
    const [cat, setCat] = useState('');
    const [sort, setSort] = useState('new');
    const [feat, setFeat] = useState(false);
    const [view, setView] = useState<'table' | 'grid'>('table');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const dq = useDebounced(q);
    const [sel, setSel] = useState<number[]>([]);
    const [sched, setSched] = useState<any | null>(null);
    const [schedAt, setSchedAt] = useState('');
    const [noti, setNoti] = useState<any | null>(null);
    const [aud, setAud] = useState('student');
    const [urgent, setUrgent] = useState(false);
    const [cls, setCls] = useState('');
    const [classes, setClasses] = useState<any[]>([]);
    const [busy, setBusy] = useState(false);
    const [fe, setFe] = useState('');
    const toast = useToast();
    const list = useList<any>(`${NH}/posts${qs({ state, kind, category: cat, sort, featured: feat ? '1' : '', q: dq, page })}`);
    const d = list.data;
    const items: any[] = d?.items ?? [];
    useEffect(() => { setSel([]); }, [state, kind, cat, sort, feat, dq, page]);
    useEffect(() => { router.replace(`${BASE}/bai-viet${state ? `?state=${state}` : ''}`, { scroll: false }); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
    const allOn = items.length > 0 && items.every((x) => sel.includes(x.id));
    const toggleAll = () => setSel(allOn ? [] : items.map((x) => x.id));
    const tog = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    const inTrash = state === 'trash';

    async function run(p: Promise<any>, ok?: string) {
        try { const r: any = await p; toast.ok(ok || r?.message || 'Đã cập nhật.'); list.reload(); setSel([]); return true; }
        catch (e: any) { toast.fail(e.message); return false; }
    }
    const post = (path: string, body?: any) => api(`${NH}/${path}`, { method: 'POST', body: body ?? {} });
    const bulk = (action: string, ask?: string) => { if (ask && !confirm(ask)) return; run(post('posts/bulk', { ids: sel, action }), undefined); };
    const one = (id: number, path: string, ok?: string) => run(post(`posts/${id}/${path}`), ok);
    const trash = (r: any) => confirm(`Chuyển bài “${r.title}” vào thùng rác? Bài sẽ biến mất khỏi website, bạn vẫn khôi phục được.`) && run(api(`${NH}/posts/${r.id}`, { method: 'DELETE' }));
    const purge = (r: any) => confirm(`Xóa vĩnh viễn “${r.title}”? Không thể khôi phục.`) && run(api(`${NH}/posts/${r.id}/purge`, { method: 'DELETE' }));
    async function doSched() {
        if (!sched) return; setBusy(true); setFe('');
        try { await post(`posts/${sched.id}/state`, { to: 'schedule', published_at: schedAt }); toast.ok('Đã hẹn giờ đăng bài.'); setSched(null); list.reload(); }
        catch (e: any) { setFe(e.errors?.published_at || e.message); } finally { setBusy(false); }
    }
    async function doNotify() {
        if (!noti) return; setBusy(true);
        try { const r: any = await post(`posts/${noti.id}/notify`, { audience: aud, urgent, class_id: aud === 'teacher' ? undefined : cls ? Number(cls) : undefined }); toast.ok(r?.message || 'Đã gửi thông báo.'); setNoti(null); list.reload(); }
        catch (e: any) { toast.fail(e.message); } finally { setBusy(false); }
    }
    const closeMenu = (e: React.MouseEvent) => (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
    const cats: string[] = d?.categories ?? [];

    const Menu = ({ r }: { r: any }) => (
        <details className="tt-menu"><summary aria-label="Thao tác khác">⋯</summary>
            <div onClick={closeMenu}>
                {inTrash ? <>
                    <button onClick={() => one(r.id, 'restore')}>↩ Khôi phục (về nháp)</button><hr />
                    <button className="d" onClick={() => purge(r)}>Xóa vĩnh viễn</button>
                </> : <>
                    <Link href={`${BASE}/soan-bai?id=${r.id}`}>✏️ Sửa nội dung</Link>
                    {r.state === 'published' && <a href={`/tin-tuc/${r.slug}`} target="_blank" rel="noopener noreferrer">↗ Xem trên website</a>}
                    {r.state === 'draft' ? <button onClick={() => run(post(`posts/${r.id}/state`, { to: 'publish' }))}>🚀 Đăng ngay</button>
                        : <button onClick={() => run(post(`posts/${r.id}/state`, { to: 'draft' }))}>🙈 Ẩn (về nháp)</button>}
                    <button onClick={() => { setSched(r); setSchedAt(nowInput(60)); setFe(''); }}>⏰ Hẹn giờ đăng</button>
                    <button onClick={() => one(r.id, 'feature')}>{r.is_featured ? '☆ Bỏ nổi bật' : '⭐ Đặt nổi bật'}</button>
                    <button onClick={() => { setNoti(r); setAud('student'); setUrgent(false); setCls(''); api<any>(`${NH}/lookup`).then((x) => setClasses(x.classes || [])).catch(() => {}); }}>🔔 Gửi thông báo</button>
                    {r.kind === 'event' && <Link href={`${BASE}/su-kien?open=${r.id}`}>👥 Danh sách đăng ký</Link>}
                    <button onClick={() => one(r.id, 'duplicate')}>⧉ Nhân bản</button><hr />
                    <button className="d" onClick={() => trash(r)}>🗑 Chuyển thùng rác</button>
                </>}
            </div>
        </details>
    );

    const Meta = ({ r }: { r: any }) => (
        <>
            <span className="wm-sub">{r.category}{r.tags ? ` · ${r.tags.split(',').map((t: string) => '#' + t).join(' ')}` : ''}</span>
            <span className="wm-sub">/tin-tuc/{r.slug}</span>
        </>
    );

    const rows = items;
    return (
        <>
            {toast.node}
            <div className="tt-states" role="tablist">
                {TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={state === k} className={state === k ? 'on' : ''} onClick={() => { setState(k); setPage(1); }}>{t}<b>{d?.tabs?.[TAB_KEY[k]] ?? '…'}</b></button>)}
            </div>
            <section className="wm-card">
                <div className="tt-bar2">
                    <input className="wm-in" placeholder="Tìm theo tiêu đề, tóm tắt hoặc thẻ…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Tìm bài viết" />
                    <select className="wm-sel" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} aria-label="Loại bài"><option value="">Tin & sự kiện</option><option value="news">Chỉ tin tức</option><option value="event">Chỉ sự kiện</option></select>
                    <select className="wm-sel" value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }} aria-label="Chuyên mục"><option value="">Mọi chuyên mục</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
                    <select className="wm-sel" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sắp xếp"><option value="new">Mới đăng nhất</option><option value="old">Cũ nhất</option><option value="views">Nhiều lượt xem</option><option value="updated">Mới chỉnh sửa</option><option value="title">Tiêu đề A → Z</option></select>
                    <button className={`wm-btn ghost sm ${feat ? 'on' : ''}`} style={feat ? { background: '#fff7d6' } : undefined} onClick={() => { setFeat(!feat); setPage(1); }}>⭐ Nổi bật</button>
                    <div className="tt-seg" role="group" aria-label="Kiểu hiển thị"><button className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}>Bảng</button><button className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')}>Thẻ</button></div>
                </div>
                {sel.length > 0 && (
                    <div className="tt-bulk" role="toolbar" aria-label="Thao tác hàng loạt">
                        <b>Đã chọn {sel.length} bài</b>
                        {inTrash ? <><button onClick={() => bulk('restore')}>↩ Khôi phục</button><button className="d" onClick={() => bulk('purge', `Xóa vĩnh viễn ${sel.length} bài? Không thể khôi phục.`)}>Xóa vĩnh viễn</button></>
                            : <><button onClick={() => bulk('publish')}>🚀 Đăng</button><button onClick={() => bulk('draft')}>🙈 Ẩn</button><button onClick={() => bulk('feature')}>⭐ Nổi bật</button><button onClick={() => bulk('unfeature')}>Bỏ nổi bật</button><button className="d" onClick={() => bulk('trash', `Chuyển ${sel.length} bài vào thùng rác?`)}>🗑 Thùng rác</button></>}
                        <button onClick={() => setSel([])} style={{ marginLeft: 'auto' }}>Bỏ chọn</button>
                    </div>
                )}
                {list.err ? <div className="wm-state err">{list.err} <button className="wm-btn sm" onClick={list.reload}>Thử lại</button></div>
                    : list.loading && !d ? <Empty>Đang tải…</Empty>
                        : !rows.length ? <Empty>{inTrash ? 'Thùng rác trống.' : q || kind || cat || feat ? 'Không có bài nào khớp bộ lọc.' : <>Chưa có bài viết nào. <Link href={`${BASE}/soan-bai`} className="wm-btn sm">Soạn bài đầu tiên</Link></>}</Empty>
                            : view === 'table' ? (
                                <div className="wm-tw"><table className="wm-table"><thead><tr>
                                    <th style={{ width: 36 }}><input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="Chọn tất cả" /></th>
                                    <th>Bài viết</th><th>Trạng thái</th><th>Ngày đăng</th><th>Lượt xem</th><th>Đăng ký</th><th /></tr></thead><tbody>
                                {rows.map((r) => (
                                    <tr key={r.id}>
                                        <td><input type="checkbox" checked={sel.includes(r.id)} onChange={() => tog(r.id)} aria-label={`Chọn ${r.title}`} /></td>
                                        <td><div className="tt-th"><Thumb row={r} /><div>
                                            <div className="tt-ttl">{inTrash ? r.title : <Link href={`${BASE}/soan-bai?id=${r.id}`}>{r.title}</Link>}</div>
                                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '3px 0' }}>
                                                {r.kind === 'event' && <span className="tt-pill ev">Sự kiện {dmy(r.event_date)}</span>}
                                                {r.is_featured ? <span className="tt-pill star">⭐ Nổi bật</span> : null}
                                                {r.audience === 'internal' ? <span className="tt-pill int">Nội bộ</span> : null}
                                                {r.notified_at ? <span className="tt-pill int">Đã gửi thông báo</span> : null}
                                            </div><Meta r={r} /></div></div></td>
                                        <td><StatePill s={r.state} /></td>
                                        <td>{dmy(r.published_at)}<span className="wm-sub">{r.published_at.slice(11, 16)} · {r.author || '—'}</span></td>
                                        <td>{Number(r.views).toLocaleString('vi-VN')}</td>
                                        <td>{r.kind === 'event' ? (r.reg_open ? <Link href={`${BASE}/su-kien?open=${r.id}`}><b>{r.regs}</b>{r.reg_limit ? ` / ${r.reg_limit}` : ''}</Link> : <span className="wm-sub">Chưa mở</span>) : <span className="wm-sub">—</span>}</td>
                                        <td className="n">{inTrash ? null : <Link className="wm-btn sm" href={`${BASE}/soan-bai?id=${r.id}`}>Sửa</Link>} <Menu r={r} /></td>
                                    </tr>
                                ))}</tbody></table></div>
                            ) : (
                                <div className="tt-cards">{rows.map((r) => (
                                    <article className="tt-post" key={r.id}>
                                        <div style={{ position: 'relative' }}><Thumb row={r} big /><span style={{ position: 'absolute', left: 10, top: 10 }}><StatePill s={r.state} /></span>
                                            <input className="sel" style={{ position: 'absolute', right: 12, top: 12 }} type="checkbox" checked={sel.includes(r.id)} onChange={() => tog(r.id)} aria-label={`Chọn ${r.title}`} /></div>
                                        <div className="bd"><div className="tt-ttl">{r.title}</div><small>{r.category} · {dmy(r.published_at)} · {r.views} lượt xem</small>
                                            <p style={{ color: 'var(--wm-mut)', fontSize: 13.5, lineHeight: 1.5 }}>{r.summary}</p>
                                            <div style={{ display: 'flex', gap: 6, marginTop: 'auto', alignItems: 'center' }}>{!inTrash && <Link className="wm-btn sm" href={`${BASE}/soan-bai?id=${r.id}`}>Sửa</Link>}<Menu r={r} /><small style={{ marginLeft: 'auto' }}>{ago(r.updated_at)}</small></div></div>
                                    </article>
                                ))}</div>
                            )}
                {d && <Pager page={d.page} pages={d.pages} total={d.total} unit="bài" onChange={setPage} />}
            </section>

            {sched && (
                <Modal title="Hẹn giờ đăng bài" onClose={() => setSched(null)} foot={<><button className="wm-btn ghost" onClick={() => setSched(null)}>Hủy</button><button className="wm-btn" disabled={busy} onClick={doSched}>{busy ? 'Đang lưu…' : 'Hẹn giờ'}</button></>}>
                    <p style={{ marginBottom: 12 }}>Bài <b>{sched.title}</b> sẽ tự xuất hiện trên website vào đúng thời điểm bạn chọn.</p>
                    <Field label="Thời điểm đăng" req err={fe}><input className="wm-in" type="datetime-local" min={nowInput(1)} value={schedAt} onChange={(e) => setSchedAt(e.target.value)} /></Field>
                </Modal>
            )}
            {noti && (
                <Modal title="Gửi thông báo vào cổng thông tin" onClose={() => setNoti(null)} foot={<><button className="wm-btn ghost" onClick={() => setNoti(null)}>Hủy</button><button className="wm-btn" disabled={busy} onClick={doNotify}>{busy ? 'Đang gửi…' : 'Gửi thông báo'}</button></>}>
                    <p style={{ marginBottom: 12 }}>Tạo một thông báo kèm tóm tắt và đường dẫn tới bài <b>{noti.title}</b>.</p>
                    <Field label="Gửi tới" hint="Học sinh nhận ở Cổng học sinh › Thông báo. Giáo viên nhận ở Hộp thư của Cổng giáo viên."><select className="wm-sel" value={aud} onChange={(e) => setAud(e.target.value)}><option value="student">Học sinh</option><option value="teacher">Giáo viên</option><option value="all">Học sinh và giáo viên (toàn trường)</option></select></Field>
                    {aud !== 'teacher' && <Field label="Phạm vi học sinh"><select className="wm-sel" value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Tất cả các lớp</option>{classes.map((c) => <option key={c.id} value={c.id}>Lớp {c.name} ({c.students} học sinh)</option>)}</select></Field>}
                    <label className="wm-chk"><input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />Đánh dấu quan trọng</label>
                    {noti.notified_at && <p className="wm-sub" style={{ marginTop: 10 }}>Lần gửi gần nhất: {ago(noti.notified_at)}.</p>}
                </Modal>
            )}
        </>
    );
}

export default function PostsPage() { return <Suspense fallback={<Empty>Đang tải…</Empty>}><Posts /></Suspense>; }