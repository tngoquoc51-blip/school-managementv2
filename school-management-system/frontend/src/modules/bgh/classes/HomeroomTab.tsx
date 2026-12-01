'use client';
import { useEffect, useMemo, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { Avatar, Bar, Empty, Icon, Skeleton, useUI } from './ui';
import { HomeroomModal } from './Modals';
import type { ClassRow, Teacher } from './types';

export default function HomeroomTab() {
    const { scope, classes, tick, refresh, openClass } = useBc();
    const { toast } = useUI();
    const [list, setList] = useState<Teacher[] | null>(null);
    const [q, setQ] = useState('');
    const [flt, setFlt] = useState<'' | 'free' | 'hr' | 'heavy'>('');
    const [assign, setAssign] = useState<ClassRow | null>(null);
    const [pickClass, setPickClass] = useState<Teacher | null>(null);

    useEffect(() => { cApi.teachers(scope.year_id).then((r) => setList(r.data)).catch((e) => toast('error', 'Không tải được giáo viên', errMsg(e))); }, [scope.year_id, tick, toast]);

    const noHr = classes.filter((c) => c.status === 'active' && !c.homeroom_teacher_id);
    const maxP = Math.max(20, ...(list || []).map((t) => t.periods));
    const rows = useMemo(() => (list || []).filter((t) => {
        if (q && !`${t.full_name} ${t.main_subject || ''} ${t.homeroom_classes || ''}`.toLowerCase().includes(q.toLowerCase())) return false;
        if (flt === 'free') return !t.homeroom_classes;
        if (flt === 'hr') return !!t.homeroom_classes;
        if (flt === 'heavy') return t.periods >= 18;
        return true;
    }), [list, q, flt]);

    const assignTo = async (t: Teacher, c: ClassRow) => {
        try { await cApi.setHomeroom(c.id, t.id, false); toast('success', 'Đã phân công chủ nhiệm', `${t.full_name} → lớp ${c.name}`); setPickClass(null); refresh(); }
        catch (e) { toast('error', 'Chưa phân công được', errMsg(e)); }
    };

    return (
        <div className="bc-stack">
            {noHr.length > 0 && (
                <section className="bc-card">
                    <h3>Lớp chưa có giáo viên chủ nhiệm ({noHr.length})</h3>
                    <div className="bc-grid bc-g4">{noHr.map((c) => <button key={c.id} className="bc-tchcard" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setAssign(c)}><span className="bc-av" style={{ background: 'var(--bad-l)', color: 'var(--bad)' }}>{c.name}</span><div><b>Lớp {c.name}</b><div className="bc-sub">{c.size} học sinh · bấm để phân công</div></div></button>)}</div>
                </section>
            )}
            <div>
                <div className="bc-bar2">
                    <div className="bc-search"><Icon n="search" /><input className="bc-input" placeholder="Tìm giáo viên, môn, lớp chủ nhiệm…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm giáo viên" /></div>
                    {([['', 'Tất cả'], ['hr', 'Đang chủ nhiệm'], ['free', 'Chưa chủ nhiệm'], ['heavy', 'Tải nặng (≥18 tiết)']] as const).map(([k, l]) => <button key={k} className={`bc-chipbtn${flt === k ? ' on' : ''}`} onClick={() => setFlt(k)}>{l}</button>)}
                </div>
                <div className="bc-card flush">
                    {!list ? <Skeleton rows={8} /> : rows.length === 0 ? <Empty icon="users" title="Không có giáo viên phù hợp" /> : (
                        <div className="bc-tablewrap"><table className="bc-table">
                            <thead><tr><th>Giáo viên</th><th>Môn chính</th><th>Chủ nhiệm</th><th className="bc-num">Số lớp dạy</th><th>Tải giảng dạy (tiết/tuần)</th><th /></tr></thead>
                            <tbody>{rows.map((t) => {
                                const cls = classes.find((c) => c.id === t.homeroom_class_id);
                                return (
                                    <tr key={t.id}>
                                        <td><div className="who"><Avatar name={t.full_name} /><div><b>{t.full_name}</b><span>{t.code}{t.phone ? ` · ${t.phone}` : ''}</span></div></div></td>
                                        <td>{t.main_subject || '—'}</td>
                                        <td>{t.homeroom_classes ? <button className="bc-btn link" onClick={() => cls && openClass(cls.id)}>Lớp {t.homeroom_classes}</button> : <span className="bc-chip okc">Chưa chủ nhiệm</span>}</td>
                                        <td className="bc-num">{t.teaching_classes}</td>
                                        <td className="bc-teach-load"><b>{t.periods}</b> <Bar value={(t.periods / maxP) * 100} tone={t.periods >= 20 ? 'bad' : t.periods >= 18 ? 'warn' : 'pri'} /></td>
                                        <td className="bc-num"><button className="bc-btn sm" onClick={() => setPickClass(t)}>Phân công chủ nhiệm</button></td>
                                    </tr>
                                );
                            })}</tbody>
                        </table></div>
                    )}
                </div>
            </div>
            {assign && <HomeroomModal cls={assign} onClose={() => setAssign(null)} onDone={refresh} />}
            {pickClass && (
                <div>
                    <div className="bc-ov" onClick={() => setPickClass(null)} />
                    <div className="bc-modal sm" role="dialog" aria-modal="true">
                        <div className="bc-mh"><h3>Giao lớp cho {pickClass.full_name}</h3><button className="bc-x" onClick={() => setPickClass(null)} aria-label="Đóng"><Icon n="x" /></button></div>
                        <div className="bc-checklist">
                            {classes.filter((c) => c.status === 'active').map((c) => <button key={c.id} className="bc-btn" style={{ justifyContent: 'space-between' }} onClick={() => assignTo(pickClass, c)}><span>Lớp {c.name}</span><span className="bc-sub">{c.hr_name ? `đang: ${c.hr_name}` : 'chưa có GVCN'}</span></button>)}
                        </div>
                        <p className="bc-sub">Nếu lớp đã có giáo viên chủ nhiệm, hãy dùng nút “Chủ nhiệm” trong hồ sơ lớp để hoán đổi.</p>
                    </div>
                </div>
            )}
        </div>
    );
}