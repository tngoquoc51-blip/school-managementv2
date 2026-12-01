import { errMsg, getToken } from '@/modules/bgh/rewards/rewardsService';
import type { AlertsData, GradebookData, IntegrityData, LogRow, Meta, OverviewData, Paged, Plan, Profile, Sem, SubjectStat } from './types';

export { errMsg, getToken };

/** <NEXT_PUBLIC_API_URL>/gv/academic-track  (Laravel nhận cả /api lẫn /api/v1) */
export function apiBase(): string {
    let b = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api').replace(/\/+$/, '');
    if (!/\/api(\/v1)?$/.test(b)) b += '/api';
    return b + '/gv/academic-track';
}

async function call<T>(method: string, url: string, params?: Record<string, any>, body?: any): Promise<T> {
    const clean = Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''));
    const qs = new URLSearchParams(clean as Record<string, string>).toString();
    let res: Response;
    try {
        res = await fetch(apiBase() + url + (qs ? '?' + qs : ''), {
            method,
            headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(getToken() ? { Authorization: 'Bearer ' + getToken() } : {}) },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    } catch {
        throw { response: { status: 0, data: { message: 'Không kết nối được máy chủ. Hãy kiểm tra Laragon và địa chỉ API.' } } };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw { response: { status: res.status, data } };
    return data as T;
}

const get = <T,>(u: string, p: Record<string, any> = {}) => call<T>('GET', u, p);
const send = <T = { message: string }>(m: string, u: string, b: any = {}) => call<T>(m, u, undefined, b);

export const trackApi = {
    meta: (year_id?: number) => get<Meta>('/meta', { year_id }),
    overview: (class_id: number, semester: Sem) => get<OverviewData>('/overview', { class_id, semester }),
    gradebook: (class_id: number, semester: Sem) => get<GradebookData>('/gradebook', { class_id, semester }),
    subjects: (class_id: number, semester: Sem) => get<{ period: string; data: SubjectStat[] }>('/subjects', { class_id, semester }),
    alerts: (class_id: number, semester: Sem) => get<AlertsData>('/alerts', { class_id, semester }),
    integrity: (class_id: number) => get<IntegrityData>('/integrity', { class_id }),
    logs: (class_id: number, page = 1) => get<Paged<LogRow>>('/logs', { class_id, page }),
    profile: (id: number, year_id?: number) => get<Profile>(`/students/${id}`, { year_id }),
    plans: (class_id: number, status?: string) => get<{ data: Plan[]; counts: Record<string, number> }>('/plans', { class_id, status }),
    saveGoal: (id: number, b: Record<string, any>) => send('PUT', `/students/${id}/goal`, b),
    addNote: (id: number, b: Record<string, any>) => send('POST', `/students/${id}/notes`, b),
    delNote: (id: number) => send('DELETE', `/notes/${id}`),
    addPlan: (id: number, b: Record<string, any>) => send('POST', `/students/${id}/plans`, b),
    updatePlan: (id: number, b: Record<string, any>) => send('PUT', `/plans/${id}`, b),
    delPlan: (id: number) => send('DELETE', `/plans/${id}`),
    award: (id: number, b: Record<string, any>) => send('POST', `/students/${id}/award`, b),
    exportUrl: (class_id: number, semester: Sem) => `${apiBase()}/export?class_id=${class_id}&semester=${semester}`,
    /** Tải CSV có kèm token */
    async download(class_id: number, semester: Sem, name: string) {
        const res = await fetch(this.exportUrl(class_id, semester), { headers: { Authorization: 'Bearer ' + (getToken() || '') } });
        if (!res.ok) throw { response: { status: res.status, data: await res.json().catch(() => ({})) } };
        const a = document.createElement('a');
        a.href = URL.createObjectURL(await res.blob());
        a.download = name;
        a.click();
        URL.revokeObjectURL(a.href);
    },
};