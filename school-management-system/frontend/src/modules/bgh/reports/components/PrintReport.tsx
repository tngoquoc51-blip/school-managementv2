'use client';

import { useEffect } from 'react';
import s from '../bgh.module.css';
import { dmy, money, num, pc, score, SEM_LABEL } from '../format';
import type { ClassRow, Conduct, Finance, Overview, Teachers } from '../types';
import { Icon } from '../ui';

/** Style toàn cục: khi in chỉ giữ lại phần có class bgh-print-area. */
const PRINT_CSS = `@media print { body * { visibility: hidden !important; } .bgh-print-area, .bgh-print-area * { visibility: visible !important; } .bgh-print-area { position: absolute !important; left: 0; top: 0; width: 100% !important; box-shadow: none !important; padding: 8mm !important; } .bgh-no-print { display: none !important; } @page { size: A4; margin: 10mm; } }`;

export interface ReportData { generated_at?: string; overview: Overview; classes: ClassRow[]; teachers: Teachers; finance: Finance; conduct: Conduct }

export default function PrintReport({ title, data, yearLabel, semester, onClose }: { title: string; data: ReportData; yearLabel: string; semester: number; onClose: () => void }) {
    useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
    const o = data.overview; const k = o.kpi; const f = data.finance; const today = dmy(new Date().toISOString().slice(0, 10));
    return (
        <div className={s.printSheet} role="dialog" aria-modal="true" aria-label="Xem trước báo cáo">
            <style>{PRINT_CSS}</style>
            <div className={`${s.printBar} bgh-no-print`}>
                <b>Xem trước báo cáo</b>
                <span style={{ display: 'flex', gap: 8 }}>
                    <button className={`${s.btn} ${s.light}`} onClick={() => window.print()}><Icon name="print" size={16} />In / Lưu PDF</button>
                    <button className={`${s.btn} ${s.ghostLight}`} onClick={onClose}><Icon name="x" size={16} />Đóng</button>
                </span>
            </div>
            <div className={`${s.repSheet} bgh-print-area`} style={{ marginTop: 18 }}>
                <div className={s.repTop}><div><b>SỞ GIÁO DỤC VÀ ĐÀO TẠO</b><br />TRƯỜNG THPT</div><div><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br /><u>Độc lập – Tự do – Hạnh phúc</u></div></div>
                <h2>{title.toUpperCase()}</h2>
                <div style={{ textAlign: 'center' }}>Năm học {yearLabel} · {SEM_LABEL[semester]} · Ngày lập {today}</div>
                <h3 style={{ textAlign: 'left' }}>I. Quy mô và kết quả chung</h3>
                <table><tbody>
                <tr><th>Tổng số học sinh</th><td>{num(k.students)} (nam {k.male})</td><th>Số lớp / GVCN</th><td>{k.classes} / {k.homeroom_teachers}</td></tr>
                <tr><th>Điểm trung bình toàn trường</th><td>{score(k.avg)}</td><th>Học lực Khá – Giỏi</th><td>{pc(k.good_pct)}</td></tr>
                <tr><th>Học lực Yếu – Kém</th><td>{pc(k.weak_pct)}</td><th>Hạnh kiểm Tốt</th><td>{pc(k.conduct_good_pct)}</td></tr>
                <tr><th>Học phí phải thu</th><td>{num(k.due)} đ</td><th>Đã thu</th><td>{num(k.paid)} đ ({pc(k.collect_pct)})</td></tr>
                </tbody></table>
                <h3 style={{ textAlign: 'left' }}>II. Phân loại học lực và hạnh kiểm</h3>
                <table><thead><tr><th>Học lực</th>{o.hl.map((x) => <th key={x.label}>{x.label}</th>)}</tr></thead><tbody>
                <tr><td>Số học sinh</td>{o.hl.map((x) => <td key={x.label}>{x.count}</td>)}</tr><tr><td>Tỷ lệ</td>{o.hl.map((x) => <td key={x.label}>{pc(x.pct)}</td>)}</tr></tbody></table>
                <table><thead><tr><th>Hạnh kiểm</th>{o.hk.map((x) => <th key={x.label}>{x.label}</th>)}</tr></thead><tbody>
                <tr><td>Số học sinh</td>{o.hk.map((x) => <td key={x.label}>{x.count}</td>)}</tr><tr><td>Tỷ lệ</td>{o.hk.map((x) => <td key={x.label}>{pc(x.pct)}</td>)}</tr></tbody></table>
                <h3 style={{ textAlign: 'left' }}>III. Kết quả từng lớp</h3>
                <table><thead><tr><th>Lớp</th><th>GVCN</th><th>Sĩ số</th><th>ĐTB</th><th>Giỏi</th><th>Khá</th><th>TB</th><th>Yếu</th><th>%HK Tốt</th><th>Hạng</th></tr></thead><tbody>
                {data.classes.map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.homeroom ?? '—'}</td><td>{x.size}</td><td>{score(x.avg)}</td><td>{x.gioi}</td><td>{x.kha}</td><td>{x.tb}</td><td>{x.yeu}</td><td>{pc(x.conduct_good_pct)}</td><td>{x.rank ?? '—'}</td></tr>)}</tbody></table>
                <h3 style={{ textAlign: 'left' }}>IV. Thu học phí theo khối</h3>
                <table><thead><tr><th>Khối</th><th>Phải thu</th><th>Đã thu</th><th>Còn lại</th><th>Tỷ lệ</th><th>HS còn nợ</th></tr></thead><tbody>
                {f.by_grade.map((g) => <tr key={g.grade}><td>{g.grade}</td><td>{money(g.due)}</td><td>{money(g.paid)}</td><td>{money(g.remain)}</td><td>{pc(g.pct)}</td><td>{g.debtors}</td></tr>)}</tbody></table>
                <div className={s.signRow}><div><b>Người lập báo cáo</b><br /><i>(Ký, ghi rõ họ tên)</i></div><div><b>HIỆU TRƯỞNG</b><br /><i>(Ký, đóng dấu)</i></div></div>
            </div>
        </div>
    );
}