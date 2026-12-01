'use client';
// Tab "Giáo viên chủ nhiệm": bảng phân công GVCN, lớp chưa có GVCN, giáo viên rảnh; phân công / hoán đổi / gỡ.
import React, { useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Ico, Loading, Pill, Seg, cl, downloadCsv, initials, qs, useCl, useDebounced, useLoad, type ClassRow, type TRow } from './lib';
import { HomeroomModal } from './form';

export function TabGvcn({ init }: { init: Record<string, string> }) {
    const { yearId, tick, openClass, editable, toast } = useCl();
    const [q, setQ] = useState(''); const dq = useDebounced(q); const [f, setF] = useState<'all' | 'has' | 'free'>((init.f as any) || 'all');
    const [hr, setHr] = useState<{ cls: ClassRow | null; pre: number | null } | null>(null);
    const T = useLoad<{ data: TRow[] }>(() => cl(`teachers${qs({ year_id: yearId })}`), [yearId, tick]);
    const C = useLoad<{ data: ClassRow[] }>(() => cl(`classes${qs({ year_id: yearId })}`), [yearId, tick]);
    if ((T.err && !T.data) || (C.err && !C.data)) return <ErrorBox msg={T.err || C.err || ""} retry={() => { T.reload(); C.reload(); }} />;
    if (!T.data || !C.data) return <Loading rows={5} />;
    const classes = C.data.data; const noT = classes.filter((c) => !c.teacher_id && c.status === 'active');
    const list = T.data.data.filter((t) => (f === 'all' || (f === 'has' ? !!t.class_id : !t.class_id)) && (!dq.trim() || `${t.name} ${t.code} ${t.class_name || ''}`.toLowerCase().includes(dq.trim().toLowerCase())));
    const free = T.data.data.filter((t) => !t.class_id).length;
    const exp = () => { downloadCsv(`phan-cong-gvcn-${yearId}.csv`, ['Mã GV', 'Họ tên', 'Chức vụ', 'Điện thoại', 'Email', 'Lớp chủ nhiệm', 'Sĩ số', 'Môn chính'], list.map((t) => [t.code, t.name, t.position, t.phone, t.email, t.class_name, t.n, t.main_subject])); toast(`Đã xuất ${list.length} giáo viên.`); };
    const clsOf = (id: number | null) => classes.find((c) => c.id === id) || null;
    return (
        <div className="cl-stack-y">
            {noT.length > 0 && (
                <Card title={`Lớp chưa có GVCN (${noT.length})`} icon="warn">
                    <div className="cl-chips">{noT.map((c) => <button type="button" key={c.id} className="cl-chip warn" onClick={() => editable ? setHr({ cls: c, pre: null }) : openClass(c.id)}><b>{c.name}</b> · {c.n} HS · phân công <Ico n="arrow" s={12} /></button>)}</div>
                </Card>
            )}
            <Card pad={false} title="Danh sách giáo viên" icon="user" right={<><Pill c="info">{T.data.data.length} giáo viên</Pill><Pill c={free ? 'warn' : 'ok'}>{free} chưa chủ nhiệm</Pill><Btn icon="csv" onClick={exp}>Xuất CSV</Btn></>}>
                <div className="cl-filters" style={{ padding: '0 16px 12px' }}>
                    <label className="cl-search"><Ico n="search" s={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm giáo viên, mã, lớp chủ nhiệm…" /></label>
                    <Seg value={f} onChange={setF} options={[{ v: 'all', t: 'Tất cả' }, { v: 'has', t: 'Đang chủ nhiệm' }, { v: 'free', t: 'Chưa chủ nhiệm' }]} />
                </div>
                {list.length === 0 ? <Empty icon="user" title="Không có giáo viên phù hợp" /> : (
                    <div className="cl-tbl-wrap"><table className="cl-tbl"><thead><tr><th>Giáo viên</th><th>Liên hệ</th><th>Môn chính</th><th>Lớp chủ nhiệm</th><th className="r">Lớp dạy</th><th /></tr></thead>
                        <tbody>{list.map((t) => (
                            <tr key={t.id}>
                                <td><div className="cl-person"><span className="av">{initials(t.name)}</span><div><b>{t.name}</b><small>{t.code}{t.position ? ` · ${t.position}` : ''}</small></div></div></td>
                                <td><small>{t.phone || '—'}</small><small>{t.email || ''}</small></td><td>{t.main_subject || '—'}</td>
                                <td>{t.class_id ? <button type="button" className="cl-linkbtn" onClick={() => openClass(t.class_id!)}>Lớp {t.class_name} <small>({t.n} HS)</small></button> : <Pill c="warn">Chưa chủ nhiệm</Pill>}</td>
                                <td className="r">{t.teach_classes}</td>
                                <td className="r" style={{ whiteSpace: 'nowrap' }}>{editable && (t.class_id ? <Btn kind="soft" icon="swap" onClick={() => setHr({ cls: clsOf(t.class_id), pre: null })}>Đổi / gỡ</Btn> : noT.length > 0 ? <Btn kind="soft" icon="plus" onClick={() => setHr({ cls: noT[0], pre: t.id })}>Phân lớp</Btn> : null)}</td>
                            </tr>))}</tbody></table></div>)}
            </Card>
            <HomeroomModal open={!!hr} cls={hr?.cls || null} preTeacher={hr?.pre} onClose={() => setHr(null)} />
        </div>
    );
}