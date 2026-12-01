'use client';

import { ReactNode } from 'react';
import { Btn } from '../settings/ui';

export interface Filters { year?: string; semester?: string; grade?: string; class_id?: string; subject_id?: string; from?: string; to?: string }

interface Props {
    f: Filters; set: (p: Partial<Filters>) => void; meta: any;
    show: (keyof Filters)[];
    onRefresh: () => void;
    actions?: ReactNode;
}

export default function FilterBar({ f, set, meta, show, onRefresh, actions }: Props) {
    const classes = (meta?.classes || []).filter((c: any) => String(c.school_year_id) === String(f.year) && (!f.grade || String(c.grade) === String(f.grade)));
    return (
        <div className="rp-filters">
            {show.includes('year') && (
                <div className="f"><label>Năm học</label>
                    <select className="st-in" value={f.year || ''} onChange={(e) => set({ year: e.target.value, class_id: '' })}>
                        {(meta?.years || []).map((y: any) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? ' (hiện hành)' : ''}</option>)}
                    </select></div>
            )}
            {show.includes('semester') && (
                <div className="f"><label>Học kỳ</label>
                    <select className="st-in" value={f.semester || '1'} onChange={(e) => set({ semester: e.target.value })}><option value="1">Học kỳ 1</option><option value="2">Học kỳ 2</option></select></div>
            )}
            {show.includes('grade') && (
                <div className="f"><label>Khối</label>
                    <select className="st-in" value={f.grade || ''} onChange={(e) => set({ grade: e.target.value, class_id: '' })}><option value="">Tất cả</option><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select></div>
            )}
            {show.includes('class_id') && (
                <div className="f"><label>Lớp</label>
                    <select className="st-in" value={f.class_id || ''} onChange={(e) => set({ class_id: e.target.value })}><option value="">Tất cả</option>{classes.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            )}
            {show.includes('subject_id') && (
                <div className="f"><label>Môn học</label>
                    <select className="st-in" value={f.subject_id || ''} onChange={(e) => set({ subject_id: e.target.value })}><option value="">Tất cả</option>{(meta?.subjects || []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            )}
            {show.includes('from') && <div className="f"><label>Từ ngày</label><input type="date" className="st-in" value={f.from || ''} onChange={(e) => set({ from: e.target.value })} /></div>}
            {show.includes('to') && <div className="f"><label>Đến ngày</label><input type="date" className="st-in" value={f.to || ''} onChange={(e) => set({ to: e.target.value })} /></div>}
            <span className="grow" />
            <div className="acts">
                <Btn icon="refresh" onClick={onRefresh}>Làm mới</Btn>
                {actions}
            </div>
        </div>
    );
}