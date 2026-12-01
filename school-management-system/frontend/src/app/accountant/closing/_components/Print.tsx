'use client';
import React from 'react';
import { vnd, fmtDate, fmtDateTime, SEV } from '../_lib/cs';

/** Biên bản khóa sổ – chỉ hiện khi in (Ctrl+P hoặc nút "In biên bản"). */
export function PrintSheet({ data }: { data: any }) {
    const p = data.period, s = data.snapshot?.summary || data.summary, r = s.receivable, checks = data.snapshot?.checks || data.checks;
    return (
        <div className="cs-print" aria-hidden>
            <div className="hd"><div><b>TRƯỜNG TRUNG HỌC PHỔ THÔNG</b><br />Phòng Kế toán – Tài vụ</div><div className="r"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br />Độc lập – Tự do – Hạnh phúc</div></div>
            <h1>BIÊN BẢN KHÓA SỔ KỲ KẾ TOÁN</h1><p className="c">{p.name} (từ {fmtDate(p.start_date)} đến {fmtDate(p.end_date)}) · Năm học {p.fiscal_label}</p>
            <h3>I. Số liệu chốt sổ</h3>
            <table><tbody>
            <tr><td>Công nợ đầu kỳ</td><td className="n">{vnd(r.opening)}</td></tr><tr><td>Phát sinh phải thu trong kỳ ({r.issued_count} hóa đơn)</td><td className="n">{vnd(r.issued)}</td></tr>
            <tr><td>Đã thu trong kỳ ({s.collected.count} phiếu thu)</td><td className="n">{vnd(r.collected)}</td></tr>{r.adjust_cash ? <tr><td>Điều chỉnh thu</td><td className="n">{vnd(r.adjust_cash)}</td></tr> : null}{r.write_off ? <tr><td>Xóa nợ</td><td className="n">{vnd(r.write_off)}</td></tr> : null}
            <tr className="t"><td>Công nợ cuối kỳ</td><td className="n">{vnd(r.closing)}</td></tr></tbody></table>
            <h3>II. Thu theo phương thức</h3>
            <table><tbody>{s.by_method.map((m: any) => <tr key={m.method}><td>{m.label} ({m.count} phiếu)</td><td className="n">{vnd(m.amount)}</td></tr>)}</tbody></table>
            <h3>III. Kết quả kiểm tra trước khi khóa</h3>
            <table><tbody>{checks.map((c: any) => <tr key={c.key}><td>{c.status === 'pass' ? '✓' : '!'} {c.label}</td><td>{c.status === 'pass' ? 'Đạt' : SEV[c.severity]?.label}</td></tr>)}</tbody></table>
            {data.snapshot?.ack_note && <p><b>Cảnh báo được chấp nhận:</b> {data.snapshot.ack_note}</p>}
            {p.status === 'closed' && <p className="fp">Khóa bởi <b>{p.closed_by_name}</b> lúc {fmtDateTime(p.closed_at)}.<br />Dấu vân tay dữ liệu (SHA-256): <code>{p.fingerprint}</code></p>}
            <div className="sign"><div>Người lập biểu<br /><i>(Ký, ghi rõ họ tên)</i></div><div>Kế toán trưởng<br /><i>(Ký, ghi rõ họ tên)</i></div><div>Hiệu trưởng<br /><i>(Ký, đóng dấu)</i></div></div>
        </div>
    );
}