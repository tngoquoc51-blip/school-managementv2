'use client';

import { useCallback, useEffect, useState } from 'react';
import a from '../attendance.module.css';
import { Badge, Empty, Spinner } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { LEVEL } from '../format';
import { Ico, StatCard, type IconName } from '../ui';
import type { AlertRow } from '../types';

const ICON: Record<string, IconName> = { streak: 'xmark', unexcused: 'alert', late: 'clock', rate: 'trend', missing: 'calendar', unlocked: 'unlock' };
const REASON: Record<string, string> = { streak: 'absent', unexcused: 'absent', late: 'late', rate: 'absent' };

export default function AlertsTab({ version, onOpen, onPickDate, onCase, onContact }: {
    version: number; onOpen: (id: number) => void; onPickDate: (d: string) => void;
    onCase: (studentId: number, suggest: { title: string; reason_type: string }) => void; onContact: (studentId: number) => void;
}) {
    const n = useNotify();
    const [rows, setRows] = useState<AlertRow[] | null>(null);
    const [f, setF] = useState<'all' | 'student' | 'day'>('all');

    const load = useCallback(async () => {
        try { setRows((await attApi.alerts()).data); } catch (e) { n.error(errText(e)); setRows([]); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { load(); }, [load, version]);

    if (!rows) return <Spinner label="Đang kiểm tra cảnh báo…" />;
    const list = rows.filter((r) => (f === 'all' ? true : f === 'student' ? !!r.student_id : !r.student_id));
    const cnt = (l: string) => rows.filter((r) => r.level === l).length;

    return (
        <>
            <div className={a.stats}>
                <StatCard icon="alert" tone="bad" value={cnt('urgent')} label="Khẩn" />
                <StatCard icon="bell" tone="warn" value={cnt('high')} label="Mức cao" />
                <StatCard icon="info" tone="info" value={cnt('normal')} label="Cần lưu ý" />
                <StatCard icon="users" tone="violet" value={rows.filter((r) => r.student_id).length} label="Liên quan học sinh" onClick={() => setF('student')} active={f === 'student'} />
                <StatCard icon="calendar" tone="mut" value={rows.filter((r) => !r.student_id).length} label="Liên quan ngày học" onClick={() => setF('day')} active={f === 'day'} />
            </div>
            <section className={a.panel}>
                <div className={a.panelHead}>
                    <div><h3>Cảnh báo chuyên cần</h3><span className={a.sub}>Tính tự động theo ngưỡng trong phần Cài đặt</span></div>
                    <div className={a.dateNav}>
                        <button type="button" className={a.chip} onClick={() => setF('all')}>Tất cả ({rows.length})</button>
                        <button type="button" className={a.chip} onClick={load}><Ico name="refresh" size={14} /> Kiểm tra lại</button>
                    </div>
                </div>
                {list.length === 0 ? <Empty icon="check" title="Không có cảnh báo" text="Lớp bạn đang duy trì chuyên cần tốt. Tiếp tục phát huy!" /> : list.map((r, i) => (
                    <div key={i} className={a.alertItem}>
                        <span className={`${a.alertIcon} ${a['t_' + LEVEL[r.level].tone]}`}><Ico name={ICON[r.type]} size={20} /></span>
                        <div className={a.alertBody}>
                            <b>{r.name ? `${r.name} · ` : ''}{r.title} <Badge tone={LEVEL[r.level].tone}>{LEVEL[r.level].label}</Badge></b>
                            <span>{r.detail}{r.code && ` (${r.code})`}</span>
                        </div>
                        <div className={a.alertActs}>
                            {r.student_id ? (
                                <>
                                    <button type="button" className={`${a.btnSoft} ${a.btnSm}`} onClick={() => onOpen(r.student_id!)}>Hồ sơ</button>
                                    <button type="button" className={`${a.btnPrimary} ${a.btnSm}`} onClick={() => onContact(r.student_id!)}><Ico name="phone" size={13} /> Gọi phụ huynh</button>
                                    <button type="button" className={`${a.btnGhost} ${a.btnSm}`} onClick={() => onCase(r.student_id!, { title: r.title, reason_type: REASON[r.type] || 'absent' })}>Mở hồ sơ</button>
                                </>
                            ) : r.date && <button type="button" className={`${a.btnPrimary} ${a.btnSm}`} onClick={() => onPickDate(r.date!)}>Đi tới ngày này</button>}
                        </div>
                    </div>
                ))}
            </section>
        </>
    );
}