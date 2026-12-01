'use client';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useMemo, useState } from 'react';
import { useHc, ago, dmy, downloadCsv } from '@/lib/hr-contact';
import { useHc2 } from '../_ctx';
import { Avatar, Card, Chip, Empty, ErrorBox, PageLoading } from '../_components/ui';

function Inner() {
    const { q, openModal, openStudent, version } = useHc2(); const sp = useSearchParams();
    const { data, error, loading, reload } = useHc<any>('parents', { ...q, v: version });
    const sug = useHc<any>('suggestions', { ...q, v: version });
    const [f, setF] = useState(''); const [flt, setFlt] = useState<'all' | 'need' | 'never' | 'nophone' | 'due'>(sp.get('need') === '1' ? 'need' : 'all');
    const need = useMemo(() => new Set<number>((sug.data || []).filter((s: any) => s.score >= 3).map((s: any) => s.student_id)), [sug.data]);
    const rows = useMemo(() => (data?.items || []).filter((s: any) => {
        if (f && !(s.name + s.code).toLowerCase().includes(f.toLowerCase())) return false;
        return flt === 'need' ? need.has(s.id) : flt === 'never' ? s.contacts === 0 : flt === 'nophone' ? s.missing_phone : flt === 'due' ? s.follow_due > 0 : true;
    }), [data, f, flt, need]);
    if (loading && !data) return <PageLoading />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const c = (k: string) => data.items.filter((s: any) => (k === 'need' ? need.has(s.id) : k === 'never' ? s.contacts === 0 : k === 'nophone' ? s.missing_phone : s.follow_due > 0)).length;
    return (
        <>
            <div className="hc-filters">
                <input className="hc-in" placeholder="Tìm tên hoặc mã học sinh…" value={f} onChange={(e) => setF(e.target.value)} />
                {([['all', `Tất cả (${data.items.length})`], ['need', `Nên liên hệ (${c('need')})`], ['never', `Chưa từng liên hệ (${c('never')})`], ['due', `Đến hạn liên hệ lại (${c('due')})`], ['nophone', `Thiếu SĐT (${c('nophone')})`]] as const).map(([k, l]) => <button key={k} className={`hc-pill ${flt === k ? 'on' : ''}`} onClick={() => setFlt(k)}>{l}</button>)}
                <button className="hc-btn ghost" onClick={() => downloadCsv(`danh-ba-phu-huynh-${data.class.name}.csv`, [['Mã', 'Họ tên', 'Bố', 'SĐT bố', 'Mẹ', 'SĐT mẹ', 'Lần liên hệ', 'Lần cuối'], ...rows.map((s: any) => { const b = s.parents.find((p: any) => p.kind === 'father'), m = s.parents.find((p: any) => p.kind === 'mother'); return [s.code, s.name, b?.name, b?.phone, m?.name, m?.phone, s.contacts, s.last_contact ? dmy(s.last_contact) : '']; })])}>Xuất CSV (số đã che)</button>
            </div>
            <Card flush>
                {rows.length === 0 ? <Empty>Không có học sinh phù hợp.</Empty> : (
                    <div className="hc-tw"><table className="hc-table"><thead><tr><th>Học sinh</th><th>Phụ huynh</th><th>Điện thoại</th><th>Liên hệ</th><th>Dấu hiệu</th><th /></tr></thead>
                        <tbody>{rows.map((s: any) => (
                            <tr key={s.id}>
                                <td><button className="who" onClick={() => openStudent(s.id)}><Avatar name={s.name} /><span><b>{s.name}</b><small>{s.code}</small></span></button></td>
                                <td>{s.parents.filter((p: any) => p.kind !== 'emergency').map((p: any) => <div key={p.kind} className="pline"><small>{p.label}</small> {p.name}</div>)}{s.parents.length === 0 && <span className="hc-muted">—</span>}</td>
                                <td>{s.missing_phone ? <Chip tone="bad">Thiếu SĐT</Chip> : s.parents.filter((p: any) => p.has_phone && p.kind !== 'emergency').map((p: any) => <div key={p.kind} className="pline mono">{p.phone}</div>)}</td>
                                <td><b>{s.contacts}</b> lần<small className="blk">{ago(s.last_contact)}</small>{s.follow_due > 0 && <Chip tone="bad">Đến hạn</Chip>}{s.next_appointment && <Chip tone="info">Hẹn {dmy(s.next_appointment)}</Chip>}</td>
                                <td><div className="hc-flags">{s.flags.slice(0, 3).map((x: any) => <Chip key={x.key} tone="warn">{x.label}</Chip>)}{need.has(s.id) && s.flags.length === 0 && <Chip tone="info">Nên liên hệ</Chip>}</div></td>
                                <td className="r"><button className="hc-btn sm" onClick={() => openModal({ kind: 'log', student_id: s.id })}>Ghi</button> <button className="hc-btn ghost sm" onClick={() => openModal({ kind: 'appt', student_id: s.id })}>Hẹn</button> <button className="hc-btn ghost sm" onClick={() => openModal({ kind: 'msg', student_id: s.id })}>Nhắn</button></td>
                            </tr>))}</tbody></table></div>
                )}
            </Card>
            <p className="hc-hint">Số điện thoại được che để bảo vệ thông tin. Bấm vào tên học sinh → "Hiện số đầy đủ"; mỗi lượt xem được ghi vào Nhật ký hệ thống.</p>
        </>
    );
}
export default function Directory() { return <Suspense fallback={<PageLoading />}><Inner /></Suspense>; }