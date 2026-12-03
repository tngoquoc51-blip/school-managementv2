'use client';

import { useEffect, useState } from 'react';
import s from '../hs.module.css';
import { api, errorMessage } from '../api';
import { useCtx } from '../ctx';
import { fmtDate } from '../format';
import type { Ticket } from '../types';
import { Card, Empty, ErrorBox, Icon, Skeleton } from '../ui';
import { KindTag } from '../components/bits';
import PrintTicket from '../components/PrintTicket';

export default function TicketTab() {
    const { ov, focusPeriod, goTab } = useCtx();
    const first = ov.periods.find((p) => p.id === focusPeriod) || ov.periods.find((p) => p.next) || ov.periods[0];
    const [pid, setPid] = useState<number | null>(first?.id ?? null);
    const [t, setT] = useState<Ticket | null>(null);
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!pid) return;
        let ok = true;
        setLoading(true); setErr(''); setT(null);
        api.ticket(pid).then((d) => { if (ok) setT(d); }).catch((e) => { if (ok) setErr(errorMessage(e)); }).finally(() => { if (ok) setLoading(false); });
        return () => { ok = false; };
    }, [pid]);

    if (!ov.periods.length) return <Card><Empty icon="ticket" title="Chưa có kỳ thi nào được công bố" hint="Giấy báo dự thi sẽ có khi nhà trường công bố kỳ thi và xếp phòng." /></Card>;
    const cur = ov.periods.find((p) => p.id === pid);

    return (
        <div className={s.stack}>
            <Card>
                <div className={s.filters}>
                    <select className={s.input} value={pid ?? ''} onChange={(e) => setPid(Number(e.target.value))} aria-label="Chọn kỳ thi">
                        {ov.periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({fmtDate(p.start_date)} – {fmtDate(p.end_date)})</option>)}
                    </select>
                    {cur && <KindTag kind={cur.kind} />}
                    <span className={s.grow} />
                    <button className={`${s.btn} ${s.primary}`} disabled={!t} onClick={() => window.print()}><Icon name="print" size={15} />In / Lưu PDF</button>
                </div>
            </Card>
            {loading && <Skeleton h={360} />}
            {err && !loading && (
                <Card>
                    <Empty icon="ticket" title="Chưa có giấy báo dự thi cho kỳ này" hint={err} />
                    <div className={s.btnRow} style={{ justifyContent: 'center' }}><button className={s.btn} onClick={() => goTab('schedule', pid ?? undefined)}>Xem lịch thi của kỳ này</button></div>
                </Card>
            )}
            {err && !loading && /đăng nhập/i.test(err) && <ErrorBox message={err} />}
            {t && t.candidate && (
                <>
                    <div className={s.ticketTop}>
                        <div className={s.tkSbd}><em>Số báo danh</em><b>{t.candidate.sbd}</b></div>
                        <div className={s.tkRoom}><em>Phòng thi</em><b>{t.candidate.room ? t.candidate.room.code : 'Chưa xếp'}</b><small>{t.candidate.room ? [t.candidate.room.name, t.candidate.room.building].filter(Boolean).join(' · ') : ''}</small></div>
                        <div className={s.tkRoom}><em>Họ và tên</em><b className={s.tkName}>{t.student.full_name}</b><small>Mã {t.student.code} · Lớp {t.period.class_name}</small></div>
                    </div>
                    <PrintTicket t={t} />
                </>
            )}
        </div>
    );
}