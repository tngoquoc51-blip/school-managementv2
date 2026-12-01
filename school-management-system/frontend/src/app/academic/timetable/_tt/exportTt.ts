import { Cell, PeriodInfo, WD } from './lib';

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

function download(name: string, content: string, type: string) {
    const blob = new Blob(['\ufeff', content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Xuất toàn bộ thời khóa biểu ra CSV (mở bằng Excel): mỗi dòng một tiết của một lớp. */
export function exportCsv(year: string, cells: Cell[], periods: PeriodInfo[]) {
    const time = new Map(periods.map((p) => [p.period, `${p.start}-${p.end}`]));
    const rows = [['Lớp', 'Khối', 'Thứ', 'Tiết', 'Giờ', 'Môn', 'Giáo viên'].map(csvCell).join(',')];
    [...cells].sort((a, b) => a.class_name.localeCompare(b.class_name, 'vi') || a.weekday - b.weekday || a.period - b.period)
        .forEach((c) => rows.push([c.class_name, c.grade, WD[c.weekday], c.period, time.get(c.period) ?? '', c.subject, c.teacher].map(csvCell).join(',')));
    download(`thoi-khoa-bieu-${year.replace(/[^0-9]+/g, '-')}.csv`, rows.join('\r\n'), 'text/csv;charset=utf-8');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** In (hoặc lưu PDF) một thời khóa biểu dạng lưới tuần. */
export function printGrid(title: string, sub: string, cells: Cell[], periods: PeriodInfo[], teacherMode: boolean): boolean {
    const days = [2, 3, 4, 5, 6, 7];
    const head = days.map((d) => `<th>${WD[d]}</th>`).join('');
    const body = periods.map((p) => `<tr><td class="p"><b>Tiết ${p.period}</b><br/>${p.start}–${p.end}</td>${days.map((d) => {
        const c = cells.find((x) => x.weekday === d && x.period === p.period);
        return `<td>${c ? `<b>${esc(c.subject)}</b><br/>${esc(teacherMode ? `Lớp ${c.class_name}` : c.teacher)}` : ''}</td>`;
    }).join('')}</tr>`).join('');
    const w = window.open('', '_blank', 'width=1000,height=800');
    if (!w) return false;
    w.document.open();
    w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"/><title>${esc(title)}</title><style>
      @page{size:A4 landscape;margin:14mm} body{font-family:'Times New Roman',serif;color:#111}
      h1{text-align:center;font-size:20pt;margin:0 0 4px;text-transform:uppercase} p{text-align:center;margin:0 0 14px;color:#444}
      table{border-collapse:collapse;width:100%} th,td{border:1px solid #333;padding:8px 6px;text-align:center;font-size:12pt;height:54px} th{background:#eee} td.p{width:96px;background:#f6f6f6}
    </style></head><body><h1>Thời khóa biểu – ${esc(title)}</h1><p>${esc(sub)}</p><table><thead><tr><th>Tiết</th>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);
    w.document.close(); w.focus();
    setTimeout(() => w.print(), 300);
    return true;
}