'use client';
import React, { useState } from 'react';
import { get, qs } from './api';
import { Badge, Bar, ErrorBox, FIELD_LABEL, Modal, SEM_LABEL, Skeleton, dt, fmt, scoreColor, signed, useLoad } from './ui';
import { GoalModal } from './Goals';
import { InquiryModal } from './Inquiries';

export default function SubjectDetail({ ctx, subjectId, semester, yearId, onClose }: any) {
    const [sem, setSem] = useState<number>(semester === 2 ? 2 : 1);
    const [goal, setGoal] = useState(false);
    const [inq, setInq] = useState(false);
    const y = yearId || ctx.yearId;
    const { data, loading, error, reload } = useLoad(() => get(`/subject/${subjectId}` + qs({ year_id: y, semester: sem })), [subjectId, y, sem]);
    const d: any = data?.data;
    const c2 = { ...ctx, yearId: y };
    const row = d ? d['hk' + sem] : null;
    const cols = d ? Math.max(d.weights.tx_count, 1) : 4;
    const maxC = d ? Math.max(1, ...d.distribution.counts) : 1;
    return (
        <Modal wide onClose={onClose} title={d ? <>{d.subject.name} <span className="sg-muted" style={{ fontSize: 15, fontWeight: 500 }}>· {d.subject.code}</span></> : 'Chi tiết môn học'}
               sub={d ? 'Giáo viên: ' + (d.subject.teacher || '—') : ''}
               footer={d ? <>
                   {d.subject.kind === 'score' ? <button className="sg-btn" onClick={() => setGoal(true)}>🎯 Đặt mục tiêu</button> : null}
                   <button className="sg-btn" onClick={() => { onClose(); ctx.go('simulate'); }}>🧮 Giả lập</button>
                   <button className="sg-btn primary" onClick={() => setInq(true)}>✉️ Gửi thắc mắc</button></> : null}>
            <div className="sg-seg" style={{ marginBottom: 14 }}>{[1, 2].map((s) => <button key={s} className={sem === s ? 'on' : ''} onClick={() => setSem(s)}>{SEM_LABEL[s]}</button>)}</div>
            {loading ? <Skeleton h={300} /> : error ? <ErrorBox msg={error} onRetry={reload} /> : d ? (
                <div className="sg-grid">
                    <div className="sg-grid sg-g4">
                        {Array.from({ length: cols }).map((_, i) => (<div key={i} className="sg-card sg-kpi" style={{ padding: 14 }}><div className="l">TX{i + 1}</div><div className="v" style={{ fontSize: 24, color: scoreColor(row.tx[i]) }}>{fmt(row.tx[i])}</div></div>))}
                        <div className="sg-card sg-kpi" style={{ padding: 14 }}><div className="l">Giữa kỳ (×{d.weights.gk})</div><div className="v" style={{ fontSize: 24, color: scoreColor(row.gk) }}>{fmt(row.gk)}</div></div>
                        <div className="sg-card sg-kpi" style={{ padding: 14 }}><div className="l">Cuối kỳ (×{d.weights.ck})</div><div className="v" style={{ fontSize: 24, color: scoreColor(row.ck) }}>{fmt(row.ck)}</div></div>
                        <div className="sg-card sg-kpi" style={{ padding: 14, background: '#f0f7ff' }}><div className="l">{d.subject.kind === 'pass' ? 'Đánh giá' : 'TBM'}</div><div className="v" style={{ fontSize: 24, color: scoreColor(row.tbm) }}>{d.subject.kind === 'pass' ? <Badge text={row.assessment} /> : fmt(row.tbm)}</div></div>
                        <div className="sg-card sg-kpi" style={{ padding: 14 }}><div className="l">Cả năm</div><div className="v" style={{ fontSize: 24, color: scoreColor(d.year.view.tbm) }}>{d.subject.kind === 'pass' ? <Badge text={d.year.view.assessment} /> : fmt(d.year.view.tbm)}</div>{d.year.delta !== null ? <div className={'d ' + (d.year.delta >= 0 ? 'sg-up' : 'sg-down')}>HK2 so HK1 {signed(d.year.delta)}</div> : null}</div>
                    </div>
                    <div className="sg-muted" style={{ fontSize: 13.5 }}>TBM = (TX×{d.weights.tx} + GK×{d.weights.gk} + CK×{d.weights.ck}) ÷ tổng hệ số. Cập nhật lần cuối: {dt(row.updated_at) || '—'}</div>

                    {d.subject.kind === 'score' ? (
                        <div className="sg-card"><h3>📊 Vị trí của bạn trong lớp <small>{d.hk1 && sem === 1 ? 'HK1' : 'HK' + sem}</small></h3>
                            {d['hk' + sem].class ? <div className="sg-row" style={{ gap: 22, marginBottom: 10 }}><span>TB lớp <b>{fmt(d['hk' + sem].class.avg)}</b></span><span>Cao nhất <b>{fmt(d['hk' + sem].class.max)}</b></span><span>Thấp nhất <b>{fmt(d['hk' + sem].class.min)}</b></span>{d['hk' + sem].rank ? <span>Hạng <b>{d['hk' + sem].rank}</b>/{d['hk' + sem].class.n}</span> : null}</div> : null}
                            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', height: 120 }}>
                                {d.distribution.counts.map((n: number, i: number) => (
                                    <div key={i} style={{ flex: 1, textAlign: 'center' }}>
                                        <div className="sg-muted" style={{ fontSize: 12.5 }}>{n}</div>
                                        <div style={{ height: Math.max(4, (n / maxC) * 80), background: d.distribution.mine === i ? '#0b6fc2' : '#c5d3e3', borderRadius: 8 }} />
                                        <div style={{ fontSize: 12.5, marginTop: 4, fontWeight: d.distribution.mine === i ? 800 : 500 }}>{d.distribution.labels[i]}{d.distribution.mine === i ? ' ◀ bạn' : ''}</div>
                                    </div>))}
                            </div>
                        </div>) : null}

                    {d.plan.filter((p: any) => p.semester === sem).length ? (
                        <div className="sg-card"><h3>🎯 Cần bao nhiêu điểm cuối kỳ?</h3>
                            <div className="sg-row">{d.plan.filter((p: any) => p.semester === sem).map((p: any) => (
                                <div key={p.target} className="sg-ins info" style={{ cursor: 'default' }}><i>{p.target}</i><div>{p.feasible ? <>CK ≥ <b>{p.ck}</b></> : <span className="sg-down">Không khả thi</span>}</div></div>))}</div>
                            <div className="sg-muted" style={{ fontSize: 13 }}>Tính theo điểm TX/GK hiện có; nếu chưa có GK, giả định GK = CK.</div></div>) : null}

                    <div className="sg-card"><h3>🕘 Lịch sử thay đổi điểm</h3>
                        {d.history.length ? <div className="sg-tl">{d.history.map((h: any) => (
                                <div key={h.id}><b>HK{h.semester} · {FIELD_LABEL[h.field] || h.field}</b>: {h.old ?? '—'} → <b>{h.new ?? '—'}</b>
                                    <div className="sg-muted" style={{ fontSize: 13 }}>{dt(h.at)}{h.by ? ' · ' + h.by : ''}{h.reason ? ' · ' + h.reason : ''}</div></div>))}</div>
                            : <div className="sg-muted">Chưa có thay đổi nào được ghi nhận.</div>}
                    </div>
                    {d.inquiries.length ? <div className="sg-card"><h3>✉️ Thắc mắc đã gửi</h3>{d.inquiries.map((q: any) => <div key={q.id} style={{ marginBottom: 8 }}><Badge text={q.status} color="#0b6fc2" /> {q.reason}</div>)}</div> : null}
                </div>
            ) : null}
            {goal ? <GoalModal ctx={c2} subjects={[{ subject_id: d.subject.id, name: d.subject.name, kind: d.subject.kind }]} init={{ subject_id: d.subject.id, semester: sem }} onClose={() => setGoal(false)} onSaved={() => ctx.reloadMeta()} /> : null}
            {inq ? <InquiryModal ctx={c2} subjects={[{ subject_id: d.subject.id, name: d.subject.name }]} init={{ subject_id: d.subject.id, semester: sem }} onClose={() => setInq(false)} onSaved={() => { reload(); ctx.reloadMeta(); }} /> : null}
        </Modal>
    );
}