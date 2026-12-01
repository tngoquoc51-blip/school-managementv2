import api from '@/services/api';
import { cfg } from '@/services/adminProfile';

const B = '/admin/attendance';
/** API điểm danh trả { data, meta?, counts?, summary?, message? } – trả về nguyên body để tab dùng .data / .meta / .counts. */
const g = (p: Promise<any>): Promise<any> => p.then((r) => r.data);

export const adminAttendance = {
    meta: () => g(api.get(`${B}/meta`, cfg())),
    overview: (date: string) => g(api.get(`${B}/overview`, { ...cfg(), params: { date } })),
    heatmap: (to: string, from?: string) => g(api.get(`${B}/heatmap`, { ...cfg(), params: { to, from } })),
    homeroom: (date: string) => g(api.get(`${B}/homeroom`, { ...cfg(), params: { date } })),
    remind: (body: { kind: 'homeroom' | 'teachers'; date: string; message?: string }) => g(api.post(`${B}/remind`, body, cfg())),

    day: (class_id: number, date: string) => g(api.get(`${B}/day`, { ...cfg(), params: { class_id, date } })),
    mark: (body: { class_id: number; date: string; items: { student_id: number; status: string; note?: string }[] }) => g(api.post(`${B}/mark`, body, cfg())),
    dayClear: (body: { class_id: number; date: string }) => g(api.post(`${B}/day/clear`, body, cfg())),
    classes: (from: string, to: string) => g(api.get(`${B}/classes`, { ...cfg(), params: { from, to } })),

    students: (params: Record<string, any>) => g(api.get(`${B}/students`, { ...cfg(), params })),
    student: (id: number, params: Record<string, any>) => g(api.get(`${B}/students/${id}`, { ...cfg(), params })),
    lookup: (q: string) => g(api.get(`${B}/students/lookup`, { ...cfg(), params: { q } })),

    leaves: (params: Record<string, any>) => g(api.get(`${B}/leaves`, { ...cfg(), params })),
    leaveStore: (body: any) => g(api.post(`${B}/leaves`, body, cfg())),
    leaveAction: (id: number, body: { action: string; note?: string }) => g(api.post(`${B}/leaves/${id}/action`, body, cfg())),

    lessons: (date: string) => g(api.get(`${B}/lessons`, { ...cfg(), params: { date } })),
    lessonReopen: (body: any) => g(api.post(`${B}/lessons/reopen`, body, cfg())),

    alerts: (params: Record<string, any>) => g(api.get(`${B}/alerts`, { ...cfg(), params })),
    cases: (status: string) => g(api.get(`${B}/cases`, { ...cfg(), params: { status } })),
    caseStore: (body: any) => g(api.post(`${B}/cases`, body, cfg())),
    caseUpdate: (id: number, body: any) => g(api.put(`${B}/cases/${id}`, body, cfg())),

    report: (params: Record<string, any>) => g(api.get(`${B}/report`, { ...cfg(), params })),
    history: (page = 1) => g(api.get(`${B}/history`, { ...cfg(), params: { page } })),
    settings: () => g(api.get(`${B}/settings`, cfg())),
    saveSettings: (body: any) => g(api.put(`${B}/settings`, body, cfg())),
};