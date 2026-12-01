import { api, qs } from '../../_lib/api';

/* ---------- kiểu dữ liệu ---------- */
export interface ClassInfo { id: number; name: string; grade: number; room: string | null; capacity: number; homeroom: string | null; placed: number; required: number; slots: number }
export interface TeacherInfo { id: number; code: string; name: string; subject: string | null; color: string | null; load: number }
export interface SubjectInfo { id: number; name: string; color: string | null; per_week: number }
export interface PeriodInfo { period: number; start: string; end: string }
export interface Settings { locked: boolean; max_teacher_periods: number; max_same_day: number; lock_note: string }
export interface Meta {
    year: { id: number; label: string }; classes: ClassInfo[]; teachers: TeacherInfo[]; subjects: SubjectInfo[]; periods: PeriodInfo[];
    weekdays: { weekday: number; label: string }[]; settings: Settings;
    totals: { cells: number; capacity: number; classes: number; teachers_active: number }; pending_requests: number; pending_publish: number;
}
export interface Cell {
    id: number; class_id: number; weekday: number; period: number; cs_id: number; class_name: string; grade: number;
    subject_id: number; subject: string; color: string | null; teacher_id: number; teacher: string; conflict: boolean; conflict_with: string | null;
}
export interface SubjectRow { cs_id: number; subject_id: number; subject: string; color: string | null; required: number; teacher_id: number; teacher: string; placed: number }
export interface ViewData {
    mode: 'class' | 'teacher'; id: number; title: string; subtitle: string | null; cells: Cell[];
    summary: { placed?: number; required?: number; slots?: number; subjects?: SubjectRow[]; room?: string | null; total?: number; per_day?: Record<string, number>; classes?: Record<string, number>; limit?: number };
}
export interface Option extends SubjectRow { remaining: number; busy_with: string | null; available: boolean; same_day: number; warn_same_day: boolean; is_current: boolean }
export interface Issue { severity: 'error' | 'warn' | 'info'; type: string; message: string; class_id?: number; weekday?: number; period?: number; teacher_id?: number }
export interface CheckData { issues: Issue[]; counts: { error: number; warn: number; info: number }; score: number; checked_at: string }
export interface PlanItem { weekday: number; period: number; cs_id: number; subject: string; teacher: string; teacher_id: number; color: string | null }
export interface AutoData { applied: boolean; plan: PlanItem[]; unplaced: { subject: string; teacher: string; missing: number }[]; free_left: number }
export interface SchoolData { weekday: number; label: string; periods: PeriodInfo[]; rows: { class_id: number; class: string; grade: number; cells: Cell[] }[] }
export interface FreeRow { id: number; code: string; name: string; subject: string | null; color: string | null; load: number; free: boolean; busy_with: string | null }
export interface ReqRow { id: number; kind: string; att_date: string; period: number; to_date: string | null; to_period: number | null; to_room: string | null; reason: string; status: string; review_note: string | null; reviewed_at: string | null; created_at: string; teacher: string; class_name: string | null; subject: string | null }
export interface AuditRow { id: number; staff_name: string; action: string; class_name: string | null; weekday: number | null; period: number | null; old_label: string | null; new_label: string | null; notified: number; note: string | null; created_at: string }

export const WD: Record<number, string> = { 2: 'Thứ hai', 3: 'Thứ ba', 4: 'Thứ tư', 5: 'Thứ năm', 6: 'Thứ sáu', 7: 'Thứ bảy' };

/* ---------- gọi API (/api/gv/ttm/...) ---------- */
export const T = {
    meta: () => api<Meta>('ttm/meta'),
    view: (mode: 'class' | 'teacher', id: number) => api<ViewData>(`ttm/view${qs({ mode, id })}`),
    school: (weekday: number) => api<SchoolData>(`ttm/school${qs({ weekday })}`),
    all: () => api<{ year: string; cells: Cell[]; periods: PeriodInfo[] }>('ttm/all'),
    options: (class_id: number, weekday: number, period: number) => api<{ current_cs_id: number | null; options: Option[] }>(`ttm/options${qs({ class_id, weekday, period })}`),
    setCell: (class_id: number, weekday: number, period: number, class_subject_id: number | null) => api<{ changed: boolean; warnings: string[] }>('ttm/cell', { method: 'PUT', body: { class_id, weekday, period, class_subject_id } }),
    move: (class_id: number, fw: number, fp: number, tw: number, tp: number, swap: boolean) => api<{ changed: boolean }>('ttm/move', { method: 'POST', body: { class_id, from_weekday: fw, from_period: fp, to_weekday: tw, to_period: tp, swap } }),
    free: (weekday: number, period: number, subject_id?: number) => api<{ rows: FreeRow[]; free_count: number }>(`ttm/free${qs({ weekday, period, subject_id })}`),
    check: () => api<CheckData>('ttm/check'),
    autofill: (class_id: number, apply: boolean) => api<AutoData>('ttm/autofill', { method: 'POST', body: { class_id, apply } }),
    requests: (status: string) => api<{ rows: ReqRow[]; counts: Record<string, number> }>(`ttm/requests${qs({ status })}`),
    review: (id: number, decision: 'approve' | 'reject', note?: string) => api(`ttm/requests/${id}/review`, { method: 'POST', body: { decision, note } }),
    audit: (page: number) => api<{ rows: AuditRow[]; total: number; pending_publish: number }>(`ttm/audit${qs({ page })}`),
    publish: () => api<{ teachers: number; changes: number }>('ttm/publish', { method: 'POST', body: {} }),
    saveSettings: (d: Partial<Settings>) => api<Settings>('ttm/settings', { method: 'PUT', body: d }),
};

/* ---------- màu môn học ---------- */
const HUES: Record<string, number> = { blue: 215, indigo: 238, violet: 265, purple: 280, pink: 325, rose: 345, red: 3, orange: 24, amber: 38, yellow: 50, lime: 85, green: 145, emerald: 160, teal: 176, cyan: 188, sky: 200, slate: 215, gray: 215, stone: 30 };
export function hueOf(color: string | null | undefined, name = ''): number {
    if (color && HUES[color.toLowerCase()] !== undefined) return HUES[color.toLowerCase()];
    let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return h;
}
export const cellStyle = (color: string | null | undefined, name = ''): React.CSSProperties => ({ ['--h' as string]: hueOf(color, name) });

export const ACTION_TEXT: Record<string, string> = {
    set: 'xếp tiết', clear: 'bỏ tiết', move: 'chuyển tiết', swap: 'hoán đổi tiết', autofill: 'xếp tự động', lock: 'khóa thời khóa biểu', unlock: 'mở khóa thời khóa biểu', publish: 'công bố thay đổi', review: 'xử lý yêu cầu',
};