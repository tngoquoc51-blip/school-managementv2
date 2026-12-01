import api from '@/services/api';
import type { ContactLog, ListQuery, ListResponse, NoteRow, StudentDetail } from './types';

/** Thư mục API của module: /api/v1/teacher/homeroom/class/... */
const B = '/teacher/homeroom/class';

const body = <T,>(p: Promise<any>): Promise<T> => p.then((r) => r.data as T);

/** Đưa lỗi của axios về một câu tiếng Việt dễ hiểu */
export function errText(e: any): string {
    if (e && !e.response && e.request) return 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng rồi thử lại.';
    const st: number | undefined = e?.response?.status;
    const er = e?.response?.data?.errors;
    const first = er ? (Object.values(er)[0] as string[] | undefined)?.[0] : undefined;
    const msg: string | undefined = first || e?.response?.data?.message;
    if (st === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (st === 429) return 'Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.';
    return msg || e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
}

export const errStatus = (e: any): number | undefined => e?.response?.status;

export interface FlagInput { level: string; reason: string }
export interface NoteInput { category: string; content: string; pinned?: boolean }
export interface LogInput {
    contact_with: string;
    channel: string;
    outcome: string;
    topic?: string;
    content?: string;
    follow_up_date?: string | null;
}

export const hrApi = {
    list: (q: ListQuery) => {
        const params: Record<string, string | number> = { page: q.page, per_page: q.per_page, sort: q.sort };
        if (q.q) params.q = q.q;
        if (q.gender) params.gender = q.gender;
        if (q.filter) params.filter = q.filter;
        if (q.rank) params.rank = q.rank;
        return body<ListResponse>(api.get(`${B}/students`, { params }));
    },
    show: (id: number) => body<StudentDetail>(api.get(`${B}/students/${id}`)),

    setFlag: (id: number, d: FlagInput) => body<{ message: string }>(api.post(`${B}/students/${id}/flag`, d)),
    clearFlag: (id: number, note?: string) => body<{ message: string }>(api.delete(`${B}/students/${id}/flag`, { data: { note } })),

    addNote: (id: number, d: NoteInput) => body<{ message: string; note: NoteRow }>(api.post(`${B}/students/${id}/notes`, d)),
    updateNote: (noteId: number, d: Partial<NoteInput>) => body<{ message: string; note: NoteRow }>(api.put(`${B}/notes/${noteId}`, d)),
    deleteNote: (noteId: number) => body<{ message: string }>(api.delete(`${B}/notes/${noteId}`)),

    addLog: (id: number, d: LogInput) => body<{ message: string; log: ContactLog }>(api.post(`${B}/students/${id}/contacts`, d)),
    deleteLog: (logId: number) => body<{ message: string }>(api.delete(`${B}/contacts/${logId}`)),

    /** Duyệt / từ chối đơn xin nghỉ (API có sẵn của cổng chủ nhiệm) */
    reviewLeave: (leaveId: number, decision: 'approve' | 'reject', note?: string) =>
        body<{ message: string }>(api.post(`/teacher/homeroom/leaves/${leaveId}/review`, { decision, note })),
};