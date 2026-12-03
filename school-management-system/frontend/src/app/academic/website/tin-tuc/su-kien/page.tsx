'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { api, qs } from '@/app/academic/_lib/api';
import { Drawer, downloadCsv, useDebounced, useList, useToast } from '@/app/academic/website/_wm';
import { BASE, NH, REG, Empty, Progress, StatePill, dmy } from '../_tt';

const pad = (n: number) => String(n).padStart(2, '0');
const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Lịch sự kiện tháng + danh sách đăng ký (học sinh lấy từ sm_students, lớp từ sm_classes/sm_enrollments). */
function Events() {
    const sp = useSearchParams();
    const router = useRouter();
    const now = new Date();
    const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
    const month = `${ym.y}-${pad(ym.m)}`;
    const cal = useList<any>(`${NH}/calendar${qs({ month })}`);
    const [open, setOpen] = useState<number>(Number(sp.get('open')) || 0);
    const items: any[] = cal.data?.items ?? [];
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    const first = new Date(ym.y, ym.m - 1, 1);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(ym.y, ym.m, 0).getDate();
    const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => {
        const day = i - lead + 1; const real = new Date(ym.y, ym.m - 1, day);
        return { iso: `${real.getFullYear()}-${pad(real.getMonth() + 1)}-${pad(real.getDate())}`, day: real.getDate(), out: day < 1 || day > days };
    });
    const go = (d: number) => setYm((v) => { const t = new Date(v.y, v.m - 1 + d, 1); return { y: t.getFullYear(), m: t.getMonth() + 1 }; });
    const openEv = (id: number) => { setOpen(id); router.replace(`${BASE}/su-kien?open=${id}`, { scroll: false }); };
    const closeEv = () => { setOpen(0); router.replace(`${BASE}/su-kien`, { scroll: false }); cal.reload(); };

    return (
        <>
            <div className="tt-grid">
                <section className="tt-card">
                    <div className="tt-month">
                        <button className="wm-btn ghost sm" onClick={() => go(-1)} aria-label="Tháng trước">‹</button>
                        <h2>Tháng {ym.m}/{ym.y}</h2>
                        <button className="wm-btn ghost sm" onClick={() => go(1)} aria-label="Tháng sau">›</button>
                        <button className="wm-btn ghost sm" onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() + 1 })}>Hôm nay</button>
                        <Link className="wm-btn sm" style={{ marginLeft: 'auto' }} href={`${BASE}/soan-bai?kind=event`}>+ Tạo sự kiện</Link>
                    </div>
                    {cal.err ? <div className="wm-state err">{cal.err} <button className="wm-btn sm" onClick={cal.reload}>Thử lại</button></div> : (
                        <div className="tt-cal" role="grid" aria-label={`Lịch sự kiện tháng ${ym.m}/${ym.y}`}>
                            {WD.map((w) => <div className="h" key={w}>{w}</div>)}
                            {cells.map((c) => (
                                <div key={c.iso} className={`d ${c.out ? 'o' : ''} ${c.iso === today ? 't' : ''}`}>
                                    <b>{c.day}</b>
                                    {items.filter((e) => String(e.event_date).slice(0, 10) === c.iso).map((e) => (
                                        <button key={e.id} className={`tt-ev ${e.state === 'draft' ? 'dr' : e.state === 'scheduled' ? 'sch' : ''}`} title={`${e.title} · ${e.regs} đăng ký`} onClick={() => openEv(e.id)}>{e.title}</button>
                                    ))}
                                </div>
                            ))}
                        </div>
                    )}
                    <p style={{ marginTop: 10, color: 'var(--wm-mut)', fontSize: 13 }}>Hồng: đang hiển thị · Tím: hẹn giờ · Vàng: bản nháp. Bấm vào sự kiện để xem danh sách đăng ký.</p>
                </section>

                <section className="tt-card">
                    <h2>Sự kiện trong tháng {ym.m}</h2>
                    {cal.loading && !cal.data ? <Empty>Đang tải…</Empty> : items.length === 0 ? <Empty>Tháng này chưa có sự kiện. <Link href={`${BASE}/soan-bai?kind=event`} className="wm-btn sm">Tạo sự kiện</Link></Empty> : (
                        <ul className="tt-list">{items.map((e) => (
                            <li key={e.id}><div className="t" style={{ flex: 1 }}>
                                <button style={{ all: 'unset', cursor: 'pointer', fontWeight: 700, display: 'block' }} onClick={() => openEv(e.id)}>{e.title}</button>
                                <small>{dmy(e.event_date)}{e.event_place ? ` · ${e.event_place}` : ''}</small>
                                {e.reg_open ? <><Progress n={Number(e.regs)} max={e.reg_limit} /><small>{e.regs}{e.reg_limit ? ` / ${e.reg_limit}` : ''} đã đăng ký</small></> : <small> · chưa mở đăng ký</small>}
                            </div><StatePill s={e.state} /></li>
                        ))}</ul>
                    )}
                </section>
            </div>
            {open > 0 && <RegDrawer id={open} onClose={closeEv} />}
        </>
    );
}

function RegDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const [status, setStatus] = useState('');
    const [q, setQ] = useState('');
    const dq = useDebounced(q);
    const list = useList<any>(`${NH}/events/${id}/registrations${qs({ status, q: dq })}`);
    const [code, setCode] = useState('');
    const dcode = useDebounced(code, 250);
    const [classId, setClassId] = useState('');
    const [lk, setLk] = useState<any>({ classes: [], students: [] });
    const [sel, setSel] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const toast = useToast();
    const d = list.data;
    const items: any[] = d?.items ?? [];
    const cnt = d?.counts ?? { total: 0, registered: 0, attended: 0, cancelled: 0 };
    const ev = d?.event;
    const active = Number(cnt.registered) + Number(cnt.attended);

    useEffect(() => { api<any>(`${NH}/lookup${qs({ q: dcode.length >= 2 ? dcode : '' })}`).then(setLk).catch(() => {}); }, [dcode]);
    useEffect(() => { setSel([]); }, [status, dq]);
    const call = async (fn: () => Promise<any>, after?: () => void) => {
        setBusy(true); setErr('');
        try { const r: any = await fn(); toast.ok(r?.message || 'Đã cập nhật.'); after?.(); list.reload(); } catch (e: any) { setErr(e.errors?.student_code || e.message); } finally { setBusy(false); }
    };
    const add = (body: any) => call(() => api(`${NH}/events/${id}/registrations`, { method: 'POST', body }), () => { setCode(''); setClassId(''); });
    const setSt = (rid: number, s: string) => call(() => api(`${NH}/events/${id}/registrations/${rid}`, { method: 'PUT', body: { status: s } }));
    const del = (r: any) => confirm(`Xóa ${r.full_name} khỏi danh sách?`) && call(() => api(`${NH}/events/${id}/registrations/${r.id}`, { method: 'DELETE' }));
    const bulk = (s: string) => call(() => api(`${NH}/events/${id}/registrations/bulk`, { method: 'POST', body: { ids: sel, status: s } }), () => setSel([]));
    const allOn = items.length > 0 && items.every((x) => sel.includes(x.id));
    const exportCsv = () => downloadCsv(`dang-ky-su-kien-${id}.csv`, ['STT', 'Mã học sinh', 'Họ tên', 'Lớp', 'Trạng thái', 'Ghi chú', 'Người thêm', 'Thời gian'], items.map((r, i) => [i + 1, r.student_code, r.full_name, r.class_name, REG[r.status] ?? r.status, r.note, r.created_by, r.created_at]));
    const maxC = Math.max(1, ...(d?.by_class ?? []).map((x: any) => Number(x.n)));

    return (
        <Drawer title={ev?.title ?? 'Danh sách đăng ký'} sub={ev ? `${dmy(ev.event_date)} · ${ev.reg_limit ? `${active}/${ev.reg_limit} chỗ` : `${active} người, không giới hạn chỗ`}` : ''} onClose={onClose}
                foot={<><Link className="wm-btn ghost" href={`${BASE}/soan-bai?id=${id}`}>Sửa sự kiện</Link><button className="wm-btn ghost" disabled={!items.length} onClick={exportCsv}>⬇ Xuất Excel (CSV)</button></>}>
            {toast.node}
            {list.err ? <div className="wm-state err">{list.err}</div> : (
                <>
                    {ev && !ev.reg_open && <p className="wm-state" style={{ background: '#fffbeb', borderRadius: 12, marginBottom: 12, padding: 12, textAlign: 'left' }}>Sự kiện này chưa bật “quản lý danh sách đăng ký”. Bạn vẫn thêm học sinh được; bật tùy chọn trong trang sửa để hiện số liệu ở các màn hình khác.</p>}
                    <div className="tt-stat3"><div><span>Tổng</span><b>{cnt.total}</b></div><div><span>Đã đăng ký</span><b>{cnt.registered}</b></div><div><span>Đã tham dự</span><b>{cnt.attended}</b></div><div><span>Đã hủy</span><b>{cnt.cancelled}</b></div></div>
                    {ev?.reg_limit ? <Progress n={active} max={ev.reg_limit} /> : null}

                    <h4 style={{ margin: '16px 0 8px' }}>Thêm người tham gia</h4>
                    <div className="tt-add">
                        <input className="wm-in" placeholder="Nhập mã hoặc tên học sinh…" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && code.trim() && add({ student_code: code.trim() })} aria-label="Mã hoặc tên học sinh" />
                        <button className="wm-btn" disabled={busy || !code.trim()} onClick={() => add({ student_code: code.trim() })}>Thêm</button>
                        {code.length >= 2 && lk.students.length > 0 && (
                            <div className="tt-sug">{lk.students.map((s: any) => <button key={s.code} onClick={() => add({ student_code: s.code })}><span><b>{s.full_name}</b> · {s.code}</span><span>{s.class_name || 'chưa xếp lớp'}</span></button>)}</div>
                        )}
                    </div>
                    <div className="tt-add" style={{ marginBottom: 6 }}>
                        <select className="wm-sel" value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Thêm cả lớp"><option value="">Hoặc thêm cả lớp…</option>{lk.classes.map((c: any) => <option key={c.id} value={c.id}>Lớp {c.name} ({c.students} học sinh)</option>)}</select>
                        <button className="wm-btn ghost" disabled={busy || !classId} onClick={() => confirm('Thêm toàn bộ học sinh của lớp này vào danh sách?') && add({ class_id: Number(classId) })}>Thêm lớp</button>
                    </div>
                    {err && <small style={{ color: 'var(--wm-err)' }}>{err}</small>}

                    {d?.by_class?.length > 0 && <><h4 style={{ margin: '18px 0 6px' }}>Theo lớp</h4>{d.by_class.map((x: any) => <div className="tt-hb" key={x.class_name}><span>{x.class_name}</span><div><i style={{ width: `${(Number(x.n) / maxC) * 100}%` }} /></div><b>{x.n}</b></div>)}</>}

                    <h4 style={{ margin: '18px 0 8px' }}>Danh sách ({items.length})</h4>
                    <div className="tt-bar2" style={{ padding: '0 0 10px', border: 0 }}>
                        <input className="wm-in" placeholder="Tìm theo tên, mã, lớp…" value={q} onChange={(e) => setQ(e.target.value)} />
                        <select className="wm-sel" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Lọc trạng thái"><option value="">Mọi trạng thái</option>{Object.entries(REG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    </div>
                    {sel.length > 0 && <div className="tt-bulk" style={{ borderRadius: 12, marginBottom: 8 }}><b>{sel.length} đã chọn</b><button onClick={() => bulk('attended')}>✔ Điểm danh có mặt</button><button onClick={() => bulk('registered')}>Về “đã đăng ký”</button><button className="d" onClick={() => bulk('cancelled')}>Hủy</button></div>}
                    {list.loading && !d ? <Empty>Đang tải…</Empty> : items.length === 0 ? <Empty>Chưa có ai trong danh sách.</Empty> : (
                        <div className="wm-tw"><table className="wm-table" style={{ minWidth: 520 }}><thead><tr><th><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? [] : items.map((x) => x.id))} aria-label="Chọn tất cả" /></th><th>Học sinh</th><th>Lớp</th><th>Trạng thái</th><th /></tr></thead><tbody>
                        {items.map((r) => (
                            <tr key={r.id}>
                                <td><input type="checkbox" checked={sel.includes(r.id)} onChange={() => setSel((s) => (s.includes(r.id) ? s.filter((x) => x !== r.id) : [...s, r.id]))} aria-label={`Chọn ${r.full_name}`} /></td>
                                <td><b>{r.full_name}</b><span className="wm-sub">{r.student_code}</span></td>
                                <td>{r.class_name || '—'}</td>
                                <td><select className="wm-sel" style={{ width: 'auto', padding: '4px 8px' }} value={r.status} onChange={(e) => setSt(r.id, e.target.value)} aria-label={`Trạng thái của ${r.full_name}`}>{Object.entries(REG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                                <td className="n"><button className="wm-btn danger sm" onClick={() => del(r)} aria-label={`Xóa ${r.full_name}`}>Xóa</button></td>
                            </tr>
                        ))}</tbody></table></div>
                    )}
                </>
            )}
        </Drawer>
    );
}

export default function SuKienPage() { return <Suspense fallback={<Empty>Đang tải…</Empty>}><Events /></Suspense>; }