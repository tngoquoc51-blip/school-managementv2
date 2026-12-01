'use client';

import { useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useState } from 'react';
import { dx, useDx, n1, pc, money, csv, FLAG_SHORT, LEVEL_COLOR } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, ErrorBox, Head, Initials, LevelPill, PageSkeleton, Pager, Pill, Empty } from '../_ui/kit';
import { Legend } from '../_ui/charts';

function Inner() {
    const { q, openStudent, toast } = useDash();
    const sp = useSearchParams();
    const [f, setF] = useState({ q: '', class_id: '', grade: '', level: '', conduct: '', flag: '', risk: sp.get('risk') === '1', debt: false, sort: 'code', dir: 'asc', page: 1, per_page: 25 });
    const [text, setText] = useState('');
    const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, page: 1, ...p }));
    useEffect(() => { const t = setTimeout(() => set({ q: text }), 300); return () => clearTimeout(t); }, [text]);
    const { data, error, loading, reload } = useDx<any>('students', { ...q, ...f });
    const { data: cls } = useDx<any[]>('classes', q);
    const th = (k: string, label: string, cls = '') => <th className={`sort ${cls}`} onClick={() => set({ sort: k, dir: f.sort === k && f.dir === 'asc' ? 'desc' : 'asc' })}>{label}{f.sort === k ? (f.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>;
    const exportAll = async () => { try { const r = await dx<any>('students', { query: { ...q, ...f, page: 1, per_page: 100 } }); csv('hoc-sinh.csv', r.data.items.map((s: any) => ({ Ma: s.code, HoTen: s.name, Lop: s.class_name, DiemTB: s.avg, HocLuc: s.level, HanhKiem: s.conduct, ChuyenCan: s.att_rate, VangKP: s.unexcused, NoHocPhi: s.debt }))); toast('Đã xuất 100 dòng đầu của kết quả lọc'); } catch (e: any) { toast(e.message, 'err'); } };
    return (
        <>
            <Head title="Học sinh" desc="Tra cứu toàn bộ học sinh trong trường. Bấm vào một em để mở hồ sơ theo dõi học lực riêng của em đó." right={<button className="dx-btn ghost" onClick={exportAll}>Xuất CSV</button>} />
            <div className="dx-filters">
                <input className="dx-in" placeholder="Tìm tên hoặc mã học sinh…" value={text} onChange={(e) => setText(e.target.value)} />
                <select className="dx-sel" value={f.grade} onChange={(e) => set({ grade: e.target.value, class_id: '' })}><option value="">Mọi khối</option><option>10</option><option>11</option><option>12</option></select>
                <select className="dx-sel" value={f.class_id} onChange={(e) => set({ class_id: e.target.value })}><option value="">Mọi lớp</option>{(cls || []).filter((k) => !f.grade || String(k.grade) === f.grade).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
                <select className="dx-sel" value={f.level} onChange={(e) => set({ level: e.target.value })}><option value="">Mọi học lực</option>{['Giỏi', 'Khá', 'Trung bình', 'Yếu', 'Kém'].map((l) => <option key={l}>{l}</option>)}</select>
                <select className="dx-sel" value={f.conduct} onChange={(e) => set({ conduct: e.target.value })}><option value="">Mọi hạnh kiểm</option>{['Tốt', 'Khá', 'Đạt', 'Chưa đạt'].map((l) => <option key={l}>{l}</option>)}</select>
                <select className="dx-sel" value={f.flag} onChange={(e) => set({ flag: e.target.value })}><option value="">Mọi dấu hiệu</option>{Object.entries(FLAG_SHORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <button className={`dx-chip ${f.risk ? 'on' : ''}`} onClick={() => set({ risk: !f.risk })}>Cần hỗ trợ</button>
                <button className={`dx-chip ${f.debt ? 'on' : ''}`} onClick={() => set({ debt: !f.debt })}>Còn nợ</button>
            </div>
            {error ? <ErrorBox msg={error} retry={reload} /> : loading && !data ? <PageSkeleton rows={1} /> : data && (
                <Card flush>
                    <div style={{ padding: '4px 18px 8px' }}><Legend data={Object.entries(data.summary.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] })).filter((x) => x.value > 0)} /></div>
                    <div className="dx-tbl-wrap"><table className="dx-tbl"><thead><tr>{th('code', 'Học sinh')}<th>Lớp</th>{th('avg', 'ĐTB', 'r')}<th>Học lực</th><th>Hạnh kiểm</th>{th('att_rate', 'Chuyên cần', 'r')}{th('unexcused', 'Vắng KP', 'r')}{th('debt', 'Còn nợ', 'r')}<th>Dấu hiệu</th></tr></thead>
                        <tbody>{data.items.map((s: any) => (
                            <tr key={s.id} className="click" onClick={() => openStudent(s.id)}>
                                <td><div className="dx-who"><Initials name={s.name} /><div><b>{s.name}</b><small>{s.code} · {s.gender}</small></div></div></td><td>{s.class_name}</td>
                                <td className="r"><b>{n1(s.avg, 2)}</b></td><td><LevelPill v={s.level} /></td><td><LevelPill v={s.conduct} conduct /></td><td className="r">{pc(s.att_rate)}</td><td className="r">{s.unexcused}</td><td className="r">{s.debt ? money(s.debt) : '—'}</td>
                                <td><div className="dx-flags">{s.flags.map((x: string) => <Pill key={x} tone="warn">{FLAG_SHORT[x]}</Pill>)}</div></td></tr>))}</tbody></table>
                        {data.items.length === 0 && <Empty>Không có học sinh phù hợp bộ lọc.</Empty>}</div>
                    <Pager page={data.page} pages={data.pages} total={data.total} onPage={(p) => setF((o) => ({ ...o, page: p }))} />
                </Card>
            )}
        </>
    );
}
export default function Students() { return <Suspense fallback={<PageSkeleton rows={1} />}><Inner /></Suspense>; }