'use client';

import s from '../hs.module.css';
import { fmtDate, KIND_LABEL } from '../format';
import type { Ticket } from '../types';
import { PRINT_CSS } from './printCss';

export default function PrintTicket({ t }: { t: Ticket }) {
    const c = t.candidate!;
    const kind = KIND_LABEL[t.period.kind];
    return (
        <>
            <style>{PRINT_CSS}</style>
            <div className={`${s.paper} hs-print-area`}>
                <div className={s.pHead}>
                    <div><b>SỞ GIÁO DỤC VÀ ĐÀO TẠO</b><b>{t.school_name}</b></div>
                    <div><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><i>Độc lập – Tự do – Hạnh phúc</i></div>
                </div>
                <h2 className={s.pTitle}>GIẤY BÁO DỰ THI</h2>
                <p className={s.pSub}>{t.period.name} · {kind} · Năm học {t.period.year_label}</p>
                <div className={s.pWho}>
                    <div><em>Họ và tên</em><b>{t.student.full_name}</b></div>
                    <div><em>Mã học sinh</em><b>{t.student.code}</b></div>
                    <div><em>Ngày sinh</em><b>{fmtDate(t.student.birth_date)}</b></div>
                    <div><em>Lớp</em><b>{t.period.class_name}</b></div>
                    <div><em>Số báo danh</em><b className={s.pSbd}>{c.sbd}</b></div>
                    <div><em>Phòng thi</em><b>{c.room ? `${c.room.code}${c.room.building ? ' – ' + c.room.building : ''}` : 'Chưa xếp'}</b></div>
                </div>
                <table className={s.pTable}>
                    <thead><tr><th>STT</th><th>Môn thi</th><th>Ngày thi</th><th>Giờ thi</th><th>Thời lượng</th><th>Hình thức</th></tr></thead>
                    <tbody>
                    {t.items.map((i, n) => (
                        <tr key={i.id}><td>{n + 1}</td><td><b>{i.subject}</b></td><td>{i.weekday}, {fmtDate(i.date)}</td><td>{i.start} – {i.end}</td><td>{i.duration}′</td><td>{i.format}</td></tr>
                    ))}
                    </tbody>
                </table>
                <div className={s.pNote}>
                    <b>Lưu ý:</b> Có mặt trước giờ thi ít nhất 15 phút · Mang theo thẻ học sinh và giấy báo dự thi · Chỉ mang dụng cụ theo quy định, không mang tài liệu và thiết bị liên lạc vào phòng thi · Lịch thi có thể điều chỉnh, hãy theo dõi thông báo của nhà trường.
                </div>
                <div className={s.pSign}><div><em>Học sinh</em><span>(Ký, ghi rõ họ tên)</span></div><div><em>Giáo vụ nhà trường</em><span>(Ký, đóng dấu)</span></div></div>
            </div>
        </>
    );
}