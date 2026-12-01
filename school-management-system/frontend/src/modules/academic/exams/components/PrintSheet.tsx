'use client';

import { useEffect } from 'react';
import s from '../ex.module.css';
import { DUTY, dmy, wdShort } from '../format';
import type { PrintData, PrintDuty, PrintRooms, PrintSchedule, PrintTickets, Sched } from '../types';
import { Icon } from '../ui';

const PRINT_CSS = '@media print { body * { visibility: hidden !important; } .ex-print-area, .ex-print-area * { visibility: visible !important; } @page { size: A4; margin: 0; } }';
const TITLES: Record<string, string> = { schedule: 'LỊCH THI', rooms: 'DANH SÁCH PHÒNG THI', tickets: 'PHIẾU BÁO DANH', duty: 'LỊCH COI THI CỦA GIÁO VIÊN' };

function Head({ d, school, sub }: { d: PrintData; school: string; sub?: string }) {
    return (
        <div className={s.shHead}>
            <div><b>{school}</b><span>Tổ Giáo vụ</span></div>
            <div className={s.shTitle}><h2>{sub ?? TITLES[d.type]}</h2><p>{d.period.name.toUpperCase()}</p><p>Năm học {d.period.year} · Học kỳ {d.period.semester} · {dmy(d.period.start_date)} – {dmy(d.period.end_date)}</p></div>
        </div>
    );
}
const SchedTable = ({ items }: { items: Sched[] }) => (
    <table className={s.shTable}><thead><tr><th>Thứ</th><th>Ngày</th><th>Môn thi</th><th>Giờ bắt đầu</th><th>Thời gian</th><th>Hình thức</th></tr></thead><tbody>
    {items.map((r) => <tr key={r.id}><td>{r.weekday}</td><td>{dmy(r.date)}</td><td><b>{r.subject}</b></td><td>{r.start}</td><td>{r.duration} phút</td><td>{r.format}</td></tr>)}
    </tbody></table>
);
const Signs = ({ left, right }: { left: string; right: string }) => <div className={s.shSigns}><div><b>{left}</b><small>(Ký, ghi rõ họ tên)</small></div><div><b>{right}</b><small>(Ký, ghi rõ họ tên)</small></div></div>;

export default function PrintSheet({ data, school, onClose }: { data: PrintData; school: string; onClose: () => void }) {
    useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
    return (
        <div className={s.printSheet} role="dialog" aria-modal="true" aria-label="Xem trước bản in">
            {/* Quy tắc in toàn cục: chỉ hiện vùng bản in, ẩn phần còn lại của trang (CSS Modules không cho chọn body) */}
            <style>{PRINT_CSS}</style>
            <div className={`${s.printBar} ${s.noPrint}`}>
                <b>Xem trước bản in · {TITLES[data.type]}</b>
                <div className={s.toolRight}><button className={`${s.btn} ${s.primary}`} onClick={() => window.print()}><Icon name="print" size={16} />In / Lưu PDF</button><button className={s.btn} onClick={onClose}><Icon name="x" size={16} />Đóng</button></div>
            </div>
            <div className={`${s.printArea} ex-print-area`}>
                {data.type === 'schedule' && (data as PrintSchedule).sections.map((sec) => (
                    <section key={sec.grade} className={s.shPage}><Head d={data} school={school} sub={`LỊCH THI KHỐI ${sec.grade}`} />{sec.items.length ? <SchedTable items={sec.items} /> : <p>Khối này chưa có lịch thi.</p>}
                        <p className={s.shNote}>Thí sinh có mặt trước giờ thi 15 phút, mang theo phiếu báo danh và dụng cụ làm bài theo quy định.</p><Signs left="NGƯỜI LẬP LỊCH" right="HIỆU TRƯỞNG" /></section>
                ))}
                {data.type === 'rooms' && (data as PrintRooms).rooms.map((r) => (
                    <section key={r.room.id} className={s.shPage}><Head d={data} school={school} sub={`DANH SÁCH PHÒNG THI ${r.room.code} — KHỐI ${r.room.grade}`} />
                        <table className={s.shTable}><thead><tr><th>Ghế</th><th>SBD</th><th>Họ và tên</th><th>Ngày sinh</th><th>Lớp</th><th>Ký tên</th></tr></thead><tbody>
                        {r.items.map((i) => <tr key={i.sbd}><td>{i.seat}</td><td><b>{i.sbd}</b></td><td>{i.full_name}</td><td>{dmy(i.birth_date)}</td><td>{i.class_name}</td><td /></tr>)}
                        </tbody></table><p className={s.shNote}>Tổng số thí sinh: {r.items.length}</p><Signs left="GIÁM THỊ 1" right="GIÁM THỊ 2" /></section>
                ))}
                {data.type === 'tickets' && (
                    <section className={s.shPage}><div className={s.ticketGrid}>
                        {(data as PrintTickets).tickets.map((t) => (
                            <article key={t.sbd} className={s.ticket}>
                                <header><b>{school}</b><span>PHIẾU BÁO DANH</span><small>{data.period.name}</small></header>
                                <div className={s.tkSbd}>SBD <b>{t.sbd}</b></div>
                                <dl><dt>Họ và tên</dt><dd>{t.full_name}</dd><dt>Ngày sinh</dt><dd>{dmy(t.birth_date)}</dd><dt>Lớp</dt><dd>{t.class_name} (khối {t.grade})</dd><dt>Phòng thi</dt><dd>{t.room_code ? `${t.room_code} · ghế ${t.seat_no}` : 'Chưa xếp'}</dd></dl>
                                <table className={s.shTable}><tbody>{((data as PrintTickets).schedule[t.grade] ?? []).map((x) => <tr key={x.id}><td>{wdShort(x.weekday)} {dmy(x.date).slice(0, 5)}</td><td>{x.subject}</td><td>{x.start}</td></tr>)}</tbody></table>
                            </article>
                        ))}
                        {(data as PrintTickets).tickets.length === 0 && <p>Không có thí sinh nào khớp bộ lọc.</p>}
                    </div></section>
                )}
                {data.type === 'duty' && (data as PrintDuty).teachers.map((t) => (
                    <section key={t.id} className={s.shPage}><Head d={data} school={school} sub="LỊCH COI THI" />
                        <p className={s.shWho}>Giáo viên: <b>{t.full_name}</b> ({t.code})</p>
                        <table className={s.shTable}><thead><tr><th>Thứ</th><th>Ngày</th><th>Giờ</th><th>Môn</th><th>Khối</th><th>Phòng</th><th>Nhiệm vụ</th></tr></thead><tbody>
                        {t.items.map((i, k) => <tr key={k}><td>{i.weekday}</td><td>{dmy(i.date)}</td><td>{i.start} – {i.end}</td><td>{i.subject}</td><td>{i.grade}</td><td>{i.room}</td><td>{DUTY[i.duty]}</td></tr>)}
                        </tbody></table><p className={s.shNote}>Giám thị có mặt trước giờ thi 20 phút để nhận đề và danh sách phòng thi.</p><Signs left="GIÁO VIÊN" right="HIỆU TRƯỞNG" /></section>
                ))}
                {data.type === 'duty' && (data as PrintDuty).teachers.length === 0 && <section className={s.shPage}><p>Chưa có phân công giám thị.</p></section>}
                {data.type === 'rooms' && (data as PrintRooms).rooms.length === 0 && <section className={s.shPage}><p>Chưa xếp phòng thi.</p></section>}
            </div>
        </div>
    );
}