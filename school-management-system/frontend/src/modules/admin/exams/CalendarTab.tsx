'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminExams } from '@/services/adminExams';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Empty, Spinner } from './ui';
import { STATUS, TEST_STATUS, addMin, dmy, errMsg, weekday, ymd } from './lib';
import type { ExCtx } from './types';

export default function CalendarTab({ ctx }: { ctx: ExCtx }) {
    const toast = useToast();
    const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
    const [events, setEvents] = useState<any[] | null>(null);
    const [grade, setGrade] = useState(0);
    const [type, setType] = useState('all');
    const [sel, setSel] = useState(ymd(new Date()));

    // Lưới 6 tuần, bắt đầu từ Thứ hai.
    const cells = useMemo(() => {
        const first = new Date(month);
        const off = (first.getDay() + 6) % 7;
        const start = new Date(first.getFullYear(), first.getMonth(), 1 - off);
        return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    }, [month]);

    useEffect(() => {
        setEvents(null);
        adminExams.calendar({ from: ymd(cells[0]), to: ymd(cells[41]), grade: grade || undefined })
            .then(setEvents).catch((e) => { toast.error('Không tải được lịch', errMsg(e)); setEvents([]); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cells, grade, ctx.tick]);

    const byDay = useMemo(() => {
        const m: Record<string, any[]> = {};
        (events || []).filter((e) => type === 'all' || e.type === type).forEach((e) => { (m[e.date] ||= []).push(e); });
        return m;
    }, [events, type]);

    const today = ymd(new Date());
    const move = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
    const dayEvents = byDay[sel] || [];

    return (
        <div className="ex-fadein ex-cols" style={{ gridTemplateColumns: '2fr 1fr', alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="ex-card">
                    <div className="ex-bar-row">
                        <div className="ex-month">
                            <button className="ex-ibtn" onClick={() => move(-1)} aria-label="Tháng trước"><Icon name="back" /></button>
                            <b>Tháng {month.getMonth() + 1}/{month.getFullYear()}</b>
                            <button className="ex-ibtn" style={{ transform: 'scaleX(-1)' }} onClick={() => move(1)} aria-label="Tháng sau"><Icon name="back" /></button>
                        </div>
                        <button className="ex-btn sm" onClick={() => { const n = new Date(); setMonth(new Date(n.getFullYear(), n.getMonth(), 1)); setSel(today); }}>Hôm nay</button>
                        <div className="ex-grow" />
                        <select className="ex-sel" value={type} onChange={(e) => setType(e.target.value)}><option value="all">Tất cả sự kiện</option><option value="exam">Lịch thi chính thức</option><option value="test">Kiểm tra của giáo viên</option></select>
                        <select className="ex-sel" value={grade} onChange={(e) => setGrade(Number(e.target.value))}><option value={0}>Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                    </div>
                </div>
                {events === null ? <Spinner /> : (
                    <div className="ex-cal">
                        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => <div key={d} className="ex-cal-h">{d}</div>)}
                        {cells.map((d) => {
                            const k = ymd(d); const list = byDay[k] || [];
                            return (
                                <div key={k} className={`ex-cell ${d.getMonth() !== month.getMonth() ? 'out' : ''} ${k === today ? 'today' : ''} ${k === sel ? 'sel' : ''}`} onClick={() => setSel(k)}>
                                    <span className="ex-cell-n">{d.getDate()}</span>
                                    {list.slice(0, 3).map((e) => <span key={e.key} className={`ex-ev ${e.type}`} title={e.title}>{e.start_time ? `${e.start_time} ` : ''}{e.title}</span>)}
                                    {list.length > 3 && <span className="ex-more">+{list.length - 3} nữa</span>}
                                </div>
                            );
                        })}
                    </div>
                )}
                <div className="ex-legend"><span><i className="ex-dot" style={{ background: 'var(--ex-pri)' }} />Lịch thi chính thức</span><span><i className="ex-dot" style={{ background: 'var(--ex-ok)' }} />Bài kiểm tra giáo viên</span></div>
            </div>

            <div className="ex-card">
                <div className="ex-card-h"><h3>{weekday(sel)}, {dmy(sel)}</h3><small>{dayEvents.length} sự kiện</small></div>
                {dayEvents.length === 0 ? <Empty title="Không có sự kiện" text="Chọn ngày khác trên lịch để xem chi tiết." /> : (
                    <div className="ex-list">
                        {dayEvents.map((e) => (
                            <div key={e.key} className="ex-row" style={{ alignItems: 'flex-start' }}>
                                <div className="ex-date" style={e.type === 'test' ? { background: 'var(--ex-ok-soft)', color: 'var(--ex-ok)' } : undefined}><b style={{ fontSize: 14 }}>{e.start_time || '—'}</b><span>{e.start_time && e.duration_minutes ? addMin(e.start_time, e.duration_minutes) : ''}</span></div>
                                <div className="ex-row-m"><b>{e.title}</b><small>{e.sub}</small>{e.period && <small style={{ display: 'block' }}>{e.period}</small>}</div>
                                <Badge tone={(e.type === 'exam' ? STATUS : TEST_STATUS)[e.status]?.tone || 'slate'}>{(e.type === 'exam' ? STATUS : TEST_STATUS)[e.status]?.label || e.status}</Badge>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}