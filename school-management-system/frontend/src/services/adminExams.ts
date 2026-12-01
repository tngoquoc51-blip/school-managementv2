import api from '@/services/api';
import { cfg } from '@/services/adminProfile';

const B = '/admin/exams';
/** Backend trả { success, message, data } — lấy thẳng phần data. */
const u = (p: Promise<any>): Promise<any> =>
    p.then((r) => (r && r.data && typeof r.data === 'object' && 'data' in r.data ? r.data.data : r?.data ?? r));

export const adminExams = {
    meta: (year?: number) => u(api.get(`${B}/meta`, { ...cfg(), params: { year } })),
    overview: (year?: number) => u(api.get(`${B}/overview`, { ...cfg(), params: { year } })),
    activity: (limit = 60) => u(api.get(`${B}/activity`, { ...cfg(), params: { limit } })),
    calendar: (params: { from: string; to: string; grade?: number; class_id?: number }) => u(api.get(`${B}/calendar`, { ...cfg(), params })),
    tests: (params: Record<string, any>) => u(api.get(`${B}/tests`, { ...cfg(), params })),

    periods: (year?: number) => u(api.get(`${B}/periods`, { ...cfg(), params: { year } })),
    createPeriod: (body: any) => u(api.post(`${B}/periods`, body, cfg())),
    updatePeriod: (id: number, body: any) => u(api.put(`${B}/periods/${id}`, body, cfg())),
    deletePeriod: (id: number) => u(api.delete(`${B}/periods/${id}`, cfg())),
    setStatus: (id: number, status: string, note?: string) => u(api.post(`${B}/periods/${id}/status`, { status, note }, cfg())),
    notify: (id: number, message?: string) => u(api.post(`${B}/periods/${id}/notify`, { message }, cfg())),

    schedule: (periodId: number) => u(api.get(`${B}/periods/${periodId}/schedule`, cfg())),
    saveSchedule: (periodId: number, body: any) => u(api.post(`${B}/periods/${periodId}/schedule`, body, cfg())),
    deleteSchedule: (id: number) => u(api.delete(`${B}/schedule/${id}`, cfg())),
    copySchedule: (periodId: number, body: { from_period_id: number; shift_days: number }) => u(api.post(`${B}/periods/${periodId}/schedule/copy`, body, cfg())),
    exportPeriod: (periodId: number) => u(api.get(`${B}/periods/${periodId}/export`, cfg())),
    conflicts: (periodId: number) => u(api.get(`${B}/periods/${periodId}/conflicts`, cfg())),

    assignments: (scheduleId: number) => u(api.get(`${B}/schedule/${scheduleId}/assignments`, cfg())),
    saveAssignment: (scheduleId: number, classId: number, body: any) => u(api.put(`${B}/schedule/${scheduleId}/assignments/${classId}`, body, cfg())),
    clearAssignment: (scheduleId: number, classId: number) => u(api.delete(`${B}/schedule/${scheduleId}/assignments/${classId}`, cfg())),
    autoAssign: (periodId: number, body: { schedule_id?: number | null; overwrite?: boolean }) => u(api.post(`${B}/periods/${periodId}/assignments/auto`, body, cfg())),
};