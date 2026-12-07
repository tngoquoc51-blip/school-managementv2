import { adm } from '@/app/teacher/lesson-log/_lib/http';
import type {
    AuditRow, Context, Exam, Lesson, Note, Stats, TeacherRow, TtRequest, WeekData,
} from './types';

/**
 * Dùng lại bộ gọi API `adm` của trang Sổ đầu bài (địa chỉ API, tiền tố /gv/teacher,
 * dò token, thông báo lỗi tiếng Việt đều lấy từ đó) nên không cần cấu hình lại.
 * Địa chỉ cuối cùng: {API}/gv/teacher/homeroom-schedule/...
 */
const P = 'homeroom-schedule';
type Q = Record<string, string | number | boolean | null | undefined>;
type Body = Record<string, unknown>;

export const scheduleApi = {
    context: () => adm<Context>(`${P}/context`).then((r) => r.data),
    week: (classId: number, date?: string) => adm<WeekData>(`${P}/week`, { query: { class_id: classId, date } }).then((r) => r.data),
    lesson: (classId: number, date: string, period: number) => adm<Lesson>(`${P}/lesson`, { query: { class_id: classId, date, period } }).then((r) => r.data),
    teachers: (classId: number) => adm<TeacherRow[]>(`${P}/teachers`, { query: { class_id: classId } }).then((r) => r.data),
    stats: (classId: number) => adm<Stats>(`${P}/stats`, { query: { class_id: classId } }).then((r) => r.data),
    exams: (classId: number) => adm<Exam[]>(`${P}/exams`, { query: { class_id: classId } }).then((r) => r.data),
    audit: (classId: number) => adm<AuditRow[]>(`${P}/audit`, { query: { class_id: classId } }).then((r) => r.data),
    requests: (classId: number, status?: string) => adm<TtRequest[]>(`${P}/requests`, { query: { class_id: classId, status } as Q }).then((r) => r.data),
    createRequest: (body: Body) => adm<{ id: number }>(`${P}/requests`, { method: 'POST', body }).then((r) => r.data),
    cancelRequest: (id: number) => adm(`${P}/requests/${id}/cancel`, { method: 'POST' }).then(() => null),
    notes: (classId: number) => adm<Note[]>(`${P}/notes`, { query: { class_id: classId } }).then((r) => r.data),
    createNote: (body: Body) => adm<{ id: number }>(`${P}/notes`, { method: 'POST', body }).then((r) => r.data),
    updateNote: (id: number, body: Body) => adm(`${P}/notes/${id}`, { method: 'PUT', body }).then(() => null),
    deleteNote: (id: number) => adm(`${P}/notes/${id}`, { method: 'DELETE' }).then(() => null),
    notify: (body: Body) => adm<{ id: number; recipients: number }>(`${P}/notify`, { method: 'POST', body }).then((r) => r.data),
};