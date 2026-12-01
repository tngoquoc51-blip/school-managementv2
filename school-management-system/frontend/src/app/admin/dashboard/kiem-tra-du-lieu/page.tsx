'use client';

import React from 'react';
import { useDx, n0 } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, ErrorBox, Head, Kpi, PageSkeleton, Pill } from '../_ui/kit';

const TONE: Record<string, any> = { bad: 'bad', warn: 'warn', info: 'info' };

export default function Integrity() {
    const { q } = useDash();
    const { data, error, loading, reload, updated } = useDx<any>('integrity', q);
    if (loading && !data) return <PageSkeleton rows={1} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const sorted = [...data.checks].sort((a: any, b: any) => (b.n > 0 ? 1 : 0) - (a.n > 0 ? 1 : 0) || ['bad', 'warn', 'info'].indexOf(a.sev) - ['bad', 'warn', 'info'].indexOf(b.sev));
    const dupScores = data.checks.find((c: any) => c.key === 'dup_scores');
    return (
        <>
            <Head title="Kiểm tra toàn vẹn dữ liệu" desc={`Đối chiếu ${n0(data.students)} học sinh của năm học đang xem: trùng mã, trùng bảng điểm, xếp lớp, điểm sai khoảng, tài khoản…`}
                  right={<><span className="dx-fresh"><i />Kiểm tra lúc {updated?.toLocaleTimeString('vi-VN')}</span><button className="dx-btn ghost" onClick={reload}>Kiểm tra lại</button></>} />
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
                <Kpi label="Đạt" value={`${data.passed}/${data.total}`} note="Phép kiểm tra không có vấn đề" tone="ok" />
                <Kpi label="Lỗi dữ liệu" value={data.issues.bad || 0} note="Cần sửa" tone={data.issues.bad ? 'bad' : 'ok'} />
                <Kpi label="Cảnh báo" value={data.issues.warn || 0} note="Nên xem xét" tone={data.issues.warn ? 'warn' : 'ok'} />
                <Kpi label="Bảng điểm trùng nhau" value={dupScores?.n ?? 0} note={dupScores?.n === 0 ? 'Không có học sinh nào trùng dữ liệu học lực' : 'Có học sinh trùng điểm'} tone={dupScores?.n === 0 ? 'ok' : 'bad'} />
            </div>
            <Card flush>
                {sorted.map((c: any) => {
                    const tone = c.n === 0 ? 'ok' : c.sev;
                    return (
                        <div key={c.key} className={`dx-check ${c.n === 0 ? '' : c.sev}`}>
                            <span className="ic">{c.n === 0 ? '✓' : c.sev === 'bad' ? '×' : c.sev === 'warn' ? '!' : 'i'}</span>
                            <div><b>{c.label}</b><span className="d">{c.n === 0 ? 'Không phát hiện vấn đề.' : c.hint}</span>
                                {c.sample?.length > 0 && <div style={{ marginTop: 6, fontSize: 12 }} className="dx-muted">{c.sample.map((s: any, i: number) => <div key={i}>{Object.entries(s).map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>)}</div>}</div>
                            <Pill tone={c.n === 0 ? 'ok' : TONE[tone]}>{c.n === 0 ? 'Đạt' : `${n0(c.n)} mục`}</Pill>
                        </div>
                    );
                })}
            </Card>
        </>
    );
}