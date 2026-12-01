'use client';

import Link from 'next/link';
import React from 'react';
import { useDx, n0, n1, ago, dmy } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, ErrorBox, Head, PageSkeleton, Pill } from '../_ui/kit';
import { Bars, Donut } from '../_ui/charts';

export default function Health() {
    const { q } = useDash();
    const { data, error, loading, reload, updated } = useDx<any>('health', q, { every: 60000 });
    if (loading && !data) return <PageSkeleton rows={2} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const col = data.score >= 85 ? '#0e9f8e' : data.score >= 60 ? '#e0a100' : '#d6403a';
    const bad = data.checks.filter((c: any) => c.status === 'bad').length;
    return (
        <>
            <Head title="Sức khỏe hệ thống" desc="Kiểm tra nhanh trước khi đưa lên máy chủ: cơ sở dữ liệu, cấu hình an toàn, sao lưu, dung lượng."
                  right={<><span className="dx-fresh"><i />{updated?.toLocaleTimeString('vi-VN')}</span><button className="dx-btn ghost" onClick={reload}>Kiểm tra lại</button><Link className="dx-btn" href="/admin/backup">Sao lưu ngay</Link></>} />
            {bad > 0 && <div className="dx-note bad"><span>⛔</span><span><b>{bad} mục cần sửa trước khi chạy thật.</b> Xem danh sách bên dưới (các mục đỏ). Lưu ý: dung lượng đĩa và APP_ENV phụ thuộc máy bạn đang chạy.</span></div>}
            <div className="dx-grid dx-g-12">
                <Card title="Điểm sức khỏe"><div className="dx-flexrow" style={{ justifyContent: 'center' }}><Donut data={[{ label: 'Điểm', value: data.score, color: col }, { label: 'Còn thiếu', value: 100 - data.score, color: '#e4ebf4' }]} size={160} thick={18} center={<span className="dx-score" style={{ color: col }}>{data.score}</span>} sub="trên 100" /></div>
                    <dl className="dx-kv" style={{ marginTop: 16 }}><dt>PHP</dt><dd>{data.runtime.php}</dd><dt>Laravel</dt><dd>{data.runtime.laravel}</dd><dt>Múi giờ</dt><dd>{data.runtime.timezone}</dd><dt>Giờ máy chủ</dt><dd>{data.runtime.server_time}</dd><dt>Bộ nhớ đỉnh</dt><dd>{data.runtime.memory_mb} MB</dd></dl></Card>
                <Card title="Kiểm tra cấu hình" flush>{data.checks.map((c: any) => <div key={c.key} className={`dx-check ${c.status}`}><span className="ic">{c.status === 'ok' ? '✓' : c.status === 'warn' ? '!' : '×'}</span><div><b>{c.label}</b><span className="d">{c.detail}</span></div><Pill tone={c.status === 'ok' ? 'ok' : c.status === 'warn' ? 'warn' : 'bad'}>{c.status === 'ok' ? 'Tốt' : c.status === 'warn' ? 'Lưu ý' : 'Cần sửa'}</Pill></div>)}</Card>
            </div>
            <div className="dx-grid dx-g-2">
                <Card title="Cơ sở dữ liệu" sub={`${data.db.tables} bảng · ${data.db.size_mb} MB · phản hồi ${data.db.ping_ms} ms`}><Bars fmt={(v) => `${n1(v, 1)} MB`} items={data.db.largest.map((t: any) => ({ label: t.name, sub: `${n0(t.rows)} dòng`, value: Number(t.mb) }))} /></Card>
                <Card title="Sao lưu gần đây" flush><table className="dx-tbl"><tbody>{data.backups.length === 0 ? <tr><td className="dx-muted">Chưa có bản sao lưu.</td></tr> : data.backups.map((b: any) => <tr key={b.code}><td><b>{b.code}</b><br /><small className="dx-muted">{b.type} · {ago(b.created_at)}</small></td><td>{b.status === 'failed' ? <Pill tone="bad">Thất bại</Pill> : <Pill tone="ok">Thành công</Pill>}{b.error_message && <><br /><small className="dx-muted">{String(b.error_message).slice(0, 80)}</small></>}</td></tr>)}</tbody></table></Card>
            </div>
        </>
    );
}