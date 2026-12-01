import api from '@/services/api';
import { cfg } from '@/services/adminProfile';

const B = '/admin/timetable';
/** Backend trả { success, message, data } – lấy thẳng phần data. */
const u = (p: Promise<any>): Promise<any> =>
    p.then((r) => (r && r.data && typeof r.data === 'object' && 'data' in r.data ? r.data.data : r?.data ?? r));

export const adminTimetable = {
    meta: () => u(api.get(`${B}/meta`, cfg())),
    overview: () => u(api.get(`${B}/overview`, cfg())),
    check: () => u(api.get(`${B}/check`, cfg())),
    activity: (limit = 60) => u(api.get(`${B}/activity`, { ...cfg(), params: { limit } })),
    exportRows: (params: { class_id?: number; teacher_id?: number }) => u(api.get(`${B}/export`, { ...cfg(), params })),

    classGrid: (id: number) => u(api.get(`${B}/class/${id}`, cfg())),
    saveClass: (id: number, slots: { weekday: number; period: number; class_subject_id: number | null }[]) => u(api.put(`${B}/class/${id}`, { slots }, cfg())),

    teachers: () => u(api.get(`${B}/teachers`, cfg())),
    teacherGrid: (id: number) => u(api.get(`${B}/teacher/${id}`, cfg())),

    generate: (body: { scope: string; class_id?: number; grade?: number; mode: string; dry_run: boolean }) => u(api.post(`${B}/generate`, body, cfg())),

    requests: (status: string) => u(api.get(`${B}/requests`, { ...cfg(), params: { status } })),
    review: (id: number, action: 'approve' | 'reject', note?: string) => u(api.post(`${B}/requests/${id}/review`, { action, note }, cfg())),

    savePeriods: (periods: { start_time: string; end_time: string }[]) => u(api.put(`${B}/periods`, { periods }, cfg())),
    notify: (message?: string) => u(api.post(`${B}/notify`, { message }, cfg())),
};