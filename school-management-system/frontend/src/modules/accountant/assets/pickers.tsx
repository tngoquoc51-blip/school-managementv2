'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { ASSET_STATUS, vnd } from './format';
import type { Asset } from './types';
import { Badge, Icon } from './ui';

/** Ô tìm & chọn tài sản (gọi API khi gõ, hiển thị tối đa 8 kết quả). */
export function AssetPicker({ value, onChange, exclude, statuses, placeholder }: {
    value: Asset | null; onChange: (a: Asset | null) => void; exclude?: string[]; statuses?: string[]; placeholder?: string;
}) {
    const [q, setQ] = useState('');
    const [list, setList] = useState<Asset[]>([]);
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const t = setTimeout(() => {
            api.get('assets', { q, per_page: 8 }).then((r) => setList((r.items as Asset[]).filter((a) => !(exclude || ['liquidated']).includes(a.status) && (!statuses || statuses.includes(a.status))))).catch(() => setList([]));
        }, 250);
        return () => clearTimeout(t);
    }, [q, open]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const h = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);

    if (value) {
        return (
            <div className="as-input" style={{ display: 'flex', alignItems: 'center', gap: '.6em', background: 'var(--as-brand-soft)', borderColor: 'transparent' }}>
                <span className="as-code">{value.code}</span><b style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value.name}</b>
                <button type="button" className="as-icon-btn" onClick={() => onChange(null)} aria-label="Bỏ chọn"><Icon name="close" size={14} /></button>
            </div>
        );
    }
    return (
        <div ref={box} style={{ position: 'relative' }}>
            <div className="as-search" style={{ minWidth: 0 }}><Icon name="search" size={16} />
                <input value={q} placeholder={placeholder || 'Gõ mã hoặc tên tài sản…'} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} /></div>
            {open && (
                <div className="as-alerts" style={{ width: '100%', top: 'calc(100% + .3em)', maxHeight: '18em' }}>
                    {list.length === 0 ? <div className="as-alert-empty">Không có tài sản phù hợp</div> : list.map((a) => (
                        <button type="button" key={a.id} className="as-alert" onClick={() => { onChange(a); setOpen(false); setQ(''); }}>
                            <span style={{ flex: 1, minWidth: 0 }}><b>{a.name}</b><small>{a.code} · {a.room_name || a.department_name || 'Chưa có nơi đặt'} · {vnd(a.purchase_cost)}</small></span>
                            <Badge tone={ASSET_STATUS[a.status]?.tone}>{ASSET_STATUS[a.status]?.label}</Badge>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}