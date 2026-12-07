import type { Tone } from './types';

export const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : new Intl.NumberFormat('vi-VN').format(Math.round(n)));
export const score = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toFixed(2).replace('.', ','));
export const pc = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n.toFixed(1).replace('.', ',')}%`);
/** 5.105.054.400 → "5,11 tỷ"; 4.325.000 → "4,3 tr"; còn lại giữ nguyên số. */
export function money(n: number | null | undefined): string {
    if (n === null || n === undefined) return '—';
    const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(2).replace('.', ',') + ' tỷ';
    if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + ' tr';
    return num(n) + ' đ';
}
export const vnd = (n: number | null | undefined) => (n === null || n === undefined ? '—' : num(n) + ' đ');

export function dmy(s?: string | null): string {
    if (!s) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}
export function fmtDT(s?: string | null): string {
    if (!s) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s);
    return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : s;
}

export const HL_COLOR: Record<string, string> = { 'Giỏi': '#0f9d75', 'Khá': '#1473b8', 'Trung bình': '#e8890c', 'Yếu': '#d6403a', 'Kém': '#8e1b16', 'Chưa có điểm': '#9fb0c3' };
export const HK_COLOR: Record<string, string> = { 'Tốt': '#0f9d75', 'Khá': '#1473b8', 'Đạt': '#e8890c', 'Chưa đạt': '#d6403a' };
export const HL_TONE: Record<string, Tone> = { 'Giỏi': 'ok', 'Khá': 'info', 'Trung bình': 'warn', 'Yếu': 'danger', 'Kém': 'danger', 'Chưa có điểm': 'mute' };
export const HK_TONE: Record<string, Tone> = { 'Tốt': 'ok', 'Khá': 'info', 'Đạt': 'warn', 'Chưa đạt': 'danger' };
export const scoreTone = (v: number | null | undefined): Tone => (v === null || v === undefined ? 'mute' : v >= 8 ? 'ok' : v >= 6.5 ? 'info' : v >= 5 ? 'warn' : 'danger');
export const GRADE_COLORS: Record<number, string> = { 10: '#1473b8', 11: '#14b8c4', 12: '#e8890c' };
export const TERM: Record<string, string> = { HK1: 'Học kỳ 1', HK2: 'Học kỳ 2', YEAR: 'Cả năm' };
export const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', ewallet: 'Ví điện tử' };
export const SEM_LABEL: Record<number, string> = { 0: 'Cả năm', 1: 'Học kỳ 1', 2: 'Học kỳ 2' };
export const CAT_TONE: Record<string, Tone> = { hoc_luc: 'danger', hanh_kiem: 'warn', hoc_phi: 'info', khac: 'mute' };
export const ACTION_LABEL: Record<string, string> = {
    'watch.add': 'Thêm theo dõi', 'watch.open': 'Mở lại theo dõi', 'watch.resolved': 'Xử lý xong', 'watch.delete': 'Xoá theo dõi',
    'notify': 'Gửi thông báo GVCN', 'snapshot.add': 'Chốt báo cáo', 'snapshot.delete': 'Xoá báo cáo đã chốt',
};