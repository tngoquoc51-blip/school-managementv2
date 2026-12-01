'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { Badge, EmptyState, ErrorState, Pagination, SkeletonRows, formatDateTime } from '@/modules/admin/categories/components/ui';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../cashbook.module.css';
import { cashApi, errorMessage } from '../cashApi';
import type { AuditRow, Meta } from '../types';
import CIcon from '../components/CIcon';

const ENT: Record<string, string> = { voucher: 'Phiếu thu/chi', account: 'Tài khoản quỹ', category: 'Hạng mục', shift: 'Ca thu', count: 'Kiểm kê', payment: 'Học phí', budget: 'Hạn mức' };
const ACT: Record<string, { l: string; t: 'success' | 'info' | 'danger' | 'warning' | 'violet' | 'neutral' }> = {
    create: { l: 'Tạo', t: 'success' }, update: { l: 'Sửa', t: 'info' }, submit: { l: 'Gửi duyệt', t: 'violet' }, approve: { l: 'Duyệt', t: 'success' }, reject: { l: 'Từ chối', t: 'danger' }, void: { l: 'Hủy', t: 'danger' },
    remove: { l: 'Xóa', t: 'danger' }, open: { l: 'Mở ca', t: 'info' }, close: { l: 'Chốt ca', t: 'violet' }, count: { l: 'Kiểm kê', t: 'warning' }, confirm: { l: 'Xác nhận thu', t: 'success' }, lock: { l: 'Tắt', t: 'warning' }, unlock: { l: 'Bật', t: 'success' },
};

export default function AuditView({ refreshKey }: { refreshKey: number }) {
    const [rows, setRows] = useState<AuditRow[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [entity, setEntity] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [per, setPer] = useState(20);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const dq = useDebounce(q, 300);

    const load = useCallback(() => {
        setLoading(true); setErr(null);
        cashApi.audit({ entity, search: dq, page, per_page: per }).then((r) => { setRows(r.items); setMeta(r.meta); }).catch((e) => setErr(errorMessage(e))).finally(() => setLoading(false));
    }, [entity, dq, page, per]);
    useEffect(load, [load, refreshKey]);

    return (
        <section className={c.panel}>
            <div className={c.toolbar}>
                <label className={c.search} style={{ flex: 1 }}><CIcon name="search" size={18} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Tìm theo số phiếu, nội dung, người thao tác…" /></label>
                <select className={c.select} value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }}><option value="">Mọi đối tượng</option>{Object.entries(ENT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </div>
            {err ? <ErrorState message={err} onRetry={load} /> : loading ? <table className={c.table}><tbody><SkeletonRows rows={8} cols={5} /></tbody></table> : rows.length === 0 ? <EmptyState icon="history" title="Chưa có nhật ký" /> : (
                <>
                    <div className={c.tableWrap}><table className={c.table}>
                        <thead><tr><th>Thời gian</th><th>Người thao tác</th><th>Đối tượng</th><th>Hành động</th><th>Chi tiết</th></tr></thead>
                        <tbody>{rows.map((r) => (
                            <tr key={r.id}><td>{formatDateTime(r.created_at)}</td><td><b>{r.actor}</b></td>
                                <td>{ENT[r.entity] ?? r.entity}<br /><small className={s.muted}>{r.label}</small></td>
                                <td><Badge tone={(ACT[r.action] ?? { t: 'neutral' }).t}>{(ACT[r.action] ?? { l: r.action }).l}</Badge></td><td className={s.tdMain}><small>{r.detail ?? '—'}</small></td></tr>
                        ))}</tbody></table></div>
                    {meta && <Pagination meta={meta} onPage={setPage} onPerPage={(v) => { setPer(v); setPage(1); }} />}
                </>
            )}
        </section>
    );
}