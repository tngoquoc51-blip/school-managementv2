/**
 * API Trang chủ Cổng Học sinh (Modules/StudentDash) → /api/v1/hs/home/...
 * Dùng token học sinh giống các trang khác của cổng (hs_token).
 * Cũng gọi lại 2 API có sẵn: gửi đơn xin nghỉ (/hs/attendance/leaves) và đánh dấu đã đọc thông báo (/public/notices/{id}/read).
 */
import { getStudentToken } from '@/hooks/useCurrentStudent';

const RAW = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const ROOT = RAW.replace(/\/v1$/, '');   // .../api
const V1 = `${ROOT}/v1`;                  // .../api/v1

export class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) { super(message); this.status = status; }
}

async function call<T = any>(method: string, url: string, body?: unknown): Promise<T> {
    const token = getStudentToken();
    let res: Response;
    try {
        res = await fetch(url, { method, headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
        throw new ApiError('Không kết nối được máy chủ. Em hãy kiểm tra mạng rồi thử lại.', 0);
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
        if (res.status === 401 && typeof window !== 'undefined') setTimeout(() => (window.location.href = '/login/student'), 1500);
        const first = j?.errors ? (Object.values(j.errors)[0] as string[])?.[0] : undefined;
        throw new ApiError(first || j?.message || `Lỗi ${res.status}`, res.status);
    }
    return j as T;
}

const H = `${V1}/hs/home`;
export const sd = {
    dashboard: () => call(`GET`, `${H}/dashboard`).then((r) => r.data),
    subject: (id: number) => call('GET', `${H}/subjects/${id}`).then((r) => r.data),
    subjects: () => call('GET', `${H}/subjects`).then((r) => r.data as { id: number; name: string }[]),
    saveGoal: (b: { subject_id: number; semester: number; target: number; note?: string }) => call('POST', `${H}/goals`, b),
    deleteGoal: (id: number) => call('DELETE', `${H}/goals/${id}`),
    todos: (status = 'open') => call('GET', `${H}/todos?status=${status}`),
    addTodo: (b: any) => call('POST', `${H}/todos`, b),
    updateTodo: (id: number, b: any) => call('PUT', `${H}/todos/${id}`, b),
    doneTodo: (id: number) => call('POST', `${H}/todos/${id}/done`, {}),
    reopenTodo: (id: number) => call('POST', `${H}/todos/${id}/reopen`, {}),
    deleteTodo: (id: number) => call('DELETE', `${H}/todos/${id}`),
    addStudy: (b: { minutes: number; studied_on: string; subject_id?: number | null; note?: string }) => call('POST', `${H}/study`, b),
    deleteStudy: (id: number) => call('DELETE', `${H}/study/${id}`),
    // API có sẵn của hệ thống
    sendLeave: (b: { leave_type: string; from_date: string; to_date: string; reason: string }) => call('POST', `${V1}/hs/attendance/leaves`, b),
    readNotice: (id: number, code: string) => call('POST', `${ROOT}/public/notices/${id}/read`, { audience: 'student', key: code }),
};