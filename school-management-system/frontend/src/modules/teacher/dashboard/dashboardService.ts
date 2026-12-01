import api from '@/services/api';
import { cfg } from '@/services/teacherAttendance';

const d = (p: Promise<any>): Promise<any> =>
    p.then((r) => (r && typeof r === 'object' && 'status' in r && 'data' in r ? r.data : r)).then((b) => (b && b.data !== undefined ? b.data : b));
const B = '/gv/teacher/dash';

export const dashboardService = {
    summary: () => d(api.get(`${B}/summary`, cfg())),
    classDetail: (id: number) => d(api.get(`${B}/class/${id}`, cfg())),
    todos: () => d(api.get(`${B}/todos`, cfg())),
    addTodo: (body: { title: string; due_date?: string | null; priority?: string }) => d(api.post(`${B}/todos`, body, cfg())),
    toggleTodo: (id: number) => d(api.post(`${B}/todos/${id}/toggle`, {}, cfg())),
    deleteTodo: (id: number) => d(api.delete(`${B}/todos/${id}`, cfg())),
    readNotice: (id: number) => d(api.post(`${B}/notices/${id}/read`, {}, cfg())),
    // duyệt đơn xin nghỉ của lớp chủ nhiệm (API có sẵn)
    reviewLeave: (id: number, decision: 'approve' | 'reject', note?: string) =>
        api.post(`/gv/teacher/homeroom/leaves/${id}/review`, { decision, note }, cfg()),
};

export const errMsg = (e: any) => e?.response?.data?.message || e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';