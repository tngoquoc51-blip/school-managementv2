'use client';

import { useCallback, useEffect, useState } from 'react';
import a from '../attendance.module.css';
import { Badge, Empty, Spinner } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { CASE_STATUS, dmy, LEVEL, REASONS } from '../format';
import { Ico, StatCard } from '../ui';
import type { CaseRow } from '../types';
import { CaseDialog } from '../components/dialogs';

export default function CasesTab({ version, students, onChanged, onOpen, openNew }: {
    version: number; students: { id: number; name: string; code: string }[]; onChanged: () => void; onOpen: (id: number) => void; openNew: number;
}) {
    const n = useNotify();
    const [rows, setRows] = useState<CaseRow[] | null>(null);
    const [status, setStatus] = useState('');
    const [edit, setEdit] = useState<CaseRow | 'new' | null>(null);

    const load = useCallback(async () => {
        try { setRows((await attApi.cases()).data); } catch (e) { n.error(errText(e)); setRows([]); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { load(); }, [load, version]);
    useEffect(() => { if (openNew > 0) setEdit('new'); }, [openNew]);

    const move = async (c: CaseRow, st: string) => {
        try { await attApi.caseUpdate(c.id, { status: st }); n.success(st === 'resolved' ? 'Đã đánh dấu xử lý xong.' : 'Đã cập nhật trạng thái.'); await load(); onChanged(); } catch (e) { n.error(errText(e)); }
    };
    const del = async (c: CaseRow) => {
        if (!(await n.confirm({ title: 'Xóa hồ sơ theo dõi?', text: `“${c.title}” của ${c.full_name} sẽ bị xóa vĩnh viễn.`, confirmLabel: 'Xóa', danger: true }))) return;
        try { await attApi.caseDelete(c.id); n.success('Đã xóa hồ sơ.'); await load(); onChanged(); } catch (e) { n.error(errText(e)); }
    };

    if (!rows) return <Spinner label="Đang tải hồ sơ…" />;
    const list = rows.filter((r) => !status || r.status === status);
    const today = new Date().toISOString().slice(0, 10);

    return (
        <>
            <div className={a.stats}>
                {(['open', 'monitoring', 'resolved'] as const).map((k) => (
                    <StatCard key={k} icon={k === 'resolved' ? 'check' : k === 'open' ? 'alert' : 'eye'} tone={CASE_STATUS[k].tone} value={rows.filter((r) => r.status === k).length} label={CASE_STATUS[k].label} onClick={() => setStatus(status === k ? '' : k)} active={status === k} />
                ))}
                <StatCard icon="clock" tone="bad" value={rows.filter((r) => r.status !== 'resolved' && r.due_date && r.due_date < today).length} label="Quá hạn xử lý" />
            </div>
            <section className={a.panel}>
                <div className={a.panelHead}>
                    <div><h3>Hồ sơ theo dõi chuyên cần</h3><span className={a.sub}>Theo dõi từng trường hợp vắng nhiều, đi muộn, trốn tiết đến khi xử lý xong</span></div>
                    <button type="button" className={a.btnPrimary} onClick={() => setEdit('new')}><Ico name="plus" size={16} /> Mở hồ sơ mới</button>
                </div>
                {list.length === 0 ? <Empty icon="archive" title="Chưa có hồ sơ nào" text="Mở hồ sơ để ghi nhận kế hoạch hỗ trợ học sinh." /> : (
                    <div className={a.cases}>
                        {list.map((c) => (
                            <article key={c.id} className={`${a.caseCard} ${a['case_' + c.priority]}`}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                                    <button type="button" className={a.who} onClick={() => onOpen(c.student_id)}><span><b>{c.full_name}</b><small>{c.code}</small></span></button>
                                    <span style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                        <Badge tone={LEVEL[c.priority].tone}>{LEVEL[c.priority].label}</Badge>
                                        <Badge tone={CASE_STATUS[c.status].tone}>{CASE_STATUS[c.status].label}</Badge>
                                    </span>
                                </div>
                                <h4>{c.title}</h4>
                                <span className={a.sub}>{REASONS[c.reason_type] || c.reason_type}{c.due_date && ` · Hạn ${dmy(c.due_date)}`}{c.due_date && c.status !== 'resolved' && c.due_date < today && ' (quá hạn)'}</span>
                                {c.detail && <p>{c.detail}</p>}
                                {c.action_plan && <p><b>Kế hoạch:</b> {c.action_plan}</p>}
                                {c.resolved_note && <p><b>Kết quả:</b> {c.resolved_note}</p>}
                                <div className={a.caseFoot}>
                                    {c.status === 'open' && <button type="button" className={`${a.btnSoft} ${a.btnSm}`} onClick={() => move(c, 'monitoring')}>Chuyển theo dõi</button>}
                                    {c.status !== 'resolved' && <button type="button" className={`${a.btnPrimary} ${a.btnOk} ${a.btnSm}`} onClick={() => move(c, 'resolved')}><Ico name="check" size={13} /> Xong</button>}
                                    {c.status === 'resolved' && <button type="button" className={`${a.btnSoft} ${a.btnSm}`} onClick={() => move(c, 'open')}>Mở lại</button>}
                                    <button type="button" className={`${a.btnGhost} ${a.btnSm}`} onClick={() => setEdit(c)}><Ico name="edit" size={13} /> Sửa</button>
                                    <button type="button" className={`${a.btnGhost} ${a.btnSm}`} style={{ color: 'var(--bad)' }} onClick={() => del(c)}><Ico name="trash" size={13} /></button>
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>
            {edit && <CaseDialog students={students} initial={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { load(); onChanged(); }} />}
        </>
    );
}