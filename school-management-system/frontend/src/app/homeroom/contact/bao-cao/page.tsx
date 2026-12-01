'use client';
import React, { useState } from 'react';
import { useHc, downloadCsv } from '@/lib/hr-contact';
import { useHc2 } from '../_ctx';
import { Bars, Card, Columns, Empty, ErrorBox, Kpi, PageLoading } from '../_components/ui';

const CH: Record<string, string> = { call: 'Gọi điện', sms: 'SMS', zalo: 'Zalo', message: 'Cổng phụ huynh', meeting: 'Gặp trực tiếp', home_visit: 'Thăm gia đình', email: 'Email' };
const OUT: Record<string, string> = { success: 'Thành công', promised: 'Hứa phối hợp', callback: 'Hẹn gọi lại', no_answer: 'Không liên lạc được', refused: 'Không hợp tác', wrong_number: 'Sai số' };
const OC: Record<string, string> = { success: '#0f766e', promised: '#0891b2', callback: '#2563eb', no_answer: '#f59e0b', refused: '#dc2626', wrong_number: '#9f1239' };

export default function Report() {
    const { q, openModal, openStudent, version } = useHc2(); const [days, setDays] = useState(90);
    const { data, error, loading, reload } = useHc<any>('report', { ...q, days, v: version });
    if (loading && !data) return <PageLoading />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const d = data; const fu = d.follow_up; const ap = d.appointments;
    return (
        <>
            <div className="hc-filters">{[30, 60, 90, 180].map((x) => <button key={x} className={`hc-pill ${days === x ? 'on' : ''}`} onClick={() => setDays(x)}>{x} ngày</button>)}
                <button className="hc-btn ghost" onClick={() => downloadCsv('bao-cao-lien-he-phu-huynh.csv', [['Chỉ số', 'Giá trị'], ['Số học sinh', d.students], ['Đã liên hệ', d.contacted], ['Tỷ lệ phủ (%)', d.coverage ?? ''], ['Tổng lượt liên hệ', d.total_contacts], ['Trung bình / học sinh', d.avg_per_student], ...Object.entries(d.by_channel).map(([k, v]) => [`Hình thức: ${CH[k] || k}`, v as number]), ['Chưa từng liên hệ', d.never_contacted.length]])}>Xuất CSV</button></div>
            <div className="hc-kpis">
                <Kpi label="Tỷ lệ phủ liên hệ" value={`${d.coverage ?? 0}%`} note={`${d.contacted}/${d.students} học sinh trong ${d.days} ngày`} tone={(d.coverage ?? 0) >= 80 ? 'ok' : 'warn'} />
                <Kpi label="Tổng lượt liên hệ" value={d.total_contacts} note={`TB ${d.avg_per_student} lượt / học sinh`} />
                <Kpi label="Hoàn tất liên hệ lại" value={fu.total ? `${Math.round((fu.done / fu.total) * 100)}%` : '—'} note={`${fu.done}/${fu.total} việc · ${fu.overdue} quá hạn`} tone={fu.overdue ? 'bad' : 'ok'} />
                <Kpi label="Lịch hẹn" value={(ap.done || 0) + (ap.scheduled || 0) + (ap.no_show || 0) + (ap.cancelled || 0)} note={`${ap.done || 0} hoàn thành · ${ap.no_show || 0} vắng mặt`} />
                <Kpi label="Chưa từng liên hệ" value={d.never_contacted.length} note={`Trong ${d.days} ngày qua`} tone={d.never_contacted.length ? 'warn' : 'ok'} />
            </div>
            <div className="hc-three">
                <Card title="Theo hình thức">{Object.keys(d.by_channel).length ? <Bars items={Object.entries(d.by_channel).map(([k, v]) => ({ label: CH[k] || k, value: v as number }))} /> : <Empty>Chưa có dữ liệu.</Empty>}</Card>
                <Card title="Theo kết quả">{Object.keys(d.by_outcome).length ? <Bars items={Object.entries(d.by_outcome).map(([k, v]) => ({ label: OUT[k] || k || 'Chưa ghi', value: v as number, color: OC[k] }))} /> : <Empty>Chưa có dữ liệu.</Empty>}</Card>
                <Card title="Theo chủ đề">{d.by_topic.length ? <Bars items={d.by_topic.map((t: any) => ({ label: t.topic, value: Number(t.n) }))} /> : <Empty>Chưa có dữ liệu.</Empty>}</Card>
            </div>
            <div className="hc-two">
                <Card title="Theo tháng" sub="Tổng lượt liên hệ (6 tháng gần nhất)">{d.monthly.length ? <Columns height={130} items={d.monthly.map((m: any) => ({ label: `T${m.m.slice(5)}`, value: Number(m.n) }))} /> : <Empty>Chưa có dữ liệu.</Empty>}</Card>
                <Card title="Mỗi học sinh được liên hệ mấy lần?"><Bars items={Object.entries(d.distribution).map(([k, v]) => ({ label: k === '0' ? 'Chưa liên hệ' : `${k} lần`, value: v as number, color: k === '0' ? '#f59e0b' : undefined }))} /></Card>
            </div>
            <Card title={`Học sinh chưa từng được liên hệ (${d.never_contacted.length})`} sub="Nên ưu tiên gọi hoặc nhắn tin" right={d.never_contacted.length > 0 && <button className="hc-btn sm" onClick={() => openModal({ kind: 'log' })}>+ Ghi liên hệ</button>}>
                {d.never_contacted.length === 0 ? <Empty>Tất cả học sinh đều đã được liên hệ.</Empty> : <div className="hc-chips">{d.never_contacted.map((s: any) => <button key={s.id} className="hc-pill" onClick={() => openStudent(s.id)}>{s.name}</button>)}</div>}
            </Card>
        </>
    );
}