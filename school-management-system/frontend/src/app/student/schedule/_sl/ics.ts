// Tạo file lịch .ics (Google Calendar / Outlook / Apple Calendar) từ danh sách tiết học.
import type { Slot } from './lib';
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const dt = (date: string, hm: string) => `${date.replace(/-/g, '')}T${hm.replace(':', '')}00`;
export function downloadIcs(name: string, slots: Slot[], className: string) {
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//THPT Ngo Sy Lien//Lich hoc//VI', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc('Lịch học ' + className)}`, 'X-WR-TIMEZONE:Asia/Ho_Chi_Minh'];
    slots.forEach((s) => {
        if (!s.start || !s.end) return;
        L.push('BEGIN:VEVENT', `UID:${s.date}-${s.period}-${s.class_subject_id}@nsl.edu.vn`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
            `DTSTART;TZID=Asia/Ho_Chi_Minh:${dt(s.date, s.start)}`, `DTEND;TZID=Asia/Ho_Chi_Minh:${dt(s.date, s.end)}`, `SUMMARY:${esc(`${s.subject} (Tiết ${s.period})`)}`,
            `LOCATION:${esc(s.room ? 'Phòng ' + s.room : 'THPT Ngô Sỹ Liên')}`, `DESCRIPTION:${esc(`Giáo viên: ${s.teacher || '—'}${s.lesson?.title ? '\nBài: ' + s.lesson.title : ''}`)}`, 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Sắp vào tiết học', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    const blob = new Blob([L.join('\r\n')], { type: 'text/calendar;charset=utf-8' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}