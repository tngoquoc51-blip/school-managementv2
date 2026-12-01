'use client';

import { useCallback, useEffect, useState } from 'react';
import { mt } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { ActionItem, Options } from '../_lib/types';
import { dmy, P, PRIO_TONE, sod } from '../_lib/util';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';

interface Props { opts: Options | null; tick: number; onOpen: (id: number) => void; onChanged: () => void }

/** Nhiệm vụ giao sau họp của tất cả cuộc họp – theo dõi tiến độ, quá hạn. */
export default function ActionsView({ opts, tick, onOpen, onChanged }: Props) {
    const { toast } = useFeedback();
    const [status, setStatus] = useState<'' | 'todo' | 'doing' | 'done'>('');
    const [overdue, setOverdue] = useState(false);
    const [rows, setRows] = useState<ActionItem[] | null>(null);

    const load = useCallback(() => {
        mt.actions({ status, overdue }).then(setRows).catch((e) => { setRows([]); toast({ tone: 'error', title: 'Không tải được nhiệm vụ', text: e.message }); });
    }, [status, overdue, toast]);
    useEffect(load, [load, tick]);

    const set = async (a: ActionItem, to: string) => {
        try { await mt.updateAction(a.id, { status: to }); toast({ tone: 'success', title: to === 'done' ? 'Đã hoàn thành nhiệm vụ' : 'Đã cập nhật nhiệm vụ' }); load(); onChanged(); }
        catch (e: any) { toast({ tone: 'error', title: 'Không cập nhật được', text: e.message }); }
    };
    const today = sod(new Date());

    return (
        <div className="mt-card mt-actions">
            <div className="mt-rooms-bar">
                <div className="mt-seg">
                    {([['', 'Chưa xong'], ['todo', 'Cần làm'], ['doing', 'Đang làm'], ['done', 'Hoàn thành']] as const).map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}</button>)}
                </div>
                <label className="mt-check"><input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} />Chỉ việc quá hạn</label>
            </div>
            {rows === null ? <Skel rows={4} h={58} /> : !rows.length ? <Empty icon="check" title="Không có nhiệm vụ" text="Nhiệm vụ được giao trong từng cuộc họp sẽ hiện ở đây." /> : (
                <div className="mt-act-list">
                    {rows.map((a) => {
                        const late = a.status !== 'done' && a.due_date && P(a.due_date + 'T00:00:00') < today;
                        return (
                            <div key={a.id} className={`mt-act${a.status === 'done' ? ' done' : ''}${late ? ' late' : ''}`}>
                                <button className="mt-tick" onClick={() => set(a, a.status === 'done' ? 'todo' : 'done')} aria-label="Đánh dấu hoàn thành">{a.status === 'done' && <Icon n="check" s={14} />}</button>
                                <div className="mt-act-main">
                                    <b>{a.title}</b>
                                    <button className="mt-link" onClick={() => onOpen(a.meeting_id)}>{a.meeting_code} · {a.meeting_title}</button>
                                </div>
                                <div className="mt-act-who">{a.assignee_name ? <><Avatar name={a.assignee_name} size={24} /><span>{a.assignee_name}</span></> : <em>Chưa giao</em>}</div>
                                <div className="mt-act-due">{a.due_date ? <Badge tone={late ? 'err' : 'sky'}>{late ? 'Quá hạn · ' : 'Hạn '}{dmy(a.due_date + 'T00:00:00')}</Badge> : <em>Không hạn</em>}</div>
                                <Badge tone={PRIO_TONE[a.priority]}>{opts?.priorities[a.priority] ?? a.priority}</Badge>
                                <select className="mt-sel" value={a.status} onChange={(e) => set(a, e.target.value)} aria-label="Trạng thái">
                                    {Object.entries(opts?.action_statuses ?? {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                </select>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}