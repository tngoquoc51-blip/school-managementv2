/**
 * Tạo tệp Word .docx chuẩn (Office Open XML) ngay trên trình duyệt, không cần thư viện ngoài.
 * Một tệp .docx là gói ZIP chứa các tệp XML; ở đây ghi ZIP kiểu "store" (không nén) kèm CRC32.
 */
import type { Printable } from './export';

const enc = new TextEncoder();

/* ---------- ZIP (store) ---------- */
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
})();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

function zip(files: { name: string; data: Uint8Array }[]): Uint8Array {
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const locals: Uint8Array[] = [];
    const centrals: Uint8Array[] = [];
    let offset = 0;
    for (const f of files) {
        const name = enc.encode(f.name);
        const crc = crc32(f.data);
        const lh = new DataView(new ArrayBuffer(30));
        lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
        lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
        lh.setUint32(18, f.data.length, true); lh.setUint32(22, f.data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
        locals.push(new Uint8Array(lh.buffer), name, f.data);
        const ch = new DataView(new ArrayBuffer(46));
        ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
        ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true);
        ch.setUint32(20, f.data.length, true); ch.setUint32(24, f.data.length, true); ch.setUint16(28, name.length, true);
        ch.setUint32(42, offset, true);
        centrals.push(new Uint8Array(ch.buffer), name);
        offset += 30 + name.length + f.data.length;
    }
    const cdSize = centrals.reduce((s, c) => s + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const parts = [...locals, ...centrals, new Uint8Array(end.buffer)];
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let pos = 0;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    return out;
}

/* ---------- WordprocessingML ---------- */
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>';

interface RunOpt { b?: boolean; i?: boolean; size?: number; color?: string }
const run = (text: string, o: RunOpt = {}) => {
    const lines = text.split('\n');
    const rpr = `<w:rPr>${FONT}${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}<w:sz w:val="${o.size ?? 26}"/><w:szCs w:val="${o.size ?? 26}"/></w:rPr>`;
    return lines.map((ln, k) => `<w:r>${rpr}${k > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${esc(ln)}</w:t></w:r>`).join('');
};
interface ParaOpt { align?: 'left' | 'center'; before?: number; after?: number; border?: boolean; keepNext?: boolean }
const para = (runs: string, o: ParaOpt = {}) =>
    `<w:p><w:pPr>${o.keepNext ? '<w:keepNext/>' : ''}${o.border ? '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="1" w:color="333333"/></w:pBdr>' : ''}<w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 80}" w:line="300" w:lineRule="auto"/>${o.align === 'center' ? '<w:jc w:val="center"/>' : ''}</w:pPr>${runs}</w:p>`;

const text = (s?: string | null) => (s && s.trim() ? s : '(chưa soạn)');
const body = (s?: string | null) => para(run(text(s), { i: !s || !s.trim(), color: !s || !s.trim() ? '888888' : undefined }));
const labeled = (label: string, s?: string | null) => (s && s.trim() ? para(run(`${label} `, { b: true }) + run(s)) : '');
const h2 = (s: string) => para(run(s, { b: true, size: 28 }), { before: 240, after: 100, border: true, keepNext: true });

function cell(content: string, w: number, head = false) {
    const shade = head ? '<w:shd w:val="clear" w:color="auto" w:fill="EDEDED"/>' : '';
    return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${shade}</w:tcPr>${content}</w:tc>`;
}
const BORDERS = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="444444"/>`).join('');
function table(rows: string[][], widths: number[], headRow = true) {
    const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
    const trs = rows.map((r, ri) => `<w:tr>${ri === 0 && headRow ? '<w:trPr><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${r.map((c, ci) => cell(c, widths[ci], ri === 0 && headRow)).join('')}</w:tr>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${BORDERS}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${trs}</w:tbl>${para('', { after: 60 })}`;
}
const dmy = (d?: string | null) => { const m = d ? /^(\d{4})-(\d{2})-(\d{2})/.exec(d) : null; return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };

function documentXml(n: Printable): string {
    const W = 9638; // chiều rộng vùng chữ A4, lề 2 cm (dxa)
    const out: string[] = [];
    out.push(para(run('KẾ HOẠCH BÀI DẠY', { b: true, size: 34 }), { align: 'center', after: 40 }));
    out.push(para(run(n.title || 'Chưa đặt tên bài dạy', { b: true, size: 28 }), { align: 'center', after: 160 }));
    const info = [
        ['Môn: ' + n.subject, 'Khối: ' + n.grade, 'Học kỳ: ' + n.semester, 'Tuần: ' + n.week_no],
        ['Giáo viên: ' + (n.owner_name ?? ''), 'Số tiết: ' + n.periods, 'Tiết PPCT: ' + (n.lesson_no ?? ''), 'Ngày dạy: ' + dmy(n.planned_date)],
    ].map((r) => r.map((c) => para(run(c, { size: 24 }), { after: 20 })));
    out.push(table(info, [3200, 1700, 2000, 2738], false));
    if (n.unit_name) out.push(labeled('Chủ đề / chương:', n.unit_name));
    if (n.classes?.length) out.push(labeled('Lớp áp dụng:', n.classes.map((c) => c.name).join(', ')));

    out.push(h2('I. MỤC TIÊU'));
    out.push(para(run('1. Về kiến thức', { b: true }), { keepNext: true }), body(n.obj_knowledge));
    out.push(para(run('2. Về năng lực', { b: true }), { keepNext: true }), body(n.obj_competence));
    out.push(para(run('3. Về phẩm chất', { b: true }), { keepNext: true }), body(n.obj_quality));
    out.push(h2('II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU'), body(n.equipment));
    out.push(h2('III. TIẾN TRÌNH DẠY HỌC'));
    if (!n.activities.length) out.push(body(''));
    n.activities.forEach((a, i) => {
        out.push(para(run(`${i + 1}. ${a.title}`, { b: true }) + run(`  (${a.minutes} phút)`, { i: true, color: '555555' }), { before: 160, keepNext: true }));
        out.push(labeled('a) Mục tiêu:', a.goal), labeled('b) Nội dung:', a.content), labeled('Phương pháp, kỹ thuật:', a.method));
        const cellp = (v?: string | null) => para(run(text(v), { size: 24, i: !v || !v.trim(), color: !v || !v.trim() ? '888888' : undefined }), { after: 40 });
        out.push(table([
            ['Hoạt động của giáo viên', 'Hoạt động của học sinh', 'Sản phẩm'].map((h) => para(run(h, { b: true, size: 24 }), { after: 20 })),
            [cellp(a.teacher_action), cellp(a.student_action), cellp(a.product)],
        ], [3900, 3900, 1838]));
    });
    out.push(h2('IV. KIỂM TRA, ĐÁNH GIÁ'), body(n.assessment));
    out.push(h2('V. HƯỚNG DẪN VỀ NHÀ'), body(n.homework));
    if (n.reflection && n.reflection.trim()) out.push(h2('VI. RÚT KINH NGHIỆM SAU TIẾT DẠY'), body(n.reflection));
    void W;
    const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${out.join('')}${sect}</w:body></w:document>`;
}

export function buildDocx(n: Printable): Uint8Array {
    const xml = (s: string) => enc.encode(s);
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zip([
        { name: '[Content_Types].xml', data: xml(`${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`) },
        { name: '_rels/.rels', data: xml(`${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`) },
        { name: 'word/_rels/document.xml.rels', data: xml(`${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
        { name: 'word/styles.xml', data: xml(`${H}<w:styles xmlns="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>${FONT}<w:sz w:val="26"/><w:szCs w:val="26"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`) },
        { name: 'docProps/core.xml', data: xml(`${H}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(n.title)}</dc:title><dc:creator>${esc(n.owner_name ?? '')}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`) },
        { name: 'word/document.xml', data: xml(documentXml(n)) },
    ]);
}