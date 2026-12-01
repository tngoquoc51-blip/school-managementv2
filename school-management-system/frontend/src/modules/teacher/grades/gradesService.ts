import api from '@/services/api';
import type { Homeroom, HistoryRow, Meta, Overview, SaveResult, SaveRow, Sheet, StudentCard, UnlockRequest } from './types';

const BASE = '/gv/teacher/grades';

async function get<T>(url: string, params: Record<string, unknown> = {}): Promise<T> {
    const r = await api.get(`${BASE}/${url}`, { params });
    return r.data.data as T;
}
async function send<T>(method: 'post' | 'put' | 'delete', url: string, body?: unknown): Promise<T> {
    const r = await api.request({ method, url: `${BASE}/${url}`, data: body });
    return r.data.data as T;
}

/** Đọc thông báo lỗi tiếng Việt từ phản hồi của API. */
export function errMsg(e: any): string {
    const d = e?.response?.data;
    if (d?.errors && typeof d.errors === 'object') {
        const first = Object.values(d.errors as Record<string, string[]>)[0];
        if (first?.[0]) return first[0];
    }
    if (d?.message) return d.message;
    if (e?.code === 'ERR_NETWORK') return 'Không kết nối được máy chủ API. Hãy kiểm tra Laragon đang chạy.';
    return e?.message || 'Đã có lỗi xảy ra.';
}
export const errStatus = (e: any): number => e?.response?.status ?? 0;
export const errData = (e: any): any => e?.response?.data ?? {};

export const gradeApi = {
    meta: () => get<Meta>('meta'),
    overview: (semester: number) => get<Overview>('overview', { semester }),
    sheet: (classId: number, subjectId: number, semester: number) => get<Sheet>('sheet', { class_id: classId, subject_id: subjectId, semester }),
    save: (b: { class_id: number; subject_id: number; semester: number; reason?: string; rows: SaveRow[] }) => send<SaveResult>('put', 'sheet', b),
    history: (classId: number, subjectId: number, semester: number, studentId?: number) =>
        get<HistoryRow[]>('history', { class_id: classId, subject_id: subjectId, semester, student_id: studentId }),
    homeroom: (classId: number, semester: number) => get<Homeroom>('homeroom', { class_id: classId, semester }),
    student: (id: number) => get<StudentCard>(`students/${id}`),
    requests: () => get<UnlockRequest[]>('requests'),
    createRequest: (b: { class_id: number; subject_id: number; semester: number; reason: string }) => send<{ id: number }>('post', 'requests', b),
    cancelRequest: (id: number) => send<null>('delete', `requests/${id}`),
};