import type { ExamItem, FlatItem, ItemStatus } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
export const fmtDate = (d: string) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');
export const fmtShort = (d: string) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '');
export const WD_SHORT: Record<string, string> = { 'Thứ Hai': 'T2', 'Thứ Ba': 'T3', 'Thứ Tư': 'T4', 'Thứ Năm': 'T5', 'Thứ Sáu': 'T6', 'Thứ Bảy': 'T7', 'Chủ Nhật': 'CN' };
export const wdShort = (w: string) => WD_SHORT[w] || w;
export const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

export const STATUS_LABEL: Record<ItemStatus, string> = { done: 'Đã thi', ongoing: 'Đang thi', today: 'Hôm nay', upcoming: 'Sắp tới' };
export const STATUS_TONE: Record<ItemStatus, 'mute' | 'danger' | 'warn' | 'info'> = { done: 'mute', ongoing: 'danger', today: 'warn', upcoming: 'info' };
export const KIND_LABEL = { gk: 'Giữa kỳ', ck: 'Cuối kỳ', kt: 'Định kỳ' } as const;

/** "Còn 3 ngày", "Ngày mai", "Hôm nay", "Đã qua 2 ngày". */
export function daysText(n: number): string {
    if (n === 0) return 'Hôm nay';
    if (n === 1) return 'Ngày mai';
    if (n > 1) return `Còn ${n} ngày`;
    return `Đã qua ${-n} ngày`;
}

/** Thời gian đếm ngược từ phút còn lại (có thể âm). */
export function countdown(sec: number) {
    const s = Math.max(0, Math.floor(sec));
    return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
export const two = pad;

/** Ngày giờ máy chủ → mốc thời gian (ms) cục bộ, dùng để đếm ngược theo giờ máy chủ. */
export function parseLocal(date: string, time = '00:00'): number {
    const [y, m, d] = date.split('-').map(Number); const [hh, mm] = time.split(':').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0).getTime();
}
export function serverNowMs(now: string): number { return parseLocal(now.slice(0, 10), now.slice(11, 16)) + Number(now.slice(17, 19) || 0) * 1000; }

/* ---------------------------------------------------------------- lịch .ics */
const esc = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const stamp = (date: string, time: string) => date.replace(/-/g, '') + 'T' + time.replace(':', '') + '00';
export function buildIcs(items: (ExamItem | FlatItem)[], calName: string): string {
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cong Hoc sinh//Lich thi//VI', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:' + esc(calName)];
    const created = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    for (const i of items) {
        const where = i.room ? `Phòng ${i.room.code}${i.room.building ? ' - ' + i.room.building : ''}` : '';
        L.push('BEGIN:VEVENT', `UID:exam-${i.id}@school-portal`, 'DTSTAMP:' + created, 'DTSTART:' + stamp(i.date, i.start), 'DTEND:' + stamp(i.date, i.end),
            'SUMMARY:' + esc('Thi ' + i.subject), ...(where ? ['LOCATION:' + esc(where)] : []),
            'DESCRIPTION:' + esc([i.format, i.sbd ? 'SBD ' + i.sbd : '', `${i.duration} phút`, 'Có mặt trước giờ thi 15 phút'].filter(Boolean).join(' · ')),
            'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Sắp thi ' + i.subject), 'TRIGGER:-PT60M', 'END:VALARM', 'END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.join('\r\n');
}
export function download(name: string, mime: string, body: string) {
    const url = URL.createObjectURL(new Blob([body], { type: mime + ';charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}
/** Gợi ý thời gian ôn mỗi ngày theo số ngày còn lại. */
export function studyAdvice(days: number, prepared: boolean): { tone: 'ok' | 'warn' | 'danger' | 'info' | 'mute'; text: string } {
    if (prepared) return { tone: 'ok', text: 'Đã ôn xong — giữ sức khỏe, xem lại phần trọng tâm.' };
    if (days <= 0) return { tone: 'danger', text: 'Thi hôm nay — xem lại công thức, kiến thức dễ nhầm.' };
    if (days === 1) return { tone: 'danger', text: 'Ngày mai thi — làm lại 1 đề, ngủ đủ giấc.' };
    if (days <= 3) return { tone: 'warn', text: `Còn ${days} ngày — ôn 90–120 phút/ngày, tập trung bài sai.` };
    if (days <= 7) return { tone: 'info', text: `Còn ${days} ngày — ôn 60–90 phút/ngày theo từng chuyên đề.` };
    return { tone: 'mute', text: `Còn ${days} ngày — lập kế hoạch, ôn 45–60 phút/ngày.` };
}