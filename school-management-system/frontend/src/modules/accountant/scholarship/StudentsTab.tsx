'use client';
import { useEffect, useState } from 'react';
import { APP_STATUS, AWARD_STATUS, CONDUCT_TONE, fmtDT, fmtDate, fmtMoney, needLabel, WAIVER_KIND } from './constants';
import { errMsg, sch } from './scholarshipService';
import StudentPicker from './StudentPicker';
import type { StudentHit, TabProps } from './types';
import { Avatar, Badge, Empty, Icon, SkelRows, useUI } from './ui';

export default function StudentsTab({ meta, yearId, tick, openApp, newApp, focusStudent, clearFocus }: TabProps) {
    const { toast } = useUI();
    const [sel, setSel] = useState<StudentHit | null>(null);
    const [id, setId] = useState<number | null>(focusStudent ?? null);
    const [d, setD] = useState<any>(null);

    useEffect(() => { if (focusStudent) { setId(focusStudent); setSel(null); clearFocus?.(); } }, [focusStudent]);
    useEffect(() => { if (sel) setId(sel.id); }, [sel]);
    useEffect(() => { if (!id) return; setD(null); sch.student(id, yearId).then(setD).catch((e) => toast('error', 'Không tải được hồ sơ', errMsg(e))); }, [id, yearId, tick]);

    return (
        <div className="sc-stack">
            <section className="sc-card"><div className="sc-card-b" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                <b>Tra cứu hồ sơ hỗ trợ của học sinh</b>
                <div style={{ flex: 1, minWidth: 280 }}><StudentPicker yearId={yearId} value={sel} onChange={(s) => { setSel(s); if (!s) { setId(null); setD(null); } }} /></div></div></section>
            {!id && <section className="sc-card"><Empty icon="user" text="Chọn một học sinh để xem toàn bộ học bổng, hỗ trợ, miễn giảm, ví và các chương trình phù hợp." /></section>}
            {id && !d && <SkelRows n={8} />}
            {d && (() => {
                const y = d.gpa.find((g: any) => g.school_year_id === yearId) ?? d.gpa[0];
                const cd = d.conduct.find((c: any) => c.school_year_id === yearId);
                return <>
                    <section className="sc-card"><div className="sc-card-b" style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Avatar name={d.student.full_name} />
                        <div style={{ flex: 1, minWidth: 240 }}><h2 style={{ fontSize: 20 }}>{d.student.full_name}</h2>
                            <p style={{ color: 'var(--muted)', margin: '4px 0 10px' }}>{d.student.code} · Lớp {d.class?.name ?? 'chưa xếp lớp'}</p>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                <Badge tone="info">TB cả năm {y?.gpa_year ?? '—'}</Badge>{cd?.year_result && <Badge tone={CONDUCT_TONE[cd.year_result] ?? 'mute'}>Hạnh kiểm {cd.year_result}</Badge>}
                                {d.need_tag && <Badge tone="warn">{needLabel(d.need_tag)}</Badge>}</div></div>
                        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap' }}>
                            <div><div className="sc-money-lg" style={{ color: 'var(--ok)' }}>{fmtMoney(d.received)}</div><small style={{ color: 'var(--muted)' }}>Đã nhận</small></div>
                            <div><div className="sc-money-lg" style={{ color: 'var(--brand-d)' }}>{fmtMoney(d.scheduled)}</div><small style={{ color: 'var(--muted)' }}>Sắp nhận</small></div>
                            <div><div className="sc-money-lg">{fmtMoney(d.wallet?.balance ?? 0)}</div><small style={{ color: 'var(--muted)' }}>Số dư ví</small></div></div></div></section>

                    <section className="sc-card"><div className="sc-card-h"><h3>Chương trình đang mở: phù hợp với học sinh này</h3></div><div className="sc-list">
                        {!d.fit.length && <Empty text="Chưa có chương trình nào đang mở" />}
                        {d.fit.map((p: any) => (
                            <div key={p.program_id} className="sc-item"><div className="grow"><b>{p.name}</b><small>{p.eligible ? `Đủ điều kiện · điểm ưu tiên ${p.score}` : `Chưa đủ: ${p.failed.join('; ')}`}</small></div>
                                <span className="sc-money">{fmtMoney(p.amount)}</span>
                                {p.applied ? <Badge tone="info">Đã có hồ sơ</Badge> : p.eligible ? <button className="sc-btn sm primary" onClick={() => newApp(p.program_id, { id: d.student.id, code: d.student.code, full_name: d.student.full_name, class_name: d.class?.name ?? '', grade: d.class?.grade ?? 0, gpa: y?.gpa_year ?? null, conduct: cd?.year_result ?? null, need_tag: d.need_tag })}><Icon n="plus" />Lập hồ sơ</button> : <Badge tone="mute">Chưa đủ ĐK</Badge>}</div>))}</div></section>

                    <div className="sc-cols">
                        <section className="sc-card"><div className="sc-card-h"><h3>Hồ sơ đã nộp ({d.applications.length})</h3></div>
                            {!d.applications.length ? <Empty icon="file" text="Chưa có hồ sơ" /> : <div className="sc-list">{d.applications.map((a: any) => <div key={a.id} className="sc-item click" onClick={() => openApp(a.id)}><div className="grow"><b>{a.program_name}</b><small>{a.code} · {fmtDate(a.created_at)}</small></div><Badge tone={APP_STATUS[a.status as keyof typeof APP_STATUS].tone}>{APP_STATUS[a.status as keyof typeof APP_STATUS].label}</Badge></div>)}</div>}</section>
                        <section className="sc-card"><div className="sc-card-h"><h3>Suất đã cấp ({d.awards.length})</h3></div>
                            {!d.awards.length ? <Empty icon="award" text="Chưa có suất nào" /> : <div className="sc-list">{d.awards.map((a: any) => <div key={a.id} className="sc-item"><div className="grow"><b>{a.program_name}</b><small>Bắt đầu {fmtDate(a.start_date)}</small></div><span className="sc-money">{fmtMoney(a.amount)}</span><Badge tone={AWARD_STATUS[a.status].tone}>{AWARD_STATUS[a.status].label}</Badge></div>)}</div>}</section>
                    </div>

                    <div className="sc-cols">
                        <section className="sc-card"><div className="sc-card-h"><h3>Miễn giảm học phí</h3></div>
                            {!d.waivers.length ? <Empty icon="heart" text="Không thuộc diện miễn giảm" /> : <div className="sc-list">{d.waivers.map((w: any) => <div key={w.id} className="sc-item"><div className="grow">{w.label}<small>{WAIVER_KIND[w.kind]?.label ?? w.kind} · {w.approved_by}</small></div><Badge tone={w.percent >= 100 ? 'bad' : 'warn'}>{w.percent}%</Badge></div>)}</div>}</section>
                        <section className="sc-card"><div className="sc-card-h"><h3>Ví & hóa đơn học phí</h3></div><div className="sc-card-b">
                            <div className="sc-kv" style={{ gridTemplateColumns: '150px 1fr' }}><dt>Số dư ví</dt><dd className="sc-money">{fmtMoney(d.wallet?.balance ?? 0)}</dd>
                                <dt>Hóa đơn năm học</dt><dd>{d.invoices?.n ?? 0} hóa đơn · {fmtMoney(d.invoices?.total)}</dd><dt>Còn chưa thanh toán</dt><dd style={{ color: Number(d.invoices?.open_n) ? 'var(--bad)' : 'var(--ok)' }}>{d.invoices?.open_n ?? 0} hóa đơn</dd></div>
                            {d.wallet_tx.length > 0 && <ul className="sc-timeline" style={{ margin: '14px 0 0' }}>{d.wallet_tx.map((t: any) => <li key={t.id}>{t.title} <b className="sc-money">{fmtMoney(t.amount)}</b><small>{t.type} · {fmtDT(t.created_at)}</small></li>)}</ul>}</div></section>
                    </div>

                    <section className="sc-card"><div className="sc-card-h"><h3>Điểm trung bình theo năm</h3></div><div className="sc-table-wrap"><table className="sc-table"><thead><tr><th>Năm học</th><th className="num">HK1</th><th className="num">HK2</th><th className="num">Cả năm</th><th>Hạnh kiểm</th></tr></thead>
                        <tbody>{d.gpa.map((g: any) => { const c = d.conduct.find((x: any) => x.school_year_id === g.school_year_id); const yr = meta.years.find((x) => x.id === g.school_year_id);
                            return <tr key={g.school_year_id}><td>{yr?.label ?? g.school_year_id}</td><td className="num">{g.gpa1 ?? '—'}</td><td className="num">{g.gpa2 ?? '—'}</td><td className="num"><b>{g.gpa_year}</b></td><td>{c?.year_result ?? '—'}</td></tr>; })}</tbody></table></div></section>

                    <section className="sc-card"><div className="sc-card-h"><h3>Dòng thời gian</h3></div><div className="sc-card-b">
                        {!d.timeline.length ? <p style={{ color: 'var(--muted)' }}>Chưa có hoạt động.</p> : <ul className="sc-timeline" style={{ margin: 0 }}>{d.timeline.map((l: any) => <li key={l.id}>{l.summary}<small>{l.actor_name} · {fmtDT(l.created_at)}</small></li>)}</ul>}</div></section>
                </>;
            })()}
        </div>
    );
}