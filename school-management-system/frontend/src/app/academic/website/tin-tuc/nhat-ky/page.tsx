'use client';
import Link from 'next/link';
import { useState } from 'react';
import { qs } from '@/app/academic/_lib/api';
import { Pager, useDebounced, useList } from '@/app/academic/website/_wm';
import { BASE, NH, Empty, actLabel, ago } from '../_tt';

/** Nhật ký thao tác: ai làm gì, lúc nào (bảng sm_news_logs). */
export default function NhatKyPage() {
    const [action, setAction] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const dq = useDebounced(q);
    const list = useList<any>(`${NH}/logs${qs({ action, q: dq, page })}`);
    const d = list.data;
    return (
        <section className="wm-card">
            <div className="tt-bar2">
                <input className="wm-in" placeholder="Tìm theo tiêu đề, người thao tác, nội dung…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Tìm trong nhật ký" />
                <select className="wm-sel" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Loại thao tác"><option value="">Mọi thao tác</option>{(d?.actions ?? []).map((a: string) => <option key={a} value={a}>{actLabel(a)}</option>)}</select>
            </div>
            {list.err ? <div className="wm-state err">{list.err} <button className="wm-btn sm" onClick={list.reload}>Thử lại</button></div>
                : list.loading && !d ? <Empty>Đang tải…</Empty>
                    : !d?.items.length ? <Empty>Chưa có thao tác nào được ghi lại.</Empty> : (
                        <div className="wm-tw"><table className="wm-table"><thead><tr><th>Thời gian</th><th>Thao tác</th><th>Bài viết</th><th>Chi tiết</th><th>Người thực hiện</th></tr></thead><tbody>
                        {d.items.map((l: any) => (
                            <tr key={l.id}>
                                <td>{l.created_at.slice(8, 10)}/{l.created_at.slice(5, 7)}/{l.created_at.slice(0, 4)} {l.created_at.slice(11, 16)}<span className="wm-sub">{ago(l.created_at)}</span></td>
                                <td><b>{actLabel(l.action)}</b></td>
                                <td>{l.title ? (l.news_id && !['purge'].includes(l.action) ? <Link href={`${BASE}/soan-bai?id=${l.news_id}`}>{l.title}</Link> : l.title) : '—'}</td>
                                <td>{l.detail || '—'}</td>
                                <td>{l.actor}</td>
                            </tr>
                        ))}</tbody></table></div>
                    )}
            {d && <Pager page={d.page} pages={d.pages} total={d.total} unit="dòng" onChange={setPage} />}
        </section>
    );
}