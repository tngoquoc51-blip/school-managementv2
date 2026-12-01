'use client';

import { useEffect, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Empty, Spinner } from '@/modules/admin/exams/ui';
import { dmy, downloadCsv, errMsg, ymd } from '@/modules/admin/exams/lib';
import type { AtCtx } from './types';

const GROUPS: [string, string][] = [['class', 'Theo lớp'], ['grade', 'Theo khối'], ['day', 'Theo ngày'], ['student', 'Theo học sinh']];

export default function ReportTab({ ctx }: { ctx: AtCtx }) {
    const toast = useToast();
    const [group, setGroup] = useState('class');
    const [from, setFrom] = useState(ymd(new Date(Date.now() - 29 * 864e5)));
    const [to, setTo] = useState(ctx.date);
    const [d, setD] = useState<any>(null);

    useEffect(() => {
        setD(null);
        adminAttendance.report({ group, from, to }).then((r) => setD(r.data)).catch((e) => { toast.error('Không tạo được báo cáo', errMsg(e)); setD({ columns: [], rows: [] }); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [group, from, to, ctx.tick]);

    const preset = (days: number) => { const t = new Date(ctx.date + 'T00:00:00'); setTo(ymd(t)); setFrom(ymd(new Date(t.getTime() - (days - 1) * 864e5))); };
    const cell = (r: any, i: number) => (Array.isArray(r) ? r[i] : Object.values(r)[i]);
    const label = (c: any) => (typeof c === 'string' ? c : c?.label ?? c?.title ?? '');
    const exportCsv = () => {
        if (!d) return;
        downloadCsv(`bao-cao-chuyen-can-${group}-${from}_${to}.csv`, [d.columns.map(label), ...d.rows.map((r: any) => d.columns.map((_: any, i: number) => cell(r, i)))]);
        toast.success('Đã xuất file Excel (CSV)', `${d.rows.length} dòng`);
    };

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card">
                <div className="ex-bar-row">
                    <div className="at-sub">{GROUPS.map(([k, l]) => <button key={k} className={group === k ? 'on' : ''} onClick={() => setGroup(k)}>{l}</button>)}</div>
                    <div className="ex-grow" />
                    <button className="ex-btn sm" onClick={() => preset(7)}>7 ngày</button><button className="ex-btn sm" onClick={() => preset(30)}>30 ngày</button><button className="ex-btn sm" onClick={() => preset(90)}>90 ngày</button>
                    <input type="date" className="ex-in" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
                    <input type="date" className="ex-in" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
                    <button className="ex-btn pri" onClick={exportCsv} disabled={!d?.rows?.length}><Icon name="download" size={15} />Xuất Excel</button>
                </div>
            </div>
            {!d ? <Spinner /> : d.rows.length === 0 ? <div className="ex-card"><Empty icon="chart" title="Không có dữ liệu" text={`Chưa có điểm danh trong khoảng ${dmy(from)} → ${dmy(to)}.`} /></div> : (
                <div className="ex-tw"><table className="ex-t"><thead><tr>{d.columns.map((c: any, i: number) => <th key={i}>{label(c)}</th>)}</tr></thead><tbody>
                {d.rows.map((r: any, ri: number) => <tr key={ri}>{d.columns.map((_: any, i: number) => <td key={i}>{String(cell(r, i) ?? '')}</td>)}</tr>)}
                </tbody></table></div>
            )}
        </div>
    );
}