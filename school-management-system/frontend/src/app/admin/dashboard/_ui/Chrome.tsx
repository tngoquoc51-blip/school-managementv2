'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { dx, useDx, ago } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Drawer, LevelPill } from './kit';
import { StudentProfile } from './StudentProfile';

export const PAGES = [
    { href: '/admin/dashboard', label: 'Tổng quan', hint: 'Bản đồ 18 lớp, việc cần xử lý' },
    { href: '/admin/dashboard/lop', label: 'Lớp học', hint: '18 lớp, sĩ số, điểm, chuyên cần' },
    { href: '/admin/dashboard/gvcn', label: 'Giáo viên chủ nhiệm', hint: '18 GVCN và kết quả lớp' },
    { href: '/admin/dashboard/hoc-sinh', label: 'Học sinh', hint: 'Tra cứu 720 học sinh' },
    { href: '/admin/dashboard/hoc-luc', label: 'Học lực', hint: 'Phân bố, môn học, xếp hạng' },
    { href: '/admin/dashboard/diem-danh', label: 'Điểm danh', hint: 'Chuyên cần, bản đồ nhiệt' },
    { href: '/admin/dashboard/hoc-phi', label: 'Học phí', hint: 'Thu, nợ, tuổi nợ' },
    { href: '/admin/dashboard/ky-luat', label: 'Kỷ luật & thi đua', hint: 'Vi phạm, khen thưởng' },
    { href: '/admin/dashboard/canh-bao', label: 'Cảnh báo & bảo mật', hint: 'Cảnh báo, tài khoản' },
    { href: '/admin/dashboard/he-thong', label: 'Sức khỏe hệ thống', hint: 'CSDL, sao lưu, cấu hình' },
    { href: '/admin/dashboard/kiem-tra-du-lieu', label: 'Kiểm tra dữ liệu', hint: 'Trùng lặp, sai lệch' },
];

export function Palette() {
    const { searchOpen, closeSearch, q, openStudent } = useDash();
    const router = useRouter();
    const [text, setText] = useState('');
    const [res, setRes] = useState<any>(null);
    const [sel, setSel] = useState(0);
    const ref = useRef<HTMLInputElement>(null);

    useEffect(() => { if (searchOpen) { setText(''); setRes(null); setSel(0); setTimeout(() => ref.current?.focus(), 30); } }, [searchOpen]);
    useEffect(() => {
        if (text.trim().length < 2) { setRes(null); return; }
        const t = setTimeout(() => { dx('search', { query: { ...q, q: text.trim() } }).then((r) => setRes(r.data)).catch(() => setRes(null)); }, 220);
        return () => clearTimeout(t);
    }, [text, q.year, q.semester]);

    const items: { key: string; label: React.ReactNode; hint?: string; run: () => void; group: string }[] = [];
    if (res) {
        res.students.forEach((s: any) => items.push({ group: 'Học sinh', key: 's' + s.id, label: <><b>{s.name}</b> <span className="dx-muted">{s.code}</span></>, hint: `Lớp ${s.class_name}`, run: () => openStudent(s.id) }));
        res.classes.forEach((c: any) => items.push({ group: 'Lớp', key: 'c' + c.id, label: <><b>{c.name}</b> <span className="dx-muted">GVCN {c.gvcn}</span></>, hint: `${c.size} học sinh`, run: () => router.push(`/admin/dashboard/lop/${c.id}`) }));
        res.teachers.forEach((t: any) => items.push({ group: 'Giáo viên', key: 't' + t.id, label: <><b>{t.name}</b> <span className="dx-muted">{t.code}</span></>, hint: t.homeroom_class ? `GVCN ${t.homeroom_class}` : t.subject, run: () => router.push('/admin/dashboard/gvcn') }));
    } else {
        PAGES.filter((p) => !text || p.label.toLowerCase().includes(text.toLowerCase())).forEach((p) => items.push({ group: 'Đi tới', key: p.href, label: <b>{p.label}</b>, hint: p.hint, run: () => router.push(p.href) }));
    }
    if (!searchOpen) return null;
    const go = (i: number) => { const it = items[i]; if (it) { closeSearch(); it.run(); } };
    let last = '';
    return (
        <div className="dx-pal" onKeyDown={(e) => {
            if (e.key === 'Escape') closeSearch();
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
            if (e.key === 'Enter') go(sel);
        }}>
            <div className="dx-scrim" onClick={closeSearch} />
            <div className="dx-pal-box" role="dialog" aria-label="Tìm nhanh">
                <input ref={ref} value={text} onChange={(e) => { setText(e.target.value); setSel(0); }} placeholder="Tìm học sinh (tên, mã), lớp, giáo viên hoặc chức năng…" />
                <div className="dx-pal-list">
                    {items.length === 0 && <div className="dx-empty">{text.length < 2 ? 'Gõ ít nhất 2 ký tự' : 'Không tìm thấy kết quả'}</div>}
                    {items.map((it, i) => { const h = it.group !== last ? <h3 key={'h' + it.group}>{it.group}</h3> : null; last = it.group; return <React.Fragment key={it.key}>{h}<button className={i === sel ? 'on' : ''} onMouseEnter={() => setSel(i)} onClick={() => go(i)}>{it.label}<small>{it.hint}</small></button></React.Fragment>; })}
                </div>
            </div>
        </div>
    );
}

export function Bell() {
    const { q } = useDash();
    const [open, setOpen] = useState(false);
    const { data } = useDx<any>('feed', q, { every: 60000 });
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => { const f = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f); }, []);
    const n = data?.items?.length || 0;
    return (
        <div className="dx-bell-wrap" ref={ref}>
            <button className="dx-iconbtn" onClick={() => setOpen((o) => !o)} aria-label="Thông báo" aria-expanded={open}>
                <svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0112 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 004 0" /></svg>{n > 0 && <span className="dot">{n}</span>}
            </button>
            {open && (
                <div className="dx-bell"><header><span>Việc cần chú ý</span><span className="dx-muted" style={{ fontWeight: 500, fontSize: 12 }}>cập nhật mỗi phút</span></header>
                    {n === 0 ? <div className="dx-empty">Không có việc tồn đọng 🎉</div> : <ul className="dx-todo">{data.items.map((i: any) => <li key={i.key}><Link href={i.href} onClick={() => setOpen(false)} className={i.level}><span className="bar" /><span><b>{i.title}</b><span className="d">{i.detail}</span></span><span className="c">{i.count}</span></Link></li>)}</ul>}
                </div>
            )}
        </div>
    );
}

export function Toasts() {
    const { toasts } = useDash();
    return <div className="dx-toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`dx-toast ${t.kind === 'ok' ? '' : t.kind}`}>{t.text}</div>)}</div>;
}

export function StudentDrawer() {
    const { studentId, openStudent } = useDash();
    return <Drawer open={studentId !== null} onClose={() => openStudent(null)} title="Hồ sơ theo dõi học lực" wide>{studentId !== null && <StudentProfile id={studentId} />}</Drawer>;
}