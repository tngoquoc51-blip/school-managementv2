'use client';
import { useEffect, useState } from 'react';
import { api } from '@/app/academic/_lib/api';
import { Field, useToast } from '@/app/academic/website/_wm';
import { NH, Empty } from '../_tt';

/** Cài đặt chung: danh sách chuyên mục, tác giả mặc định, số bài mỗi trang, gửi thông báo mặc định. */
export default function CaiDatPage() {
    const toast = useToast();
    const [cats, setCats] = useState<string[]>([]);
    const [author, setAuthor] = useState('');
    const [notify, setNotify] = useState(false);
    const [per, setPer] = useState('15');
    const [nc, setNc] = useState('');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [errs, setErrs] = useState<Record<string, string>>({});

    useEffect(() => {
        api<any>(`${NH}/settings`).then((s) => { setCats(s.categories); setAuthor(s.author_default || ''); setNotify(!!s.notify_default); setPer(String(s.per_page)); }).catch((e) => toast.fail(e.message)).finally(() => setLoading(false));
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const add = () => { const v = nc.trim(); if (v && !cats.includes(v)) setCats([...cats, v]); setNc(''); };
    const move = (i: number, d: number) => { const n = [...cats]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; setCats(n); };
    async function save() {
        setBusy(true); setErrs({});
        try { await api(`${NH}/settings`, { method: 'PUT', body: { categories: cats, author_default: author, notify_default: notify, per_page: Number(per) } }); toast.ok('Đã lưu cài đặt.'); }
        catch (e: any) { setErrs(e.errors || {}); toast.fail(e.message); } finally { setBusy(false); }
    }
    if (loading) return <div className="wm-card"><Empty>Đang tải…</Empty></div>;
    return (
        <>
            {toast.node}
            <div className="tt-grid">
                <section className="tt-card">
                    <h2>Chuyên mục bài viết</h2>
                    <p style={{ color: 'var(--wm-mut)', marginBottom: 12 }}>Các chuyên mục này xuất hiện trong ô chọn khi soạn bài và ở bộ lọc. Bài đã đăng với chuyên mục cũ vẫn giữ nguyên.</p>
                    {errs.categories && <p className="wm-state err" style={{ padding: 8, borderRadius: 10, marginBottom: 8 }}>{errs.categories}</p>}
                    <ul className="tt-list">{cats.map((c, i) => (
                        <li key={c}><b>{c}</b><span style={{ display: 'flex', gap: 6 }}>
                            <button className="wm-btn ghost sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Đưa ${c} lên`}>↑</button>
                            <button className="wm-btn ghost sm" onClick={() => move(i, 1)} disabled={i === cats.length - 1} aria-label={`Đưa ${c} xuống`}>↓</button>
                            <button className="wm-btn danger sm" onClick={() => cats.length > 2 ? setCats(cats.filter((x) => x !== c)) : toast.fail('Cần giữ lại ít nhất 2 chuyên mục.')} aria-label={`Xóa ${c}`}>Xóa</button></span></li>
                    ))}</ul>
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}><input className="wm-in" placeholder="Tên chuyên mục mới…" maxLength={40} value={nc} onChange={(e) => setNc(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><button className="wm-btn" onClick={add}>Thêm</button></div>
                </section>
                <section className="tt-card">
                    <h2>Mặc định khi soạn bài</h2>
                    <Field label="Tên tác giả mặc định" err={errs.author_default}><input className="wm-in" maxLength={80} value={author} onChange={(e) => setAuthor(e.target.value)} /></Field>
                    <Field label="Số bài mỗi trang ở danh sách" err={errs.per_page}><input className="wm-in" type="number" min={5} max={50} value={per} onChange={(e) => setPer(e.target.value)} style={{ maxWidth: 140 }} /></Field>
                    <label className="wm-chk"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />Tự bật “Gửi thông báo khi đăng” cho bài mới</label>
                    <div style={{ marginTop: 16 }}><button className="wm-btn" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu cài đặt'}</button></div>
                </section>
            </div>
        </>
    );
}