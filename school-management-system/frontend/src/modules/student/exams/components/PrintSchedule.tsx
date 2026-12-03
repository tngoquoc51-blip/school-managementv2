'use client';

import s from '../hs.module.css';
import { fmtDate } from '../format';
import type { FlatItem, Overview } from '../types';
import { PRINT_CSS } from './printCss';

/** Bản in lịch thi (ẩn trên màn hình, chỉ hiện khi in). */
export default function PrintSchedule({ ov, items }: { ov: Overview; items: FlatItem[] }) {
    return (
        <>
            <style>{PRINT_CSS}</style>
            <div className={`${s.paper} ${s.printOnly} hs-print-area`}>
                <div className={s.pHead}><div><b>{ov.school_name}</b></div><div><b>LỊCH THI CÁ NHÂN</b><i>Năm học {ov.year?.year_label}</i></div></div>
                <p className={s.pSub}>{ov.student.full_name} · Mã {ov.student.code} · Lớp {ov.year?.class_name}</p>
                <table className={s.pTable}>
                    <thead><tr><th>STT</th><th>Môn thi</th><th>Ngày thi</th><th>Giờ thi</th><th>Phòng</th><th>SBD</th><th>Kỳ thi</th></tr></thead>
                    <tbody>
                    {items.map((i, n) => (
                        <tr key={i.id}><td>{n + 1}</td><td><b>{i.subject}</b></td><td>{i.weekday}, {fmtDate(i.date)}</td><td>{i.start} – {i.end}</td><td>{i.room ? i.room.code : '—'}</td><td>{i.sbd || '—'}</td><td>{i.period_name}</td></tr>
                    ))}
                    </tbody>
                </table>
                <div className={s.pNote}><b>Lưu ý:</b> Có mặt trước giờ thi 15 phút, mang thẻ học sinh. Lịch có thể điều chỉnh — theo dõi thông báo của nhà trường.</div>
            </div>
        </>
    );
}