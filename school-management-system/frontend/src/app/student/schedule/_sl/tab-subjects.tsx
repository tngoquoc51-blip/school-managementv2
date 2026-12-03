'use client';
// Tab "Môn học": thẻ từng môn – giáo viên, số tiết, điểm TB, chuyên cần, buổi kế tiếp, bài gần nhất.
import React, { useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Ico, Loading, Meter, Pill, Seg, SubjectRow, WD_SHORT, avgTone, f1, initials, longDate, sl, tint, useLoad, useSl } from './lib';

export function TabSubjects() {
    const { tick, openSlot } = useSl(); const [q, setQ] = useState(''); const [sort, setSort] = useState<'name' | 'avg' | 'slots'>('name');
    const L = useLoad<{ data: SubjectRow[]; total_slots: number }>(() => sl('subjects'), [tick]); const d = L.data;
    if (L.err && !d) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!d) return <Loading rows={6} />;
    let rows = d.data.filter((s) => !q.trim() || `${s.name} ${s.teacher || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
    rows = [...rows].sort((a, b) => (sort === 'avg' ? (b.avg ?? -1) - (a.avg ?? -1) : sort === 'slots' ? b.slots - a.slots : a.name.localeCompare(b.name, 'vi')));
    return (
        <div className="sl-stack-y">
            <Card><div className="sl-filters"><label className="sl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm môn học hoặc giáo viên…" /></label>
                <Seg value={sort} onChange={setSort} options={[{ v: 'name', t: 'Theo tên' }, { v: 'avg', t: 'Điểm TB' }, { v: 'slots', t: 'Số tiết' }]} /><Pill c="info">{d.data.length} môn · {d.total_slots} tiết/tuần</Pill></div></Card>
            {rows.length === 0 ? <Card><Empty icon="book" title="Không có môn học phù hợp" /></Card> : (
                <div className="sl-sgrid">{rows.map((s) => (
                    <article key={s.id} className="sl-scard" style={{ ['--c' as any]: s.color }}>
                        <header style={{ background: `linear-gradient(120deg, ${s.color}, #0a2e57)` }}><div><b>{s.name}</b><small>{s.slots} tiết/tuần · {s.days.map((w) => WD_SHORT[w]).join(', ') || '—'}</small></div><span className="code">{s.code}</span></header>
                        <div className="bd">
                            <div className="gv"><span className="av">{s.teacher ? initials(s.teacher) : '?'}</span><div><small>Giáo viên</small><b>{s.teacher || 'Chưa phân công'}</b>{(s.phone || s.email) && <small>{[s.phone, s.email].filter(Boolean).join(' · ')}</small>}</div></div>
                            <div className="st"><div><small>Điểm TB</small><b className={avgTone(s.avg) === 'bad' ? 'bad' : avgTone(s.avg) === 'ok' ? 'ok' : ''}>{f1(s.avg)}</b></div><div><small>Chuyên cần</small><b>{s.att_rate === null ? '—' : `${s.att_rate}%`}</b></div></div>
                            {s.att_rate !== null && <Meter value={s.att_rate} tone={s.att_rate >= 95 ? 'ok' : s.att_rate >= 85 ? 'warn' : 'bad'} />}
                            {s.next && <div className="nx" style={{ background: tint(s.color, 0.1) }}><Ico n="clock" s={14} /><span>Buổi tới: <b>{longDate(s.next.date)}</b> · Tiết {s.next.period}</span><Btn kind="soft" onClick={() => openSlot({ date: s.next!.date, period: s.next!.period })}>Xem</Btn></div>}
                            {s.last && <div className="ls"><small>Bài gần nhất ({longDate(s.last.date)})</small><b>{s.last.title || '—'}</b>{s.last.homework && <small>BT: {s.last.homework}</small>}</div>}
                        </div>
                    </article>))}</div>)}
            <p className="sl-note-t">Điểm trung bình tính từ bảng điểm hiện có; xem chi tiết tại mục <button type="button" className="sl-linkbtn" onClick={() => (window.location.href = '/student/grades')}>Bảng điểm</button>.</p>
        </div>
    );
}