'use client';

import { Printable } from '../_lib/export';
import { fmtDate } from './ui';

const Block = ({ text }: { text?: string | null }) =>
    text && text.trim() ? <p className="gn-pv-text">{text}</p> : <p className="gn-pv-empty">Chưa soạn</p>;

/** Bản xem trước giáo án dạng văn bản – dùng trong trình soạn thảo, thư viện chung và màn hình duyệt. */
export default function NotePreview({ n }: { n: Printable }) {
    return (
        <article className="gn-pv">
            <header>
                <small>Kế hoạch bài dạy{n.code ? ` · ${n.code}` : ''}</small>
                <h2>{n.title || 'Chưa đặt tên bài dạy'}</h2>
                <dl>
                    <div><dt>Môn</dt><dd>{n.subject}</dd></div>
                    <div><dt>Khối</dt><dd>{n.grade}</dd></div>
                    <div><dt>Học kỳ</dt><dd>{n.semester}</dd></div>
                    <div><dt>Tuần</dt><dd>{n.week_no}</dd></div>
                    <div><dt>Số tiết</dt><dd>{n.periods}</dd></div>
                    {n.planned_date && <div><dt>Ngày dạy</dt><dd>{fmtDate(n.planned_date)}</dd></div>}
                    {n.owner_name && <div><dt>Giáo viên</dt><dd>{n.owner_name}</dd></div>}
                    {n.classes && n.classes.length > 0 && <div><dt>Lớp</dt><dd>{n.classes.map((c) => c.name).join(', ')}</dd></div>}
                </dl>
                {n.unit_name && <p className="gn-pv-unit">Chủ đề: {n.unit_name}</p>}
            </header>

            <section><h3>I. Mục tiêu</h3>
                <h4>1. Kiến thức</h4><Block text={n.obj_knowledge} />
                <h4>2. Năng lực</h4><Block text={n.obj_competence} />
                <h4>3. Phẩm chất</h4><Block text={n.obj_quality} />
            </section>
            <section><h3>II. Thiết bị dạy học và học liệu</h3><Block text={n.equipment} /></section>
            <section><h3>III. Tiến trình dạy học</h3>
                {n.activities.length === 0 && <p className="gn-pv-empty">Chưa có hoạt động nào</p>}
                {n.activities.map((a, i) => (
                    <div className="gn-pv-act" key={i}>
                        <h4>{i + 1}. {a.title} <span>{a.minutes} phút</span></h4>
                        {a.goal && <p><b>Mục tiêu:</b> {a.goal}</p>}
                        {a.content && <p><b>Nội dung:</b> {a.content}</p>}
                        {a.method && <p><b>Phương pháp, kỹ thuật:</b> {a.method}</p>}
                        <div className="gn-pv-cols">
                            <div><b>Giáo viên</b><Block text={a.teacher_action} /></div>
                            <div><b>Học sinh</b><Block text={a.student_action} /></div>
                            <div><b>Sản phẩm</b><Block text={a.product} /></div>
                        </div>
                    </div>
                ))}
            </section>
            <section><h3>IV. Kiểm tra, đánh giá</h3><Block text={n.assessment} /></section>
            <section><h3>V. Hướng dẫn về nhà</h3><Block text={n.homework} /></section>
            {n.reflection && <section><h3>VI. Rút kinh nghiệm</h3><Block text={n.reflection} /></section>}
        </article>
    );
}