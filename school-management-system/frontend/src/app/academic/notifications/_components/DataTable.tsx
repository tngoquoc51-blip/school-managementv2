'use client';

import { ReactNode, useMemo, useState } from 'react';
import { Icon } from './ui';

export interface Col<T> {
    key: string; label: string; align?: 'left' | 'right' | 'center'; width?: number | string;
    render?: (row: T) => ReactNode; sort?: (row: T) => string | number | null; hide?: boolean;
}

/** Bảng dữ liệu: tìm kiếm, sắp xếp theo cột, phân trang, bấm dòng để mở chi tiết. */
export function DataTable<T extends { id?: number | string }>({ cols, rows, search, searchPlaceholder = 'Tìm nhanh…', pageSize = 12, onRow, empty = 'Không có dữ liệu', toolbar, dense, rowClass }: {
    cols: Col<T>[]; rows: T[]; search?: (row: T) => string; searchPlaceholder?: string; pageSize?: number; onRow?: (row: T) => void; empty?: string; toolbar?: ReactNode; dense?: boolean; rowClass?: (row: T) => string;
}) {
    const [q, setQ] = useState('');
    const [sortKey, setSortKey] = useState<string | null>(null);
    const [dir, setDir] = useState<1 | -1>(1);
    const [page, setPage] = useState(0);

    const filtered = useMemo(() => {
        const s = q.trim().toLowerCase();
        return s && search ? rows.filter((r) => search(r).toLowerCase().includes(s)) : rows;
    }, [rows, q, search]);

    const sorted = useMemo(() => {
        const c = cols.find((x) => x.key === sortKey);
        if (!c?.sort) return filtered;
        const f = c.sort;
        return [...filtered].sort((a, b) => {
            const x = f(a), y = f(b);
            if (x == null && y == null) return 0;
            if (x == null) return 1;
            if (y == null) return -1;
            return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi')) * dir;
        });
    }, [filtered, cols, sortKey, dir]);

    const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
    const cur = Math.min(page, pages - 1);
    const view = sorted.slice(cur * pageSize, cur * pageSize + pageSize);

    return (
        <div className="an-table">
            {(search || toolbar) && (
                <div className="an-table-bar">
                    {search && <label className="an-search"><Icon n="search" s={16} /><input value={q} placeholder={searchPlaceholder} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></label>}
                    <span className="an-table-n">{sorted.length} dòng</span>
                    {toolbar}
                </div>
            )}
            <div className="an-table-wrap">
                <table className={dense ? 'dense' : ''}>
                    <thead>
                    <tr>{cols.filter((c) => !c.hide).map((c) => (
                        <th key={c.key} style={{ textAlign: c.align || 'left', width: c.width }} className={c.sort ? 'sortable' : ''}
                            onClick={() => { if (!c.sort) return; if (sortKey === c.key) setDir((d) => (d === 1 ? -1 : 1)); else { setSortKey(c.key); setDir(1); } }}>
                            {c.label}{sortKey === c.key && <i className="an-sort">{dir === 1 ? '▲' : '▼'}</i>}
                        </th>
                    ))}</tr>
                    </thead>
                    <tbody>
                    {view.map((r, i) => (
                        <tr key={r.id ?? i} className={`${onRow ? 'click' : ''} ${rowClass?.(r) || ''}`} onClick={() => onRow?.(r)}>
                            {cols.filter((c) => !c.hide).map((c) => <td key={c.key} style={{ textAlign: c.align || 'left' }}>{c.render ? c.render(r) : String((r as any)[c.key] ?? '—')}</td>)}
                        </tr>
                    ))}
                    {!view.length && <tr><td colSpan={cols.length} className="an-table-empty">{empty}</td></tr>}
                    </tbody>
                </table>
            </div>
            {pages > 1 && (
                <div className="an-pager">
                    <button disabled={cur === 0} onClick={() => setPage(cur - 1)} aria-label="Trang trước"><Icon n="chevL" s={16} /></button>
                    <span>Trang {cur + 1}/{pages}</span>
                    <button disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} aria-label="Trang sau"><Icon n="chevR" s={16} /></button>
                </div>
            )}
        </div>
    );
}