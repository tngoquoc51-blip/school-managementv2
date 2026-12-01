// Đặt tại: frontend/src/modules/accountant/reports/views/FeesView.tsx
'use client';
import { useEffect, useState } from 'react';
import { rp, errMsg } from '../api';
import { CATEGORY, num, vnd } from '../format';
import { Badge, Card, Progress, Skeleton } from '../ui';
import type { ViewProps } from './shared';

export default function FeesView({ f, notify }: ViewProps) {
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { setRows(null); rp.fees(f).then(setRows).catch((e) => notify('err', errMsg(e))); }, [f.year, f.term, f.grade, f.class_id]); // eslint-disable-line
    if (!rows) return <Skeleton />;
    const t = rows.reduce((s, r) => ({ billed: s.billed + r.billed, collected: s.collected + r.collected, outstanding: s.outstanding + r.outstanding }), { billed: 0, collected: 0, outstanding: 0 });
    return (
        <Card title="Báo cáo theo từng khoản thu" right={<span className="rp-sub">Tiền đã thu được phân bổ theo tỷ lệ từng dòng trên hóa đơn</span>}>
            <div className="rp-table-wrap">
                <table className="rp-table">
                    <thead><tr><th>Khoản thu</th><th>Nhóm</th><th className="r">Đơn giá</th><th className="r">Số HS</th><th className="r">HS còn nợ</th><th className="r">Phải thu</th><th className="r">Đã thu</th><th className="r">Còn lại</th><th>Tỷ lệ thu</th></tr></thead>
                    <tbody>
                    {rows.length === 0 && <tr><td colSpan={9} className="rp-empty">Chưa có dữ liệu</td></tr>}
                    {rows.map((r) => (
                        <tr key={r.id}>
                            <td><b>{r.name}</b><div className="rp-sub">{r.code}</div></td>
                            <td><Badge c="mute">{CATEGORY[r.category] ?? r.category}</Badge></td>
                            <td className="r">{vnd(r.unit_price)}</td>
                            <td className="r">{num(r.students)}</td><td className="r">{num(r.owing_students)}</td>
                            <td className="r">{vnd(r.billed)}</td><td className="r rp-money g">{vnd(r.collected)}</td><td className="r rp-money r">{vnd(r.outstanding)}</td>
                            <td><Progress value={r.rate} /></td>
                        </tr>
                    ))}
                    </tbody>
                    <tfoot><tr><td colSpan={5}>Tổng cộng</td><td className="r">{vnd(t.billed)}</td><td className="r">{vnd(t.collected)}</td><td className="r">{vnd(t.outstanding)}</td><td /></tr></tfoot>
                </table>
            </div>
        </Card>
    );
}