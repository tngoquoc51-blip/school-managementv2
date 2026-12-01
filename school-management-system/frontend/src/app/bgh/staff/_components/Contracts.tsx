'use client';

import { useCallback, useEffect, useState } from 'react';
import { hr } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { Contract, Employee, Options } from '../_lib/types';
import { CONTRACT_TONE, daysLeftText, daysTone, dmy, todayStr } from '../_lib/util';
import FieldsModal from './FieldsModal';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';

interface Props { opts: Options; people: Employee[]; tick: number; onOpen: (id: number) => void; onChanged: () => void }

export default function Contracts({ opts, people, tick, onOpen, onChanged }: Props) {
    const { toast, ask } = useFeedback();
    const [tab, setTab] = useState<'active' | 'expiring' | 'expired' | 'terminated' | ''>('active');
    const [q, setQ] = useState('');
    const [rows, setRows] = useState<Contract[] | null>(null);
    const [sum, setSum] = useState<Record<string, number>>({});
    const [modal, setModal] = useState<null | { kind: 'new' } | { kind: 'renew'; c: Contract }>(null);

    const load = useCallback(() => {
        hr.contracts({ status: tab === 'expiring' ? '' : tab, expiring: tab === 'expiring', q }).then((r) => { setRows(r.rows); setSum(r.summary); }).catch((e) => { setRows([]); toast({ tone: 'error', title: 'Không tải được hợp đồng', text: e.message }); });
    }, [tab, q, toast]);
    useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load, tick]);
    const done = () => { load(); onChanged(); };

    const terminate = async (c: Contract) => {
        const r = await ask({ title: 'Chấm dứt hợp đồng?', text: `${c.full_name} · ${opts.contract_types[c.type]}`, tone: 'danger', ok: 'Chấm dứt', reason: { label: 'Lý do chấm dứt', required: true } });
        if (r === null) return;
        try { await hr.terminateContract(c.id, { note: r }); toast({ tone: 'success', title: 'Đã chấm dứt hợp đồng' }); done(); } catch (e: any) { toast({ tone: 'error', title: 'Không thực hiện được', text: e.message }); }
    };

    return (
        <div className="hr-card">
            <div className="hr-rooms-bar">
                <div className="hr-seg">{([['active', 'Đang hiệu lực'], ['expiring', 'Sắp hết hạn'], ['expired', 'Đã hết hạn'], ['terminated', 'Đã chấm dứt'], ['', 'Tất cả']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{k && k !== 'expiring' && sum[k] !== undefined ? ` (${sum[k]})` : ''}</button>)}</div>
                <label className="hr-search sm"><Icon n="search" s={15} /><input value={q} placeholder="Tìm theo tên, mã HĐ…" onChange={(e) => setQ(e.target.value)} /></label>
                <button className="hr-btn" style={{ marginLeft: 'auto' }} onClick={() => setModal({ kind: 'new' })}><Icon n="plus" s={16} />Lập hợp đồng</button>
            </div>
            {rows === null ? <Skel rows={4} h={56} /> : !rows.length ? <Empty icon="doc" title="Không có hợp đồng" text="Chưa có dữ liệu phù hợp bộ lọc." /> : (
                <div className="hr-tbl-wrap">
                    <table className="hr-tbl static">
                        <thead><tr><th>Nhân sự</th><th>Loại hợp đồng</th><th>Hiệu lực</th><th>Hệ số</th><th>Tình trạng</th><th /></tr></thead>
                        <tbody>{rows.map((c) => (
                            <tr key={c.id}>
                                <td><button className="hr-tcell" onClick={() => onOpen(c.employee_id)}><Avatar name={c.full_name ?? '?'} size={32} /><div><b>{c.full_name}</b><small>{c.emp_position || c.department}</small></div></button></td>
                                <td>{opts.contract_types[c.type]}<small className="d">{c.code}</small></td>
                                <td>{dmy(c.start_date)} → {c.end_date ? dmy(c.end_date) : 'Không thời hạn'}</td>
                                <td>{c.salary_coef ?? '—'}</td>
                                <td><Badge tone={CONTRACT_TONE[c.status]}>{opts.contract_statuses[c.status]}</Badge>{c.status === 'active' && c.end_date && <Badge tone={daysTone(c.days_left)}>{daysLeftText(c.days_left)}</Badge>}</td>
                                <td className="hr-act-cell">{c.status !== 'terminated' && c.end_date !== null && <button className="hr-btn ghost sm" onClick={() => setModal({ kind: 'renew', c })}><Icon n="repeat" s={14} />Gia hạn</button>}{c.status === 'active' && <button className="hr-btn danger sm" onClick={() => terminate(c)}>Chấm dứt</button>}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            )}
            {modal?.kind === 'new' && <FieldsModal title="Lập hợp đồng mới" sub="Hợp đồng đang hiệu lực trước đó sẽ chuyển sang “Đã hết hạn”." ok="Lập hợp đồng" onClose={() => setModal(null)}
                                                   fields={[
                                                       { key: 'employee_id', label: 'Nhân sự', type: 'select', required: true, full: true, options: people.map((p) => [String(p.id), `${p.full_name} — ${p.position ?? ''}`] as [string, string]) },
                                                       { key: 'type', label: 'Loại hợp đồng', type: 'select', required: true, options: Object.entries(opts.contract_types) }, { key: 'code', label: 'Số hợp đồng', placeholder: 'VD: 12/2026/HĐLĐ' },
                                                       { key: 'start_date', label: 'Ngày bắt đầu', type: 'date', required: true }, { key: 'end_date', label: 'Ngày kết thúc (nếu có thời hạn)', type: 'date' },
                                                       { key: 'salary_coef', label: 'Hệ số lương', type: 'number', step: '0.01' }, { key: 'note', label: 'Ghi chú' },
                                                   ]} initial={{ start_date: todayStr(), type: 'fixed_term' }}
                                                   onSubmit={async (v) => { await hr.addContract(Number(v.employee_id), { type: v.type, code: v.code || null, start_date: v.start_date, end_date: v.end_date || null, salary_coef: v.salary_coef || null, note: v.note || null }); toast({ tone: 'success', title: 'Đã lập hợp đồng mới' }); setModal(null); done(); }} />}
            {modal?.kind === 'renew' && <FieldsModal title="Gia hạn hợp đồng" sub={`${modal.c.full_name} · hiện hết hạn ${dmy(modal.c.end_date)}`} ok="Gia hạn" onClose={() => setModal(null)}
                                                     fields={[{ key: 'end_date', label: 'Hạn mới', type: 'date', required: true, full: true }, { key: 'note', label: 'Ghi chú', full: true }]}
                                                     onSubmit={async (v) => { await hr.renewContract(modal.c.id, { end_date: v.end_date, note: v.note || null }); toast({ tone: 'success', title: 'Đã gia hạn hợp đồng', text: `Hạn mới: ${dmy(v.end_date)}` }); setModal(null); done(); }} />}
        </div>
    );
}