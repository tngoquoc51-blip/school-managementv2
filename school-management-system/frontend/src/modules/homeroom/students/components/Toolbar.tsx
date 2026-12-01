'use client';

import s from '../students.module.css';
import { QUICK_FILTERS, RANK_META, SORTS } from '../format';
import type { ListQuery, Rank } from '../types';
import { Icon } from '../ui';

interface Props {
    q: string;
    query: ListQuery;
    view: 'table' | 'cards';
    exporting: boolean;
    selected: number;
    onQ: (v: string) => void;
    onPatch: (p: Partial<ListQuery>) => void;
    onView: (v: 'table' | 'cards') => void;
    onExport: () => void;
    onReset: () => void;
    onRefresh: () => void;
    loading: boolean;
}

export default function Toolbar({ q, query, view, exporting, selected, onQ, onPatch, onView, onExport, onReset, onRefresh, loading }: Props) {
    const dirty = !!(q || query.gender || query.filter || query.rank || query.sort !== 'name');

    return (
        <section className={s.toolbar}>
            <div className={s.toolRow}>
                <label className={s.search}>
                    <Icon name="search" size={17} />
                    <input
                        type="search"
                        value={q}
                        onChange={(e) => onQ(e.target.value)}
                        placeholder="Tìm theo tên hoặc mã học sinh (gõ không dấu cũng được)…"
                        aria-label="Tìm học sinh"
                    />
                </label>

                <select className={s.select} value={query.gender} onChange={(e) => onPatch({ gender: e.target.value as ListQuery['gender'] })} aria-label="Giới tính">
                    <option value="">Mọi giới tính</option>
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                </select>

                <select className={s.select} value={query.rank} onChange={(e) => onPatch({ rank: e.target.value as '' | Rank })} aria-label="Học lực">
                    <option value="">Mọi học lực</option>
                    {(Object.keys(RANK_META) as Rank[]).map((k) => <option key={k} value={k}>{RANK_META[k].label}</option>)}
                </select>

                <select className={s.select} value={query.sort} onChange={(e) => onPatch({ sort: e.target.value })} aria-label="Sắp xếp">
                    {SORTS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>

                <div className={s.seg} role="group" aria-label="Kiểu hiển thị">
                    <button type="button" className={view === 'table' ? s.segOn : ''} onClick={() => onView('table')} title="Dạng bảng" aria-pressed={view === 'table'}><Icon name="list" size={16} /></button>
                    <button type="button" className={view === 'cards' ? s.segOn : ''} onClick={() => onView('cards')} title="Dạng thẻ" aria-pressed={view === 'cards'}><Icon name="grid" size={16} /></button>
                </div>

                <button type="button" className={s.btnGhost} onClick={onRefresh} disabled={loading} title="Tải lại danh sách">
                    <Icon name="refresh" size={16} />
                </button>
                <button type="button" className={s.btnPrimary} onClick={onExport} disabled={exporting}>
                    <Icon name="download" size={16} />
                    {exporting ? 'Đang xuất…' : selected ? `Xuất ${selected} học sinh` : 'Xuất CSV'}
                </button>
            </div>

            <div className={s.chipRow}>
                {QUICK_FILTERS.map((f) => (
                    <button
                        key={f.key || 'all'}
                        type="button"
                        className={`${s.chip} ${query.filter === f.key ? s.chipOn : ''}`}
                        onClick={() => onPatch({ filter: f.key })}
                        aria-pressed={query.filter === f.key}
                    >
                        {f.label}
                    </button>
                ))}
                {dirty && (
                    <button type="button" className={s.chipReset} onClick={onReset}>
                        <Icon name="close" size={13} />Xóa bộ lọc
                    </button>
                )}
            </div>
        </section>
    );
}