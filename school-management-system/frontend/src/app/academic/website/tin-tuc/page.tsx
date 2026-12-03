'use client';
import Link from 'next/link';
import { useList } from '@/app/academic/website/_wm';
import { BASE, NH, ago, dmy, actLabel, Empty, Progress } from './_tt';

const MONTH = (m: string) => `T${Number(m.slice(5, 7))}/${m.slice(2, 4)}`;

/** Tổng quan: số liệu thật từ sm_news, việc cần xử lý, sự kiện sắp tới. */
export default function TinTucOverview() {
    const { data: d, err, loading, reload } = useList<any>(`${NH}/overview`);
    if (err) return <div className="wm-card"><div className="wm-state err">{err} <button className="wm-btn sm" onClick={reload}>Thử lại</button></div></div>;
    if (loading && !d) return <div className="wm-card"><Empty>Đang tải số liệu…</Empty></div>;
    if (!d) return null;
    const c = d.counts;
    const maxM = Math.max(1, ...d.by_month.map((x: any) => Number(x.posts)));
    const maxC = Math.max(1, ...d.by_category.map((x: any) => Number(x.posts)));
    const todo: { c: string; ic: string; t: string; s: string; href: string }[] = [];
    if (c.draft > 0) todo.push({ c: '#d97706', ic: String(c.draft), t: 'Bản nháp chưa đăng', s: d.drafts[0] ? `Gần nhất: ${d.drafts[0].title}` : '', href: `${BASE}/bai-viet?state=draft` });
    if (c.scheduled > 0) todo.push({ c: '#7c3aed', ic: String(c.scheduled), t: 'Bài đã hẹn giờ', s: d.scheduled[0] ? `Sắp đăng: ${dmy(d.scheduled[0].published_at)} ${d.scheduled[0].published_at.slice(11, 16)}` : '', href: `${BASE}/bai-viet?state=scheduled` });
    d.soon.forEach((e: any) => todo.push({ c: '#e11d48', ic: '!', t: `Sự kiện ${dmy(e.event_date)}: ${e.title}`, s: e.reg_open ? `${e.regs} học sinh đã đăng ký` : 'Chưa mở đăng ký, chưa có danh sách', href: `${BASE}/su-kien?open=${e.id}` }));
    if (c.trash > 0) todo.push({ c: '#64748b', ic: String(c.trash), t: 'Bài trong thùng rác', s: 'Khôi phục hoặc xóa vĩnh viễn', href: `${BASE}/bai-viet?state=trash` });

    return (
        <>
            <div className="tt-kpis">
                <Link className="tt-kpi" style={{ ['--c' as any]: '#059669' }} href={`${BASE}/bai-viet?state=published`}><span>Đang hiển thị</span><b>{c.published}</b><small>{c.featured} bài nổi bật</small></Link>
                <Link className="tt-kpi" style={{ ['--c' as any]: '#7c3aed' }} href={`${BASE}/bai-viet?state=scheduled`}><span>Hẹn giờ đăng</span><b>{c.scheduled}</b><small>Tự lên website đúng giờ</small></Link>
                <Link className="tt-kpi" style={{ ['--c' as any]: '#d97706' }} href={`${BASE}/bai-viet?state=draft`}><span>Bản nháp</span><b>{c.draft}</b><small>Chưa công khai</small></Link>
                <Link className="tt-kpi" style={{ ['--c' as any]: '#0284c7' }} href={`${BASE}/bai-viet`}><span>Tổng lượt xem</span><b>{Number(c.views).toLocaleString('vi-VN')}</b><small>{c.total} bài · {c.events} sự kiện</small></Link>
                <Link className="tt-kpi" style={{ ['--c' as any]: '#e11d48' }} href={`${BASE}/su-kien`}><span>Sự kiện sắp tới</span><b>{d.upcoming.length}</b><small>{d.upcoming[0] ? `Gần nhất ${dmy(d.upcoming[0].event_date)}` : 'Chưa có lịch'}</small></Link>
            </div>

            <div className="tt-grid">
                <div className="tt-col">
                    <section className="tt-card">
                        <h2>Bài đăng 6 tháng gần đây <Link href={`${BASE}/bai-viet`}>Quản lý bài viết →</Link></h2>
                        {d.by_month.length === 0 ? <Empty>Chưa có bài đã đăng.</Empty> : (
                            <div className="tt-chart" role="img" aria-label="Số bài đăng theo tháng">
                                {d.by_month.map((m: any) => <div className="tt-bar" key={m.m}><i style={{ height: `${(Number(m.posts) / maxM) * 100}%` }}><em>{m.posts}</em></i><span>{MONTH(m.m)}</span></div>)}
                            </div>
                        )}
                    </section>
                    <section className="tt-card">
                        <h2>Theo chuyên mục</h2>
                        {d.by_category.map((x: any) => (
                            <div className="tt-hb" key={x.category}><span>{x.category}</span><div><i style={{ width: `${(Number(x.posts) / maxC) * 100}%` }} /></div><b>{x.posts}</b></div>
                        ))}
                    </section>
                    <section className="tt-card">
                        <h2>Đọc nhiều nhất</h2>
                        {d.top.length === 0 ? <Empty>Chưa có dữ liệu.</Empty> : (
                            <ul className="tt-list">{d.top.map((x: any, i: number) => (
                                <li key={x.id}><div className="t"><b>{i + 1}. {x.title}</b><small>{x.category} · {dmy(x.published_at)}</small></div><span className="tt-pill ok">{x.views} lượt xem</span></li>
                            ))}</ul>
                        )}
                    </section>
                </div>

                <div className="tt-col">
                    <section className="tt-card">
                        <h2>Cần xử lý</h2>
                        {todo.length === 0 ? <Empty>Không có việc tồn đọng. 🎉</Empty> : todo.map((t, i) => (
                            <Link className="tt-todo" href={t.href} key={i} style={{ ['--c' as any]: t.c }}><i>{t.ic}</i><div><b>{t.t}</b><small>{t.s}</small></div></Link>
                        ))}
                    </section>
                    <section className="tt-card">
                        <h2>Sự kiện sắp tới <Link href={`${BASE}/su-kien`}>Lịch sự kiện →</Link></h2>
                        {d.upcoming.length === 0 ? <Empty>Chưa có sự kiện nào sắp diễn ra.</Empty> : (
                            <ul className="tt-list">{d.upcoming.map((e: any) => (
                                <li key={e.id}><div className="t" style={{ flex: 1 }}>
                                    <Link href={`${BASE}/su-kien?open=${e.id}`}><b>{e.title}</b></Link>
                                    <small>{dmy(e.event_date)}{e.event_place ? ` · ${e.event_place}` : ''}</small>
                                    {e.reg_open ? <><Progress n={Number(e.regs)} max={e.reg_limit} /><small>{e.regs}{e.reg_limit ? ` / ${e.reg_limit}` : ''} đã đăng ký</small></> : <small> · chưa mở đăng ký</small>}
                                </div></li>
                            ))}</ul>
                        )}
                    </section>
                    <section className="tt-card">
                        <h2>Hoạt động gần đây <Link href={`${BASE}/nhat-ky`}>Xem tất cả →</Link></h2>
                        {d.logs.length === 0 ? <Empty>Chưa có thao tác nào được ghi lại.</Empty> : d.logs.map((l: any) => (
                            <div className="tt-log" key={l.id}><span className="dot">{(l.actor || '?').trim().slice(-1).toUpperCase()}</span>
                                <div><b>{actLabel(l.action)}</b>{l.title ? `: ${l.title}` : ''}<div style={{ color: 'var(--wm-mut)', fontSize: 13 }}>{l.actor} · {ago(l.created_at)}</div></div></div>
                        ))}
                    </section>
                    <section className="tt-card">
                        <h2>Đối tượng nhận thông báo</h2>
                        <p style={{ color: 'var(--wm-mut)', lineHeight: 1.6 }}>Khi đăng tin hoặc sự kiện, bạn có thể gửi thông báo vào cổng thông tin tới <b>{d.audience.students}</b> học sinh và <b>{d.audience.teachers}</b> giáo viên.</p>
                    </section>
                </div>
            </div>
        </>
    );
}