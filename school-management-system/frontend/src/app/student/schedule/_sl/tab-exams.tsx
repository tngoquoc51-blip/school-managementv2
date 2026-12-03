'use client';
// Tab "Kiểm tra – thi": lịch kiểm tra sắp tới (đếm ngược) và đã qua.
import React from 'react';
import { Card, Empty, ErrorBox, Exam, Loading, Pill, fmtS, sl, useLoad, useSl } from './lib';
import { ExamCard } from './parts';

export function TabExams() {
    const { tick } = useSl(); const L = useLoad<{ upcoming: Exam[]; past: Exam[] }>(() => sl('exams'), [tick]); const d = L.data;
    if (L.err && !d) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!d) return <Loading rows={5} />;
    const next = d.upcoming[0]; const byP = d.upcoming.reduce<Record<string, Exam[]>>((a, e) => { (a[e.period] = a[e.period] || []).push(e); return a; }, {});
    return (
        <div className="sl-stack-y">
            {next && <section className="sl-live on" style={{ ['--c' as any]: next.color }}><div className="l"><span className="tag">KIỂM TRA TIẾP THEO</span><h2>{next.subject}</h2><p>{fmtS(next.date)} · {next.start} · {next.minutes} phút{next.format ? ` · ${next.format}` : ''} · {next.period}</p></div>
                <div className="r"><small>Còn</small><b>{next.days_left === 0 ? 'Hôm nay' : `${next.days_left} ngày`}</b></div></section>}
            {Object.keys(byP).length === 0 ? <Card><Empty icon="file" title="Chưa có lịch kiểm tra sắp tới" hint="Lịch kiểm tra do Giáo vụ công bố sẽ hiện ở đây." /></Card>
                : Object.entries(byP).map(([p, list]) => <Card key={p} title={p} icon="file" pad={false} right={<Pill c="info">{list.length} môn</Pill>}><div className="sl-examlist">{list.map((e) => <ExamCard key={e.id} e={e} />)}</div></Card>)}
            {d.past.length > 0 && <Card title="Đã diễn ra" icon="clock" pad={false}><div className="sl-examlist">{d.past.slice(0, 12).map((e) => <ExamCard key={e.id} e={e} />)}</div></Card>}
        </div>
    );
}