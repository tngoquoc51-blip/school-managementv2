import api from '@/services/api';
import type {
    AlertRow, AttStatus, CaseInput, CaseRow, DayResponse, LeavesResponse, LogRow, MonthResponse,
    Overview, Settings, StudentDetail, StudentsResponse, Summary,
} from './types';

/** Thư mục API của module: /api/v1/teacher/homeroom/att/... */
const B = '/teacher/homeroom/att';
const body = <T,>(p: Promise<any>): Promise<T> => p.then((r) => r.data as T);

/** Đưa lỗi của axios về một câu tiếng Việt dễ hiểu */
export function errText(e: any): string {
    if (e && !e.response && e.request) return 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng rồi thử lại.';
    const st: number | undefined = e?.response?.status;
    const er = e?.response?.data?.errors;
    const first = er ? (Object.values(er)[0] as string[] | undefined)?.[0] : undefined;
    const msg: string | undefined = first || e?.response?.data?.message;
    if (st === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    if (st === 423) return msg || 'Ngày này đã chốt sổ.';
    if (st === 429) return 'Bạn thao tác quá nhanh. Vui lòng chờ một lát rồi thử lại.';
    return msg || e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
}
export const errStatus = (e: any): number | undefined => e?.response?.status;

export interface MarkItem { student_id: number; status: AttStatus | null; note?: string | null }
export interface ContactInput {
    student_id: number; contact_with: string; channel: string; outcome: string; content?: string; follow_up_date?: string | null;
}

export const attApi = {
    overview: (date: string) => body<Overview>(api.get(`${B}/overview`, { params: { date } })),
    day: (date: string) => body<DayResponse>(api.get(`${B}/day`, { params: { date } })),
    mark: (date: string, items: MarkItem[]) => body<{ message: string; summary: Summary }>(api.post(`${B}/mark`, { date, items })),
    markAll: (date: string, status: AttStatus, only_unmarked = true) =>
        body<{ message: string; summary: Summary }>(api.post(`${B}/mark-all`, { date, status, only_unmarked })),
    lock: (date: string, note?: string) => body<{ message: string; summary: Summary }>(api.post(`${B}/lock`, { date, note })),
    reopen: (date: string, reason: string) => body<{ message: string }>(api.post(`${B}/reopen`, { date, reason })),

    month: (month: string) => body<MonthResponse>(api.get(`${B}/month`, { params: { month } })),
    students: () => body<StudentsResponse>(api.get(`${B}/students`)),
    student: (id: number) => body<StudentDetail>(api.get(`${B}/students/${id}`)),

    leaves: (status?: string) => body<LeavesResponse>(api.get(`${B}/leaves`, { params: status ? { status } : {} })),
    /** Duyệt / từ chối đơn: dùng API có sẵn của cổng chủ nhiệm */
    reviewLeave: (id: number, decision: 'approve' | 'reject', note?: string) =>
        body<{ message: string }>(api.post(`/teacher/homeroom/leaves/${id}/review`, { decision, note })),
    applyLeave: (id: number) => body<{ message: string; updated: number }>(api.post(`${B}/leaves/${id}/apply`)),

    alerts: () => body<{ count: number; data: AlertRow[] }>(api.get(`${B}/alerts`)),

    cases: (status?: string) => body<{ data: CaseRow[] }>(api.get(`${B}/cases`, { params: status ? { status } : {} })),
    caseCreate: (d: CaseInput) => body<{ message: string; id: number }>(api.post(`${B}/cases`, d)),
    caseUpdate: (id: number, d: Partial<CaseInput> & { status?: string; resolved_note?: string }) =>
        body<{ message: string }>(api.put(`${B}/cases/${id}`, d)),
    caseDelete: (id: number) => body<{ message: string }>(api.delete(`${B}/cases/${id}`)),

    notify: (d: ContactInput) => body<{ message: string; id: number }>(api.post(`${B}/notify`, d)),

    settings: () => body<{ settings: Settings }>(api.get(`${B}/settings`)),
    saveSettings: (d: Settings) => body<{ message: string; settings: Settings }>(api.put(`${B}/settings`, d)),
    logs: () => body<{ data: LogRow[] }>(api.get(`${B}/logs`)),

    /** Tải CSV (axios cần lấy blob để kèm token) */
    exportCsv: async (from: string, to: string) => {
        const r = await api.get(`${B}/export`, { params: { from, to }, responseType: 'blob' });
        const url = URL.createObjectURL(r.data as any);
        const a = document.createElement('a');
        a.href = url;
        a.download = `diem-danh_${from}_${to}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    },
};