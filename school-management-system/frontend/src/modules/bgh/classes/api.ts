import api from '@/services/api';
import type { ClassList, ClassRow, Meta, Note, Overview, Paged, Profile, StudentRow, Teacher, TransferRow, LogRow, Settings } from './types';

const B = '/bgh/classes';
const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false));
const get = async <T,>(url: string, params?: Record<string, unknown>): Promise<T> => (await api.get(B + url, { params: params ? clean(params) : undefined })).data.data;
const send = async <T,>(method: 'post' | 'put' | 'delete' | 'patch', url: string, body?: object): Promise<T> => (await api.request({ method, url: B + url, data: body })).data.data;

export function errMsg(e: any): string {
    const d = e?.response?.data;
    if (e?.response?.status === 403) return d?.message || 'Chức năng này chỉ dành cho Ban Giám hiệu.';
    if (e?.response?.status === 401) return 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.';
    return d?.message || e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
}

type Scope = { year_id?: number; semester?: number; days?: number };

export const cApi = {
    meta: () => get<Meta>('/meta'),
    pulse: (year_id?: number) => get<{ year_id: number; stamp: string; at: string }>('/pulse', { year_id }),
    overview: (s: Scope) => get<Overview>('/overview', s),
    classes: (s: Scope & Record<string, unknown>) => get<ClassList>('/', s),
    profile: (id: number, s: Scope) => get<Profile>(`/${id}`, s),
    students: (id: number, s: Scope & { q?: string }) => get<{ data: StudentRow[]; total: number }>(`/${id}/students`, s),
    teachers: (year_id?: number) => get<{ year_id: number; data: Teacher[]; total: number }>('/teachers', { year_id }),
    transfers: (f: Record<string, unknown>) => get<Paged<TransferRow>>('/transfers', f),
    notes: (f: Record<string, unknown>) => get<Paged<Note>>('/notes', f),
    logs: (f: Record<string, unknown>) => get<Paged<LogRow>>('/logs', f),

    createClass: (b: Record<string, unknown>) => send<{ id: number; name: string; subjects_to_assign: number }>('post', '/', b),
    updateClass: (id: number, b: Record<string, unknown>) => send<{ id: number }>('put', `/${id}`, b),
    setStatus: (id: number, status: 'active' | 'closed') => send('post', `/${id}/status`, { status }),
    deleteClass: (id: number) => send('delete', `/${id}`),
    setHomeroom: (id: number, teacher_id: number | null, swap = false) => send<{ id: number; swapped_with: string | null }>('post', `/${id}/homeroom`, { teacher_id, swap }),
    setSubjectTeacher: (id: number, subjectId: number, teacher_id: number | null, force = false) => send('put', `/${id}/subjects/${subjectId}`, { teacher_id, force }),
    transfer: (b: Record<string, unknown>) => send<{ batch: string; moved: number; errors: string[]; size_after: number; capacity: number }>('post', '/transfer', b),

    addNote: (id: number, b: Record<string, unknown>) => send<{ id: number }>('post', `/${id}/notes`, b),
    noteStatus: (id: number, status: 'open' | 'done') => send('post', `/notes/${id}/status`, { status }),
    deleteNote: (id: number) => send('delete', `/notes/${id}`),
    setFlag: (id: number, b: Record<string, unknown>) => send('put', `/${id}/flag`, b),
    clearFlag: (id: number) => send('delete', `/${id}/flag`),
    saveSettings: (b: Partial<Settings>) => send<Settings>('put', '/settings', b),

    exportCsv: async (what: 'classes' | 'students', s: Scope, class_id?: number) => {
        const res = await api.get(B + '/export', { params: clean({ what, class_id, ...s }), responseType: 'blob' });
        const href = URL.createObjectURL(res.data);
        const a = document.createElement('a'); a.href = href; a.download = `lop-hoc-${what}.csv`; a.click(); URL.revokeObjectURL(href);
    },
};
export type { ClassRow };