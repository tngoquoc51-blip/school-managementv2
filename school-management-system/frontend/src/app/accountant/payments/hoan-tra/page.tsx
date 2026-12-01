'use client';
// Hoàn trả học phí đã duyệt, chờ lập phiếu chi (/accountant/payments/hoan-tra) – liên kết với module Hoàn trả
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React from 'react';
import { Btn, Empty, ErrorBox, Loading, Pill, dt, useLoad, vc, vnd } from '../_pv';

type Rf = { id: number; code: string; amount: number; reason_label: string; method: string; payee_name: string; bank_name: string | null; bank_account: string | null; student: string; decided_at: string | null };
export default function RefundsToPay() {
    const router = useRouter(); const { data, err, loading, reload } = useLoad(() => vc<{ data: Rf[] }>('refundables'), []);
    if (loading && !data) return <Loading />; if (err || !data) return <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} />;
    const sum = data.data.reduce((s, r) => s + r.amount, 0);
    return (
        <div className="ta-page">
            <div className="pv-note"><b>Liên kết với module Hoàn trả học phí.</b><p>Các đề nghị hoàn trả đã được duyệt sẽ hiện ở đây. Bấm “Lập phiếu chi” để tạo phiếu chi đã điền sẵn người nhận và số tiền; khi phiếu được chi tiền, đề nghị hoàn trả tự chuyển sang “Đã chi”. Đề nghị mới được lập tại <Link href="/accountant/refunds" className="ta-link">Hoàn trả học phí</Link>.</p></div>
            {data.data.length === 0 ? <Empty icon="check" title="Không có khoản hoàn trả nào chờ lập phiếu chi" /> : <>
                <div className="pv-sum"><div><small>Số đề nghị</small><b>{data.data.length}</b></div><div><small>Tổng cần hoàn trả</small><b>{vnd(sum)}</b></div></div>
                <div className="pv-cards">{data.data.map((r) => (
                    <article key={r.id} className="pv-card"><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{r.code}</b><Pill tone="sky">{r.reason_label}</Pill></div><h4>{r.student}</h4>
                        <p>Người nhận: <b>{r.payee_name}</b>{r.bank_account ? <><br />{r.bank_account} · {r.bank_name}</> : null}</p><b style={{ fontSize: 20, color: '#0f766e' }}>{vnd(r.amount)}</b><small className="ta-mute">Duyệt lúc {dt(r.decided_at)}</small>
                        <footer><Btn tone="primary" size="sm" onClick={() => router.push(`/accountant/payments/tao-moi?ref_id=${r.id}`)}>Lập phiếu chi</Btn></footer></article>))}</div></>}
        </div>
    );
}