'use client';

import { useState } from 'react';
import { api } from './api';
import { ACTION_LABEL, dmyHm } from './format';
import type { TabProps } from './types';
import { Empty, ErrorBox, Loading, Pager, SearchBox, useFetch } from './ui';

export default function LogsTab({ version }: TabProps) {
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const { data, loading, err, reload } = useFetch(() => api.get('logs', { q, page, per_page: 30 }), [q, page, version]);
    return (
        <>
            <div className="as-toolbar"><SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Tìm thao tác, người thực hiện, nội dung…" /></div>
            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    {data.items.length === 0 ? <Empty icon="file" title="Chưa có nhật ký" /> : (
                        <table className="as-table">
                            <thead><tr><th>Thời gian</th><th>Thao tác</th><th>Nội dung</th><th>Người thực hiện</th><th>IP</th></tr></thead>
                            <tbody>{data.items.map((l: any) => (
                                <tr key={l.id}><td className="nowrap">{dmyHm(l.created_at)}</td><td><b>{ACTION_LABEL(l.action)}</b></td><td>{l.detail || '—'}</td><td>{l.actor || '—'}</td><td className="as-muted">{l.ip || ''}</td></tr>
                            ))}</tbody>
                        </table>
                    )}
                </div>
            )}
            {data && <Pager page={data.page} per={data.per_page} total={data.total} onPage={setPage} />}
        </>
    );
}