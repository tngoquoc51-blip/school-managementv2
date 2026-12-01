
'use client';

import { useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import api from '@/services/api';
import s from '../notices.module.css';
import { AUDIENCE_OPTIONS } from '../constants';
import type { Audience, AudienceType, ClassLite } from '../types';
import NIcon from './NIcon';

interface Props { value: Audience; onChange: (a: Audience) => void; classes: ClassLite[]; yearId: number }
interface Stu { id: number; code: string; full_name: string; class_name: string | null }

const toggle = <T,>(arr: T[] | undefined, v: T) => ((arr ?? []).includes(v) ? (arr ?? []).filter((x) => x !== v) : [...(arr ?? []), v]);

export default function AudiencePicker({ value, onChange, classes, yearId }: Props) {
    const [q, setQ] = useState('');
    const [found, setFound] = useState<Stu[]>([]);
    const [picked, setPicked] = useState<Record<number, Stu>>({});
    const dq = useDebounce(q, 300);

    useEffect(() => {
        if (value.type !== 'students' || dq.trim().length < 2) { setFound([]); return; }
        api.get('/roster/students', { params: { year_id: yearId, search: dq, per_page: 8 } })
            .then((r) => setFound((r.data.data.items ?? []) as Stu[])).catch(() => setFound([]));
    }, [dq, value.type, yearId]);

    const set = (type: AudienceType) => onChange({ ...value, type });
    const showClasses = value.type === 'class' || value.type === 'homeroom_teachers' || value.type === 'at_risk';
    const ids = value.class_ids ?? [];

    return (
        <div>
            <div className={s.audGrid}>
                {AUDIENCE_OPTIONS.map((o) => (
                    <button key={o.value} type="button" className={`${s.aud} ${value.type === o.value ? s.audOn : ''}`} onClick={() => set(o.value as AudienceType)}>
                        <span className={s.ico}><NIcon name={o.icon} size={18} /></span>
                        <span><b>{o.label}</b><small>{o.hint}</small></span>
                    </button>
                ))}
            </div>

            {(value.type === 'grade' || value.type === 'at_risk') && (
                <div style={{ marginTop: 14 }}>
                    <div className={s.sectionTitle}>Chọn khối</div>
                    <div className={c.chips}>
                        {[10, 11, 12].map((g) => (
                            <button key={g} type="button" className={`${c.chip} ${(value.grades ?? []).includes(g) ? c.chipOn : ''}`} onClick={() => onChange({ ...value, grades: toggle(value.grades, g) })}>Khối {g}</button>
                        ))}
                    </div>
                </div>
            )}

            {showClasses && (
                <div style={{ marginTop: 14 }}>
                    <div className={s.sectionTitle}>
                        {value.type === 'class' ? 'Chọn lớp' : 'Giới hạn theo lớp (bỏ trống = tất cả)'}
                        <button type="button" className={c.btnGhost} onClick={() => onChange({ ...value, class_ids: [] })}>Bỏ chọn</button>
                        <button type="button" className={c.btnGhost} onClick={() => onChange({ ...value, class_ids: classes.map((x) => x.id) })}>Chọn tất cả</button>
                    </div>
                    <div className={s.classPick}>
                        {classes.map((k) => (
                            <button key={k.id} type="button" title={k.teacher_name ? `GVCN: ${k.teacher_name}` : undefined} className={`${s.classBtn} ${ids.includes(k.id) ? s.classOn : ''}`} onClick={() => onChange({ ...value, class_ids: toggle(ids, k.id) })}>{k.name}</button>
                        ))}
                    </div>
                </div>
            )}

            {value.type === 'at_risk' && (
                <div style={{ marginTop: 14 }}>
                    <div className={s.sectionTitle}>Mức cảnh báo</div>
                    <div className={c.chips}>
                        {([['high', 'Cần hỗ trợ ngay'], ['watch', 'Cần theo dõi']] as const).map(([k, l]) => (
                            <button key={k} type="button" className={`${c.chip} ${(value.risk_levels ?? []).includes(k) ? c.chipOn : ''}`} onClick={() => onChange({ ...value, risk_levels: toggle(value.risk_levels, k) })}>{l}</button>
                        ))}
                    </div>
                </div>
            )}

            {(value.type === 'class' || value.type === 'grade' || value.type === 'all_students' || value.type === 'all' || value.type === 'at_risk') && value.type !== 'at_risk' && (
                <label className={s.switchRow} style={{ marginTop: 10 }}>
                    <span>Gửi kèm giáo viên chủ nhiệm<small>GVCN của các lớp nhận thông báo cũng nhận bản này</small></span>
                    <input type="checkbox" checked={!!value.include_homeroom} onChange={(e) => onChange({ ...value, include_homeroom: e.target.checked })} />
                </label>
            )}
            {value.type === 'at_risk' && (
                <label className={s.switchRow} style={{ marginTop: 10 }}>
                    <span>Gửi kèm GVCN<small>GVCN của lớp học sinh được chọn</small></span>
                    <input type="checkbox" checked={!!value.include_homeroom} onChange={(e) => onChange({ ...value, include_homeroom: e.target.checked })} />
                </label>
            )}

            {value.type === 'students' && (
                <div style={{ marginTop: 14 }}>
                    <label className={c.search}><NIcon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gõ tên hoặc mã học sinh (từ 2 ký tự)…" /></label>
                    {found.length > 0 && (
                        <div className={s.suggest}>
                            {found.map((st) => (
                                <button key={st.id} type="button" onClick={() => { setPicked((p) => ({ ...p, [st.id]: st })); onChange({ ...value, student_ids: Array.from(new Set([...(value.student_ids ?? []), st.id])) }); setQ(''); }}>
                                    <b>{st.full_name}</b><small>{st.code} · {st.class_name ?? 'Chưa xếp lớp'}</small>
                                </button>
                            ))}
                        </div>
                    )}
                    <div className={s.pickedList}>
                        {(value.student_ids ?? []).map((id) => (
                            <span key={id}>{picked[id]?.full_name ?? `HS #${id}`}
                                <button type="button" aria-label="Bỏ" onClick={() => onChange({ ...value, student_ids: (value.student_ids ?? []).filter((x) => x !== id) })}><NIcon name="x" size={14} /></button>
              </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}