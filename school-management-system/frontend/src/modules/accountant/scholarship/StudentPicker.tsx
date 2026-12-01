'use client';
import { useEffect, useRef, useState } from 'react';
import { CONDUCT_TONE, needLabel } from './constants';
import { sch } from './scholarshipService';
import type { StudentHit } from './types';
import { Avatar, Badge, Icon } from './ui';

/** Ô tìm học sinh theo tên hoặc mã, hiển thị lớp, điểm trung bình, hạnh kiểm và diện chính sách. */
export default function StudentPicker({ yearId, value, onChange }: { yearId: number; value: StudentHit | null; onChange: (s: StudentHit | null) => void }) {
    const [q, setQ] = useState('');
    const [hits, setHits] = useState<StudentHit[]>([]);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (q.trim().length < 2) { setHits([]); return; }
        setBusy(true);
        const t = setTimeout(() => { sch.searchStudents(q.trim(), yearId).then(setHits).catch(() => setHits([])).finally(() => setBusy(false)); }, 250);
        return () => clearTimeout(t);
    }, [q, yearId]);
    useEffect(() => {
        const h = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);

    const meta = (s: StudentHit) => (
        <small style={{ color: 'var(--muted)' }}>{s.code} · Lớp {s.class_name} · TB {s.gpa ?? '—'}{s.conduct ? ` · HK ${s.conduct}` : ''}</small>
    );
    if (value) {
        return (
            <div className="sc-item" style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '9px 12px' }}>
                <Avatar name={value.full_name} />
                <div className="grow"><b>{value.full_name}</b><br />{meta(value)}</div>
                {value.need_tag && <Badge tone="info">{needLabel(value.need_tag)}</Badge>}
                {value.conduct && <Badge tone={CONDUCT_TONE[value.conduct] ?? 'mute'}>{value.conduct}</Badge>}
                <button className="sc-x" onClick={() => onChange(null)} aria-label="Chọn lại"><Icon n="x" /></button>
            </div>
        );
    }
    return (
        <div className="sc-picker" ref={box}>
            <input className="sc-input" placeholder="Gõ tên hoặc mã học sinh (tối thiểu 2 ký tự)…" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
            {open && q.trim().length >= 2 && (
                <div className="sc-pop">
                    {busy && <div className="sc-empty" style={{ padding: 14 }}>Đang tìm…</div>}
                    {!busy && !hits.length && <div className="sc-empty" style={{ padding: 14 }}>Không tìm thấy học sinh phù hợp</div>}
                    {hits.map((h) => (
                        <button key={h.id} onClick={() => { onChange(h); setOpen(false); setQ(''); }}>
                            <Avatar name={h.full_name} /><span style={{ flex: 1 }}><b>{h.full_name}</b><br />{meta(h)}</span>
                            {h.need_tag && <Badge tone="info">{needLabel(h.need_tag)}</Badge>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}