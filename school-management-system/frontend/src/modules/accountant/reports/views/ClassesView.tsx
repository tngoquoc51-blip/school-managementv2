// Đặt tại: frontend/src/modules/accountant/reports/views/ClassesView.tsx
'use client';
import { useEffect, useState } from 'react';
import { rp, errMsg } from '../api';
import { BarChart } from '../charts';
import { num, vnd } from '../format';
import { Card, Progress, Skeleton } from '../ui';
import type { ViewProps } from './shared';

export default function ClassesView({ f, notify, go }: ViewProps) {
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { setRows(null); rp.classes(f).then(setRows).catch((e) => notify('err', errMsg(e))); }, [f.year, f.term, f.grade, f.class_id]); // eslint-disable-line
    if (!rows) return <Skeleton />;
    const sum = (k: string) => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
    return (
        <>
            <Card title="Tỷ lệ thu theo lớp (%)">
                <BarChart data={rows.map((r) => ({ label: r.name, value: r.rate }))} height={200} />
            </Card>
            <Card title={`Theo lớp & giáo viên chủ nhiệm (${rows.length} lớp)`} right={<span className="rp-sub">Bấm vào một lớp để xem từng học sinh</span>}>
                <div className="rp-table-wrap">
                    <table className="rp-table">
                        <thead><tr><th>Lớp</th><th>GVCN</th><th className="r">Sĩ số</th><th className="r">Nộp đủ</th><th className="r">Còn nợ</th><th className="r">Phải thu</th><th className="r">Đã thu</th><th className="r">Còn lại</th><th>Tỷ lệ</th></tr></thead>
                        <tbody>
                        {rows.map((r) => (
                            <tr key={r.id} className="click" onClick={() => go('students', { class_id: r.id })}>
                                <td><b>{r.name}</b><div className="rp-sub">Khối {r.grade}</div></td>
                                <td>{r.teacher ?? <span className="rp-sub">Chưa phân công</span>}<div className="rp-sub">{r.teacher_code}</div></td>
                                <td className="r">{num(r.students)}</td><td className="r">{num(r.paid_students)}</td><td className="r">{num(r.owing_students)}</td>
                                <td className="r">{vnd(r.billed)}</td><td className="r rp-money g">{vnd(r.collected)}</td><td className="r rp-money r">{vnd(r.outstanding)}</td>
                                <td><Progress value={r.rate} /></td>
                            </tr>
                        ))}
                        </tbody>
                        <tfoot><tr><td colSpan={2}>Toàn trường</td><td className="r">{num(sum('students'))}</td><td className="r">{num(sum('paid_students'))}</td><td className="r">{num(sum('owing_students'))}</td><td className="r">{vnd(sum('billed'))}</td><td className="r">{vnd(sum('collected'))}</td><td className="r">{vnd(sum('outstanding'))}</td><td /></tr></tfoot>
                    </table>
                </div>
            </Card>
        </>
    );
}