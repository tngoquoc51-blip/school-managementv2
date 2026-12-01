'use client';

import { useCallback, useEffect, useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Confirm, Empty, ErrorBox, Pager, Skeleton, useAsync, useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { Ic, PtsChip, SearchBox, StatTabs, Tone, errText, useDebounced } from '../components/bits';
import { useCp } from '../ctx';
import { E_STATUS, GROUP, GROUP_KEYS, P_STATUS, fmtD, pts } from '../format';
import type { EntriesPage, EntryRow } from '../types';

export default function EntriesTab() {
    const cp = useCp(); const toast = useToast();
    const [status, setStatus] = useState('');
    const [q, setQ] = useState(''); const dq = useDebounced(q);
    const [classId, setClassId] = useState(''); const [group, setGroup] = useState(''); const [kind, setKind] = useState('');
    const [page, setPage] = useState(1);
    const [rej, setRej] = useState<EntryRow | null>(null);
    const [del, setDel] = useState<EntryRow | null>(null);
    const [bulk, setBulk] = useState(false);
    const [busy, setBusy] = useState(false);
    const st = useAsync<EntriesPage>();
    const open = cp.period?.status === 'open';

    const load = useCallback(() => st.run(() => cpApi.entries({ period_id: cp.periodId, status, q: dq, class_id: classId, group, kind, page, per_page: 20 })), [cp.periodId, status, dq, classId, group, kind, page]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (cp.periodId) load(); }, [load, cp.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => setPage(1), [status, dq, classId, group, kind, cp.periodId]);

    const act = async (fn: () => Promise<{ message: string }>) => {
        setBusy(true);
        try { const r = await fn(); toast('ok', r.message); cp.reloadAll(); } catch (e) { toast('err', errText(e)); } finally { setBusy(false); }
    };
    const d = st.data;
    if (!cp.periodId) return <div className={s.card}><Empty icon="trophy" title="Chưa có kỳ thi đua" /></div>;

    return (
        <div className={s.stack}>
            <div className={c.toolbar}>
                <StatTabs value={status} onChange={setStatus} items={[['', 'Tất cả', d ? d.counts.pending + d.counts.approved + d.counts.rejected : 0], ['pending', 'Chờ duyệt', d?.counts.pending], ['approved', 'Đã duyệt', d?.counts.approved], ['rejected', 'Từ chối', d?.counts.rejected]]} />
                <div className={c.right} />
                {open && (d?.counts.pending ?? 0) > 0 && <button className={s.btn} disabled={busy} onClick={() => setBulk(true)}><Ic name="check" size={15} /> Duyệt tất cả ({d?.counts.pending})</button>}
                {open && <button className={`${s.btn} ${s.primary}`} onClick={() => cp.newEntry()}><Ic name="plus" size={15} /> Ghi nhận điểm</button>}
            </div>
            <div className={c.toolbar}>
                <SearchBox value={q} onChange={setQ} placeholder="Tìm theo lớp, tiêu chí, ghi chú, người ghi…" />
                <select className={s.field} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Lớp"><option value="">Mọi lớp</option>{cp.lk.classes.map((x) => <option key={x.id} value={x.id}>Lớp {x.name}</option>)}</select>
                <select className={s.field} value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Nhóm"><option value="">Mọi nhóm</option>{GROUP_KEYS.map((g) => <option key={g} value={g}>{GROUP[g].label}</option>)}</select>
                <select className={s.field} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Loại"><option value="">Cộng và trừ</option><option value="plus">Chỉ cộng điểm</option><option value="minus">Chỉ trừ điểm</option></select>
            </div>
            {!open && <div className={c.note}>Kỳ này đang ở trạng thái <b>{cp.period ? P_STATUS[cp.period.status].label : ''}</b> nên không thể thêm, sửa hay duyệt bản ghi. Vào mục <b>Kỳ thi đua</b> để mở lại kỳ nếu cần chỉnh sửa.</div>}

            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={380} /> : d.items.length === 0 ? <div className={s.card}><Empty icon="list" title="Không có bản ghi phù hợp" hint="Thử đổi bộ lọc hoặc ghi nhận điểm mới." /></div> : (
                <div className={s.card} style={{ padding: 0 }}>
                    <div className={s.tableWrap} style={{ border: 0 }}>
                        <table className={s.table}>
                            <thead><tr><th>Ngày</th><th>Lớp</th><th>Tiêu chí &amp; ghi chú</th><th>Điểm</th><th>Người ghi</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {d.items.map((e) => (
                                <tr key={e.id}>
                                    <td>{fmtD(e.event_date)}</td>
                                    <td><button className={s.linkBtn} onClick={() => cp.openClass(e.class_id)}><b>Lớp {e.class_name}</b></button></td>
                                    <td style={{ maxWidth: 380 }}>
                                        <div className={c.tdMain}>{e.criterion} {e.source === 'auto' && <Tone tone="info">Tự động</Tone>}</div>
                                        <div className={c.tdSub}>{GROUP[e.group_key].label}{e.note ? ` · ${e.note}` : ''}</div>
                                        {e.reject_reason && <div className={c.tdSub} style={{ color: 'var(--crit)' }}>Từ chối: {e.reject_reason}</div>}
                                    </td>
                                    <td><PtsChip v={e.points} text={pts(e.points)} /></td>
                                    <td><div className={c.tdSub}>{e.recorded_by ?? '—'}</div>{e.approved_by && <div className={c.tdSub}>Duyệt: {e.approved_by}</div>}</td>
                                    <td><Tone tone={E_STATUS[e.status].tone}>{E_STATUS[e.status].label}</Tone></td>
                                    <td>
                                        {open && (
                                            <div className={c.rowActions}>
                                                {e.status !== 'approved' && <button className={`${s.btn} ${s.sm} ${s.primary}`} disabled={busy} onClick={() => act(() => cpApi.approveEntry(e.id))}>Duyệt</button>}
                                                {e.status === 'pending' && <button className={`${s.btn} ${s.sm}`} disabled={busy} onClick={() => setRej(e)}>Từ chối</button>}
                                                {e.source === 'manual' && <button className={s.iconBtn} title="Sửa" onClick={() => cp.editEntry({ id: e.id, class_id: e.class_id, class_name: e.class_name, criterion_id: e.criterion_id, points: e.points, event_date: e.event_date, note: e.note })}><Ic name="edit" size={15} /></button>}
                                                {e.source === 'manual' && <button className={s.iconBtn} title="Xoá" onClick={() => setDel(e)}><Ic name="trash" size={15} /></button>}
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                    <Pager page={d.page} last={d.last_page} total={d.total} per={d.per_page} onPage={setPage} />
                </div>
            )}

            {rej && <Confirm title={`Từ chối bản ghi của lớp ${rej.class_name}`} body={`${rej.criterion} (${pts(rej.points)} điểm). Bản ghi bị từ chối sẽ không được tính vào xếp hạng.`} danger confirmText="Từ chối" input={{ label: 'Lý do từ chối (bắt buộc)', required: true }} onCancel={() => setRej(null)} onOk={(t) => { const e = rej; setRej(null); act(() => cpApi.rejectEntry(e.id, t)); }} />}
            {del && <Confirm title="Xoá bản ghi này?" body={`Lớp ${del.class_name} · ${del.criterion} (${pts(del.points)} điểm). Thao tác không hoàn tác được.`} danger confirmText="Xoá" onCancel={() => setDel(null)} onOk={() => { const e = del; setDel(null); act(() => cpApi.deleteEntry(e.id)); }} />}
            {bulk && <Confirm title={`Duyệt ${d?.counts.pending ?? 0} bản ghi đang chờ?`} body="Tất cả bản ghi chờ duyệt của kỳ sẽ được tính vào điểm xếp hạng." confirmText="Duyệt tất cả" onCancel={() => setBulk(false)} onOk={() => { setBulk(false); act(() => cpApi.bulkApprove(cp.periodId)); }} />}
        </div>
    );
}