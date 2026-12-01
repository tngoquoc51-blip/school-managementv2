import { METHOD, fmtDateTime, money } from './format';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

/** Mở cửa sổ in biên lai thu BHYT (khổ A5, chữ rõ ràng, không phụ thuộc CSS của hệ thống). */
export function printReceipt(r: { code: string; student: string; studentCode?: string; className?: string | null; amount: number; method: string; reference?: string | null; campaign: string; by?: string | null; at?: string | null; dueAfter?: number }) {
    const w = window.open('', '_blank', 'width=720,height=800');
    if (!w) return false;
    w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Biên lai ${esc(r.code)}</title>
<style>@page{size:A5;margin:12mm}body{font:14px/1.55 "Segoe UI",Arial,sans-serif;color:#111;margin:0}
h1{font-size:18px;text-align:center;margin:0}p.c{text-align:center;margin:2px 0 14px;color:#444}
table{width:100%;border-collapse:collapse}td{padding:6px 0;border-bottom:1px dotted #999;vertical-align:top}td:first-child{width:38%;color:#444}
.amt{font-size:20px;font-weight:700}.sign{display:flex;justify-content:space-between;margin-top:30px;text-align:center}.sign div{width:45%}</style></head><body>
<h1>BIÊN LAI THU BẢO HIỂM Y TẾ HỌC SINH</h1><p class="c">Số: <b>${esc(r.code)}</b> · ${esc(fmtDateTime(r.at || new Date().toISOString()))}</p>
<table><tr><td>Học sinh</td><td><b>${esc(r.student)}</b> ${r.studentCode ? '(' + esc(r.studentCode) + ')' : ''}</td></tr>
<tr><td>Lớp</td><td>${esc(r.className || '—')}</td></tr><tr><td>Nội dung thu</td><td>${esc(r.campaign)}</td></tr>
<tr><td>Số tiền</td><td class="amt">${esc(money(r.amount))}</td></tr>
<tr><td>Hình thức</td><td>${esc(METHOD[r.method] || r.method)}${r.reference ? ' · mã GD ' + esc(r.reference) : ''}</td></tr>
${r.dueAfter !== undefined ? `<tr><td>Còn phải đóng</td><td>${esc(money(r.dueAfter))}</td></tr>` : ''}</table>
<div class="sign"><div>Người nộp tiền<br><br><br></div><div>Kế toán thu tiền<br><br><br>${esc(r.by || '')}</div></div>
<script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
    return true;
}