import { buildDocx } from './docx';

/** Xuất giáo án ra Word (.docx chuẩn) và in / lưu PDF. Hoàn toàn chạy trên trình duyệt. */
export interface Printable {
    code?: string; title: string; subject: string; grade: number; semester: number; week_no: number; periods: number;
    owner_name?: string; unit_name?: string | null; planned_date?: string | null; lesson_no?: number | string | null;
    obj_knowledge?: string | null; obj_competence?: string | null; obj_quality?: string | null;
    equipment?: string | null; assessment?: string | null; homework?: string | null; reflection?: string | null;
    activities: { title: string; minutes: number; goal?: string | null; content?: string | null; teacher_action?: string | null; student_action?: string | null; product?: string | null; method?: string | null }[];
    classes?: { name?: string }[];
}

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nl = (s?: string | null) => (s && s.trim() ? esc(s).replace(/\n/g, '<br/>') : '<i style="color:#888">(chưa soạn)</i>');
const dmy = (d?: string | null) => { const m = d ? /^(\d{4})-(\d{2})-(\d{2})/.exec(d) : null; return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

export function buildHtml(n: Printable): string {
    const rows = n.activities.map((a, i) => `
        <h3>${i + 1}. ${esc(a.title)} <span class="mu">(${a.minutes} phút)</span></h3>
        ${a.goal ? `<p><b>a) Mục tiêu:</b> ${nl(a.goal)}</p>` : ''}
        ${a.content ? `<p><b>b) Nội dung:</b> ${nl(a.content)}</p>` : ''}
        ${a.method ? `<p><b>Phương pháp, kỹ thuật:</b> ${esc(a.method)}</p>` : ''}
        <table><tr><th style="width:40%">Hoạt động của giáo viên</th><th style="width:40%">Hoạt động của học sinh</th><th>Sản phẩm</th></tr>
        <tr><td>${nl(a.teacher_action)}</td><td>${nl(a.student_action)}</td><td>${nl(a.product)}</td></tr></table>`).join('');
    return `<!doctype html><html lang="vi"><head><meta charset="utf-8"/><title>${esc(n.title)}</title>
<style>
 @page { size: A4; margin: 2cm 1.8cm; }
 body{font-family:'Times New Roman',serif;font-size:13pt;line-height:1.45;color:#111}
 h1{font-size:18pt;text-align:center;margin:6px 0 2px;text-transform:uppercase}
 h2{font-size:14pt;margin:18px 0 6px;border-bottom:1.5px solid #333;padding-bottom:2px}
 h3{font-size:13pt;margin:14px 0 4px}
 .sub{text-align:center;margin:0 0 12px;color:#444}
 .mu{font-weight:normal;color:#555}
 table{border-collapse:collapse;width:100%;margin:6px 0 10px}
 td,th{border:1px solid #444;padding:6px 8px;vertical-align:top;text-align:left}
 th{background:#eee}
 .meta td{border:none;padding:2px 8px 2px 0}
</style></head><body>
<h1>Kế hoạch bài dạy</h1>
<p class="sub">${esc(n.title)}</p>
<table class="meta"><tr><td><b>Môn:</b> ${esc(n.subject)}</td><td><b>Khối:</b> ${n.grade}</td><td><b>Học kỳ:</b> ${n.semester}</td><td><b>Tuần:</b> ${n.week_no}</td></tr>
<tr><td><b>Giáo viên:</b> ${esc(n.owner_name ?? '')}</td><td><b>Số tiết:</b> ${n.periods}</td><td><b>Tiết PPCT:</b> ${esc(n.lesson_no ?? '')}</td><td><b>Ngày dạy:</b> ${dmy(n.planned_date)}</td></tr>
${n.unit_name ? `<tr><td colspan="4"><b>Chủ đề / chương:</b> ${esc(n.unit_name)}</td></tr>` : ''}
${n.classes?.length ? `<tr><td colspan="4"><b>Lớp áp dụng:</b> ${n.classes.map((c) => esc(c.name)).join(', ')}</td></tr>` : ''}</table>
<h2>I. Mục tiêu</h2>
<p><b>1. Về kiến thức:</b><br/>${nl(n.obj_knowledge)}</p>
<p><b>2. Về năng lực:</b><br/>${nl(n.obj_competence)}</p>
<p><b>3. Về phẩm chất:</b><br/>${nl(n.obj_quality)}</p>
<h2>II. Thiết bị dạy học và học liệu</h2><p>${nl(n.equipment)}</p>
<h2>III. Tiến trình dạy học</h2>${rows || '<p><i>(chưa có hoạt động)</i></p>'}
<h2>IV. Kiểm tra, đánh giá</h2><p>${nl(n.assessment)}</p>
<h2>V. Hướng dẫn về nhà</h2><p>${nl(n.homework)}</p>
${n.reflection ? `<h2>VI. Rút kinh nghiệm sau tiết dạy</h2><p>${nl(n.reflection)}</p>` : ''}
</body></html>`;
}

const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'giao-an';

export function downloadWord(n: Printable) {
    const bytes = buildDocx(n);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${n.code ? `${n.code}-` : ''}${slug(n.title)}.docx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Mở cửa sổ in. Trả về false nếu trình duyệt chặn cửa sổ bật lên. */
export function printNote(n: Printable): boolean {
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) return false;
    w.document.open();
    w.document.write(buildHtml(n));
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
    return true;
}