'use client';
// Lập / sửa phiếu chi (/accountant/payments/tao-moi?id=… hoặc ?ref_id=… để lập từ đề nghị hoàn trả)
import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense } from 'react';
import { Card, ErrorBox, Loading, VoucherForm, useLoad, vc } from '../_pv';

type Rf = { id: number; code: string; amount: number; payee_name: string; payee_phone: string | null; bank_name: string | null; bank_account: string | null; bank_holder: string | null; method: string; student: string; reason_label: string };
function Inner() {
    const sp = useSearchParams(); const router = useRouter(); const id = Number(sp.get('id') || 0); const refId = Number(sp.get('ref_id') || 0);
    const { data, err, loading, reload } = useLoad(() => (refId ? vc<{ data: Rf[] }>('refundables') : Promise.resolve(null)), [refId]);
    if (refId && loading && !data) return <Loading />;
    if (err) return <ErrorBox msg={err} retry={reload} />;
    const r = refId ? data?.data.find((x) => x.id === refId) : undefined;
    if (refId && !r) return <ErrorBox msg="Đề nghị hoàn trả này không còn ở trạng thái chờ lập phiếu chi (đã có phiếu hoặc đã chi)." />;
    const back = () => router.push('/accountant/payments/danh-sach');
    return (
        <div className="ta-page">
            <Card title={id ? 'Sửa phiếu chi nháp' : r ? `Lập phiếu chi hoàn trả ${r.code}` : 'Lập phiếu chi mới'} sub={r ? `${r.student} · ${r.reason_label}` : 'Điền đủ thông tin, lưu nháp hoặc gửi duyệt ngay'} pad={false}><span /></Card>
            <VoucherForm id={id || undefined} onCancel={back} onSaved={back}
                         preset={r ? { ref_id: r.id, ref_code: r.code, amount: r.amount, payee_name: r.payee_name, payee_phone: r.payee_phone || '', bank_name: r.bank_name || '', bank_account: r.bank_account || '', bank_holder: r.bank_holder || '', method: r.method, purpose: `Hoàn trả học phí ${r.code} – ${r.student}`, category_id: 0 } : undefined} />
        </div>
    );
}
export default function CreatePage() { return <Suspense fallback={<Loading />}><Inner /></Suspense>; }