'use client';

import Link from 'next/link';
import s from '../hs.module.css';
import { useCtx } from '../ctx';
import { buildIcs, daysText, download, fmtShort, wdShort } from '../format';
import { Bar, Card, Empty, Icon, Stat } from '../ui';
import { Ring, StatusChip } from '../components/bits';
import type { FlatItem } from '../types';

function Row({ it, onOpen }: { it: FlatItem; onOpen: (i: FlatItem) => void }) {
    return (
        <button className={`${s.exRow} ${s['row_' + it.status]}`} onClick={() => onOpen(it)}>
            <span className={s.exDate}><em>{wdShort(it.weekday)}</em><b>{fmtShort(it.date)}</b></span>
            <span className={s.exMain}><b>{it.subject}</b><small>{it.start}–{it.end} · {it.format}{it.room ? ` · Phòng ${it.room.code}` : ''}</small></span>
            <span className={s.exSide}><StatusChip status={it.status} /><small>{it.status === 'done' ? '' : daysText(it.days_left)}</small></span>
        </button>
    );
}

export default function OverviewTab() {
    const { ov, openItem, goTab, scheduleHref } = useCtx();
    const st = ov.stats;
    return (
        <div className={s.stack}>
            {ov.alerts.length > 0 && (
                <div className={s.alerts}>
                    {ov.alerts.map((a, i) => {
                        const it = a.schedule_id ? ov.items.find((x) => x.id === a.schedule_id) : null;
                        return (
                            <div key={i} className={`${s.alert} ${s['al_' + a.level]}`}>
                                <span className={s.alertIcon}><Icon name={a.level === 'info' ? 'info' : a.level === 'warn' ? 'bell' : 'alert'} size={18} /></span>
                                <div><b>{a.title}</b><span>{a.text}</span></div>
                                {it ? <button className={s.btnSm} onClick={() => openItem(it)}>Xem</button> : a.level === 'warn' ? <button className={s.btnSm} onClick={() => goTab('ticket')}>Giấy báo</button> : null}
                            </div>
                        );
                    })}
                </div>
            )}

            <div className={s.stats}>
                <Stat icon="book" tone="info" label="Kỳ thi trong năm" value={st.periods} sub={`${st.total} buổi thi`} onClick={() => goTab('periods')} />
                <Stat icon="clock" tone="warn" label="Sắp tới" value={st.upcoming} sub={st.today ? `${st.today} buổi hôm nay` : 'Chưa có buổi hôm nay'} onClick={() => goTab('schedule')} />
                <Stat icon="check" tone="ok" label="Đã thi" value={st.done} sub={`/${st.total} buổi`} />
                <Stat icon="target" tone={st.ready_pct >= 70 ? 'ok' : 'warn'} label="Đã ôn xong" value={`${st.prepared}/${st.upcoming}`} sub="Trong các buổi sắp tới" onClick={() => goTab('study')} />
            </div>

            <div className={s.split}>
                <div className={s.stack}>
                    <Card title="Hôm nay" sub={ov.today_items.length ? `${ov.today_items.length} buổi thi` : 'Không có buổi thi nào hôm nay'}>
                        {ov.today_items.length ? ov.today_items.map((i) => <Row key={i.id} it={i} onOpen={openItem} />) : <Empty icon="sun" title="Hôm nay bạn không có lịch thi" hint="Tranh thủ ôn tập các môn sắp tới nhé." />}
                    </Card>
                    <Card title="Lịch thi sắp tới" sub="12 buổi gần nhất — bấm để xem chi tiết" right={<>
                        <button className={s.btn} disabled={!ov.upcoming.length} onClick={() => download('lich-thi-sap-toi.ics', 'text/calendar', buildIcs(ov.upcoming, 'Lịch thi'))}><Icon name="calendar" size={15} />Thêm vào lịch</button>
                        <button className={s.btn} onClick={() => goTab('schedule')}>Xem tất cả</button></>}>
                        {ov.upcoming.length ? ov.upcoming.map((i) => <Row key={i.id} it={i} onOpen={openItem} />) : <Empty icon="calendar" title="Không còn buổi thi sắp tới" hint="Khi nhà trường công bố kỳ thi mới, lịch sẽ hiện tại đây." />}
                    </Card>
                </div>

                <div className={s.stack}>
                    <Card title="Mức độ sẵn sàng" sub="Tính theo các buổi bạn đã đánh dấu “đã ôn xong”">
                        <div className={s.readyBox}>
                            <Ring pct={st.ready_pct} size={96} label="Sẵn sàng" />
                            <div><b>{st.prepared}/{st.upcoming} buổi</b><span>{st.upcoming ? (st.ready_pct >= 70 ? 'Bạn đang chuẩn bị rất tốt!' : 'Hãy lên kế hoạch ôn tập cho các môn còn lại.') : 'Không còn buổi thi sắp tới.'}</span><button className={s.link} onClick={() => goTab('study')}>Mở kế hoạch ôn tập →</button></div>
                        </div>
                    </Card>
                    <Card title="Theo môn" sub="Số buổi đã thi và đã ôn xong trong năm học">
                        {ov.subjects.length ? ov.subjects.map((m) => (
                            <div key={m.subject} className={s.subjRow}>
                                <div><b>{m.subject}</b><small>{m.done}/{m.total} đã thi{m.next_date ? ` · kế tiếp ${fmtShort(m.next_date)}` : ''}</small></div>
                                <Bar value={m.total ? (m.done * 100) / m.total : 0} tone={m.done === m.total ? 'ok' : 'info'} />
                            </div>
                        )) : <Empty title="Chưa có dữ liệu môn thi" />}
                    </Card>
                    <Card title="Chức năng liên quan">
                        <div className={s.linkList}>
                            <button className={s.linkTile} onClick={() => goTab('ticket')}><Icon name="ticket" size={18} /><span><b>Giấy báo dự thi</b><small>Số báo danh, phòng thi, bản in</small></span></button>
                            <button className={s.linkTile} onClick={() => goTab('study')}><Icon name="target" size={18} /><span><b>Ôn tập & chuẩn bị</b><small>Kế hoạch ôn, việc cần mang theo</small></span></button>
                            <Link className={s.linkTile} href={scheduleHref}><Icon name="clock" size={18} /><span><b>Lịch học</b><small>Thời khóa biểu hằng tuần</small></span></Link>
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
}