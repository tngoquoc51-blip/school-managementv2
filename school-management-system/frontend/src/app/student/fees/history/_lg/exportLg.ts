import { Detail, fmtDT, fmtDate, Row, Statement, vnd } from './lib';

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function download(name: string, content: string) {
    const blob = new Blob(['\ufeff', content], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function exportCsv(rows: Row[], name = 'lich-su-giao-dich') {
    const head = ['Thời gian', 'Loại', 'Nội dung', 'Phương thức', 'Mã tham chiếu', 'Hóa đơn', 'Số tiền (đ)', 'Chiều', 'Trạng thái', 'Ghi chú'].map(csvCell).join(',');
    const lines = rows.map((r) => [fmtDT(r.at), r.kind, r.title, r.method_label, r.ref, r.invoice_code, r.direction === 'in' ? r.amount : -r.amount, r.direction === 'in' ? 'Vào' : 'Ra', r.status_label, r.note].map(csvCell).join(','));
    download(`${name}.csv`, [head, ...lines].join('\r\n'));
}

function openPrint(title: string, html: string, landscape = false): boolean {
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) return false;
    w.document.open();
    w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"/><title>${esc(title)}</title><style>
      @page{size:A4 ${landscape ? 'landscape' : 'portrait'};margin:14mm} body{font-family:'Times New Roman',serif;color:#111;font-size:13pt}
      h1{text-align:center;font-size:18pt;margin:6px 0;text-transform:uppercase} .c{text-align:center} .s{color:#444;margin:0 0 12px}
      table{border-collapse:collapse;width:100%;margin-top:10px} th,td{border:1px solid #333;padding:6px 8px;font-size:11.5pt;text-align:left} th{background:#eee}
      td.n{text-align:right;white-space:nowrap} .kv{display:grid;grid-template-columns:170px 1fr;gap:6px 12px;margin:14px 0} .kv b{font-weight:600}
      .sig{display:flex;justify-content:space-between;margin-top:40px;text-align:center} .box{border:2px solid #111;padding:10px 14px;margin:14px 0;font-size:15pt;text-align:center}
    </style></head><body>${html}</body></html>`);
    w.document.close(); w.focus();
    setTimeout(() => w.print(), 300);
    return true;
}

export function printStatement(s: Statement): boolean {
    const rows = s.rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(fmtDT(r.at))}</td><td>${esc(r.title)}<br/><small>${esc(r.subtitle)}</small></td><td>${esc(r.status_label)}</td>
      <td class="n">${r.direction === 'in' ? '+' : '−'}${esc(vnd(r.amount))}</td><td class="n">${r.balance_after != null ? esc(vnd(r.balance_after)) : ''}</td></tr>`).join('');
    return openPrint('Sao kê giao dịch', `<h1>Sao kê giao dịch học phí</h1><p class="c s">Trường THPT Ngô Sĩ Liên</p>
      <div class="kv"><span>Học sinh</span><b>${esc(s.student.name)} (${esc(s.student.code)})</b><span>Kỳ sao kê</span><b>${esc(s.from ? fmtDate(s.from) : 'Từ đầu')} – ${esc(s.to ? fmtDate(s.to) : 'nay')}</b>
      <span>Số dư ví đầu kỳ</span><b>${esc(vnd(s.opening_balance))}</b><span>Tiền vào ví</span><b>${esc(vnd(s.wallet_in))}</b><span>Tiền ra khỏi ví</span><b>${esc(vnd(s.wallet_out))}</b>
      <span>Số dư ví cuối kỳ</span><b>${esc(vnd(s.closing_balance))}</b><span>Học phí đã nộp</span><b>${esc(vnd(s.fee_paid))}</b></div>
      <table><thead><tr><th>#</th><th>Thời gian</th><th>Nội dung</th><th>Trạng thái</th><th>Số tiền</th><th>Số dư ví</th></tr></thead><tbody>${rows || '<tr><td colspan="6">Không có giao dịch trong kỳ.</td></tr>'}</tbody></table>
      <p class="s">Lập lúc ${esc(fmtDT(s.generated_at))}. Chỉ ghi nhận số dư ví sau các giao dịch ví đã thành công.</p>`, true);
}

export function exportStatementCsv(s: Statement) {
    exportCsv(s.rows, `sao-ke-${s.student.code}-${(s.from ?? 'dau')}-${(s.to ?? 'nay')}`);
}

export function printReceipt(d: Detail): boolean {
    const r = d.item;
    return openPrint(`Biên lai ${r.ref ?? ''}`, `<h1>Biên lai thu học phí</h1><p class="c s">Trường THPT Ngô Sĩ Liên · Mã biên lai: <b>${esc(r.ref ?? '—')}</b></p>
      <div class="box">${esc(vnd(r.amount))}</div>
      <div class="kv"><span>Học sinh</span><b>${esc(d.student.name)} (${esc(d.student.code)})</b><span>Nội dung thu</span><b>${esc(d.invoice?.title ?? r.title)}</b><span>Hóa đơn</span><b>${esc(d.invoice?.code ?? r.invoice_code ?? '—')}</b>
      <span>Hình thức</span><b>${esc(r.method_label)}${r.subtitle.includes('·') ? ' · ' + esc(r.subtitle.split('·').slice(1).join('·').trim()) : ''}</b><span>Thời gian</span><b>${esc(fmtDT(r.at))}</b><span>Trạng thái</span><b>${esc(r.status_label)}</b>
      ${d.invoice ? `<span>Còn phải nộp (hóa đơn)</span><b>${esc(vnd(d.invoice.remaining))}</b>` : ''}</div>
      <div class="sig"><div>Người nộp<br/><br/><br/>(ký, ghi rõ họ tên)</div><div>Kế toán<br/><br/><br/>(ký, đóng dấu)</div></div>
      <p class="s">Biên lai điện tử in từ hệ thống quản lý trường học lúc ${esc(fmtDT(new Date().toISOString().replace('T', ' ')))}.</p>`);
}