'use client';
// Tab "Danh sách lớp": thẻ lớp theo khối (hoặc bảng), lọc – tìm – sắp xếp, mở chi tiết, phân GVCN, sửa, xóa, xuất CSV.
import React, { useEffect, useState } from 'react';
import { Btn, Card, Empty, ErrorBox, FLAG, Ico, Loading, Meter, Pill, Seg, avgTone, cl, downloadCsv, f1, initials, num, qs, useCl, useDebounced, useLoad, type ClassRow } from './lib';
import { HomeroomModal } from './form';

export function TabClasses({ init }: { init: Record<string, string> }) {
    const { yearId, tick, openClass, openForm, openMove, editable, toast, bump } = useCl();
    const [grade, setGrade] = useState(init.grade || ''); const [state, setState] = useState(init.state || ''); const [q, setQ] = useState(init.q || ''); const [sort, setSort] = useState('name'); const [view, setView] = useState<'card' | 'table'>('card'); const dq = useDebounced(q);
    const [hr, setHr] = useState<ClassRow | null>(null);
    useEffect(() => { try { const v = localStorage.getItem('cl-view'); if (v === 'card' || v === 'table') setView(v); } catch { /* ignore */ } }, []);
    const L = useLoad<{ data: ClassRow[]; total: number }>(() => cl(`classes${qs({ year_id: yearId, grade, state, q: dq, sort })}`), [yearId, grade, state, dq, sort, tick]); const rows = L.data?.data;
    const changeView = (v: 'card' | 'table') => { setView(v); try { localStorage.setItem('cl-view', v); } catch { /* ignore */ } };
    const del = async (c: ClassRow) => { if (!confirm(`Xóa lớp ${c.name}? Chỉ xóa được lớp trống, chưa có dữ liệu.`)) return; try { await cl(`classes/${c.id}`, { method: 'DELETE' }); toast(`Đã xóa lớp ${c.name}.`); bump(); } catch (e: any) { toast(e.message, 'err'); } };
    const exp = () => { if (!rows) return; downloadCsv(`danh-sach-lop-${yearId}.csv`, ['Lớp', 'Khối', 'Phòng', 'GVCN', 'Sĩ số', 'Tối đa', 'Nam', 'Nữ', 'ĐTB', 'Khá-giỏi %', 'Chuyên cần %', 'Ghi chú'], rows.map((c) => [c.name, c.grade, c.room, c.teacher_name, c.n, c.capacity, c.male, c.female, c.avg, c.good_rate, c.att_rate, c.flags.map((f) => FLAG[f]?.t).join('; ')])); toast(`Đã xuất ${rows.length} lớp.`); };
    const grades = [10, 11, 12].filter((g) => !grade || String(g) === grade);
    const card = (c: ClassRow) => (
        <article key={c.id} className={`cl-ccard ${c.status !== 'active' ? 'off' : ''}`}>
            <button type="button" className="main" onClick={() => openClass(c.id)} aria-label={`Mở lớp ${c.name}`}>
                <div className="top"><b className="nm">{c.name}</b><span className="rm">{c.room || '—'}</span>{c.status !== 'active' && <Pill>Ngừng</Pill>}</div>
                <div className="gv"><span className="av">{c.teacher_name ? initials(c.teacher_name) : '?'}</span><div><small>GVCN</small><b>{c.teacher_name || 'Chưa phân công'}</b></div></div>
                <div className="sz"><span>{c.n}<em>/{c.capacity}</em> học sinh</span><small>{c.male} nam · {c.female} nữ</small></div><Meter value={c.fill} tone={c.fill > 100 ? 'bad' : c.fill >= 90 ? 'warn' : 'info'} />
                <div className="st"><div><small>ĐTB</small><b className={avgTone(c.avg) === 'bad' ? 'bad' : avgTone(c.avg) === 'ok' ? 'ok' : ''}>{f1(c.avg)}</b></div><div><small>Khá-giỏi</small><b>{c.good_rate === null ? '—' : `${c.good_rate}%`}</b></div><div><small>Chuyên cần</small><b>{c.att_rate === null ? '—' : `${c.att_rate}%`}</b></div></div>
                {c.flags.length > 0 && <div className="fl">{c.flags.slice(0, 3).map((f) => <Pill key={f} c={FLAG[f]?.c || 'mute'}>{FLAG[f]?.t}</Pill>)}</div>}
            </button>
            {editable && <div className="ac"><Btn kind="soft" icon="user" onClick={() => setHr(c)}>GVCN</Btn><Btn kind="soft" icon="edit" onClick={() => openForm(c.id)}>Sửa</Btn><Btn kind="soft" icon="swap" onClick={() => openMove(undefined, c.id)}>Xếp HS</Btn></div>}
        </article>
    );
    return (
        <div className="cl-stack-y">
            <Card>
                <div className="cl-subtabs" style={{ marginBottom: 12 }}>
                    <Seg value={grade || 'all'} onChange={(v) => setGrade(v === 'all' ? '' : v)} options={[{ v: 'all', t: 'Tất cả khối' }, { v: '10', t: 'Khối 10' }, { v: '11', t: 'Khối 11' }, { v: '12', t: 'Khối 12' }]} />
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Seg value={view} onChange={changeView} options={[{ v: 'card', t: 'Thẻ' }, { v: 'table', t: 'Bảng' }]} /><Btn icon="csv" onClick={exp} disabled={!rows?.length}>Xuất CSV</Btn>{editable && <Btn kind="primary" icon="plus" onClick={() => openForm(null)}>Thêm lớp</Btn>}</div>
                </div>
                <div className="cl-filters">
                    <label className="cl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên lớp, giáo viên chủ nhiệm, phòng học…" /></label>
                    <select value={state} onChange={(e) => setState(e.target.value)} aria-label="Tình trạng"><option value="">Mọi tình trạng</option><option value="attention">Cần chú ý</option><option value="no_teacher">Chưa có GVCN</option><option value="empty">Lớp trống</option><option value="over">Vượt sĩ số</option><option value="under">Thiếu sĩ số</option><option value="inactive">Ngừng hoạt động</option></select>
                    <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sắp xếp"><option value="name">Theo tên lớp</option><option value="size">Sĩ số giảm dần</option><option value="avg">Điểm TB giảm dần</option><option value="att">Chuyên cần giảm dần</option></select>
                </div>
            </Card>
            {L.err && !rows ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !rows ? <Loading rows={6} /> : rows.length === 0 ? <Card><Empty icon="home" title="Không có lớp phù hợp" hint="Thử bỏ bớt bộ lọc." action={editable ? <Btn kind="primary" icon="plus" onClick={() => openForm(null)}>Thêm lớp</Btn> : undefined} /></Card> : view === 'card' ? (
                grades.map((g) => { const list = rows.filter((c) => c.grade === g); if (!list.length) return null; return (
                    <section key={g}><h3 className="cl-gh">Khối {g} <small>{list.length} lớp · {num(list.reduce((s, c) => s + c.n, 0))} học sinh</small></h3><div className="cl-cgrid">{list.map(card)}</div></section>); })
            ) : (
                <Card pad={false}><div className="cl-tbl-wrap"><table className="cl-tbl"><thead><tr><th>Lớp</th><th>GVCN</th><th className="r">Sĩ số</th><th className="r">ĐTB</th><th className="r">Khá-giỏi</th><th className="r">Chuyên cần</th><th>Tình trạng</th><th /></tr></thead>
                    <tbody>{rows.map((c) => (
                        <tr key={c.id} className="clk" onClick={() => openClass(c.id)}><td><b>{c.name}</b><small>Khối {c.grade} · {c.room || '—'}</small></td><td>{c.teacher_name || <Pill c="bad">Chưa có</Pill>}</td>
                            <td className="r">{c.n}/{c.capacity}</td><td className="r">{f1(c.avg)}</td><td className="r">{c.good_rate === null ? '—' : `${c.good_rate}%`}</td><td className="r">{c.att_rate === null ? '—' : `${c.att_rate}%`}</td>
                            <td>{c.flags.slice(0, 2).map((f) => <Pill key={f} c={FLAG[f]?.c || 'mute'}>{FLAG[f]?.t}</Pill>)}</td>
                            <td className="r" onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>{editable && <><Btn kind="soft" icon="user" onClick={() => setHr(c)}>GVCN</Btn> <Btn kind="soft" icon="edit" onClick={() => openForm(c.id)} /> {c.n === 0 && <Btn kind="danger" icon="trash" onClick={() => del(c)} />}</>}</td></tr>))}</tbody></table></div></Card>
            )}
            <HomeroomModal open={!!hr} cls={hr} onClose={() => setHr(null)} />
        </div>
    );
}