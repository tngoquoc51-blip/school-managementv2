'use client';
// Tab "Tổng quan": chỉ số toàn trường, cảnh báo, so sánh khối, sĩ số từng lớp, lớp nổi bật / cần chú ý, học sinh cần quan tâm, nhật ký gần đây.
import React from 'react';
import { Btn, Card, Donut, Empty, ErrorBox, HBars, Ico, KIND_L, Kpi, Loading, Meter, Pill, ago, avgTone, cl, f1, num, qs, useCl, useLoad, type Overview } from './lib';

export function TabOverview() {
    const { yearId, tick, go, openClass, openForm, editable } = useCl();
    const L = useLoad<Overview>(() => cl<Overview>(`overview${qs({ year_id: yearId })}`), [yearId, tick]); const o = L.data;
    if (L.err && !o) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!o) return <Loading rows={6} />;
    const k = o.kpi;
    return (
        <div className="cl-stack-y">
            <section className="cl-kpis">
                <Kpi label="Số lớp" value={num(k.classes)} sub={`${num(k.empty)} lớp trống · TB ${k.avg_size} HS/lớp`} icon="home" tone="blue" onClick={() => go('lop')} />
                <Kpi label="Học sinh" value={num(k.students)} sub={`${num(k.male)} nam · ${num(k.female)} nữ`} icon="users" tone="teal" onClick={() => go('lop')} />
                <Kpi label="GVCN" value={`${k.with_teacher}/${k.classes}`} sub={k.no_teacher ? `${k.no_teacher} lớp chưa có GVCN` : 'Mọi lớp đã có GVCN'} icon="user" tone={k.no_teacher ? 'orange' : 'green'} onClick={() => go('gvcn')} />
                <Kpi label="Điểm TB toàn trường" value={f1(k.avg)} sub={`Khá – giỏi ${k.good_rate ?? '—'}%`} icon="chart" tone="green" onClick={() => go('baocao')} />
                <Kpi label="Chuyên cần" value={k.att_rate === null ? '—' : `${k.att_rate}%`} sub="tỷ lệ đi học đủ buổi" icon="check" tone="teal" onClick={() => go('baocao')} />
                <Kpi label="Chưa xếp lớp" value={num(k.pool)} sub={k.pool ? 'cần xếp vào lớp' : 'Không có'} icon="swap" tone={k.pool ? 'rose' : 'blue'} onClick={() => go('chuyenlop')} />
            </section>

            {o.alerts.length > 0 && (
                <Card title="Cảnh báo cần chú ý" icon="bell" right={editable ? <Btn kind="primary" icon="plus" onClick={() => openForm(null)}>Thêm lớp</Btn> : undefined}>
                    <ul className="cl-alerts">{o.alerts.map((a) => (
                        <li key={a.key} className={a.level}><span className="ic"><Ico n={a.level === 'info' ? 'bell' : 'warn'} s={16} /></span><div><b>{a.title}</b><small>{a.text}</small></div><button type="button" className="go" onClick={() => go(a.tab, a.filter)}>Xem <Ico n="arrow" s={13} /></button></li>))}</ul>
                </Card>
            )}

            <div className="cl-grid g12">
                <div className="span8"><Card title="So sánh các khối" icon="chart">
                    <div className="cl-grades">{o.by_grade.map((g) => (
                        <div key={g.grade} className="cl-gcard"><div className="h"><b>Khối {g.grade}</b><Pill c="info">{g.classes} lớp</Pill></div>
                            <div className="big">{num(g.students)}<small> học sinh</small></div><Meter value={g.capacity ? Math.round((100 * g.students) / g.capacity) : 0} tone="info" />
                            <div className="row"><span>ĐTB</span><b className={avgTone(g.avg) === 'bad' ? 'bad' : ''}>{f1(g.avg)}</b></div><div className="row"><span>Chuyên cần</span><b>{g.att_rate === null ? '—' : `${g.att_rate}%`}</b></div>
                            <div className="row"><span>Giỏi / Khá</span><b>{g.gioi} / {g.kha}</b></div><div className="row"><span>TB / Yếu</span><b>{g.tb} / {g.yeu}</b></div></div>))}</div>
                </Card></div>
                <div className="span4"><Card title="Cơ cấu giới tính" icon="users"><Donut center={num(k.students)} parts={[{ t: 'Nam', v: k.male, c: '#1e88d9' }, { t: 'Nữ', v: k.female, c: '#ec4899' }]} /></Card></div>
            </div>

            <div className="cl-grid g12">
                <div className="span6"><Card title="Lớp có điểm TB cao nhất" icon="trophy" pad={false}>{o.top.length ? <div className="cl-list">{o.top.map((c, i) => (
                    <button type="button" key={c.id} className="cl-row" onClick={() => openClass(c.id)}><span className="rk">{i + 1}</span><div><b>Lớp {c.name}</b><small>{c.teacher_name || 'Chưa có GVCN'}</small></div><span className="v ok">{f1(c.avg)}</span></button>))}</div> : <Empty title="Chưa có dữ liệu điểm" />}</Card></div>
                <div className="span6"><Card title="Lớp cần hỗ trợ (điểm TB thấp nhất)" icon="warn" pad={false}>{o.bottom.length ? <div className="cl-list">{o.bottom.map((c, i) => (
                    <button type="button" key={c.id} className="cl-row" onClick={() => openClass(c.id)}><span className="rk w">{i + 1}</span><div><b>Lớp {c.name}</b><small>{c.teacher_name || 'Chưa có GVCN'} · chuyên cần {c.att_rate ?? '—'}%</small></div><span className={`v ${avgTone(c.avg) === 'bad' ? 'bad' : 'warn'}`}>{f1(c.avg)}</span></button>))}</div> : <Empty title="Chưa có dữ liệu điểm" />}</Card></div>
            </div>

            <div className="cl-grid g12">
                <div className="span7"><Card title="Sĩ số từng lớp" icon="list"><HBars rows={o.sizes.map((s) => ({ t: s.name, v: s.n, c: s.n > s.capacity ? '#e11d48' : s.n === 0 ? '#94a3b8' : '#1e88d9', sub: `/${s.capacity}`, onClick: () => openClass(s.id) }))} /></Card></div>
                <div className="span5"><Card title="Học sinh cần quan tâm" icon="warn" pad={false}>{o.watch.length ? <div className="cl-list">{o.watch.map((s) => (
                    <button type="button" key={s.id} className="cl-row" onClick={() => openClass(s.class_id, 'hs')}><span className="rk w">!</span><div><b>{s.name}</b><small>Lớp {s.class_name} · {s.code}</small></div><span className="v bad" style={{ fontSize: 12 }}>{s.avg !== null && s.avg < 5 ? `ĐTB ${f1(s.avg, 1)}` : ''}{s.absent >= 8 ? ` · vắng ${s.absent}` : ''}</span></button>))}</div> : <Empty icon="check" title="Không có học sinh cần lưu ý" />}</Card></div>
            </div>

            <Card title="Thay đổi gần đây" icon="list" pad={false} right={<Btn kind="soft" onClick={() => go('nhatky')}>Xem tất cả</Btn>}>
                {o.history.length ? <div className="cl-list">{o.history.map((h) => (
                    <div key={h.id} className="cl-row static"><span className="rk"><Ico n={KIND_L[h.kind]?.i || 'file'} s={14} /></span><div><b>{h.summary}</b><small>{h.actor || 'Hệ thống'} · {ago(h.created_at)}</small></div><Pill c={KIND_L[h.kind]?.c || 'mute'}>{KIND_L[h.kind]?.t || h.kind}</Pill></div>))}</div> : <Empty title="Chưa có thay đổi nào" />}
            </Card>
        </div>
    );
}