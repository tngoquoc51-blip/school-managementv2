import { api } from './http';
import type { ActionItem, Conflicts, Detail, Meeting, ListMeta, Options, Stats } from './types';

type Q = Record<string, string | number | boolean | null | undefined>;
const post = (p: string, body?: unknown) => api(p, { method: 'POST', body });
const put = (p: string, body?: unknown) => api(p, { method: 'PUT', body });
const del = (p: string) => api(p, { method: 'DELETE' });

export const mt = {
    options: () => api<Options>('options').then((r) => r.data),
    stats: () => api<Stats>('stats').then((r) => r.data),
    list: async (q: Q) => {
        const r = await api<Meeting[]>('', { query: q });
        return { rows: r.data ?? [], meta: r.meta as ListMeta };
    },
    show: (id: number) => api<Detail>(`${id}`).then((r) => r.data),
    create: (body: Record<string, unknown>) => api<{ id: number; ids: number[]; created: number }>('', { method: 'POST', body }),
    update: (id: number, body: Record<string, unknown>) => put(`${id}`, body),
    remove: (id: number) => del(`${id}`),
    duplicate: (id: number, starts_at: string) => post(`${id}/duplicate`, { starts_at }),
    transition: (id: number, to: string, note?: string) => post(`${id}/transition`, { to, note }),
    reschedule: (id: number, body: Record<string, unknown>) => post(`${id}/reschedule`, body),
    notify: (id: number, message?: string) => post(`${id}/notify`, { message }),
    note: (id: number, body: string) => post(`${id}/notes`, { body }),
    conflicts: (body: Record<string, unknown>) => api<Conflicts>('conflicts', { method: 'POST', body }).then((r) => r.data),
    addAttendee: (id: number, body: Record<string, unknown>) => post(`${id}/attendees`, body),
    updateAttendee: (aid: number, body: Record<string, unknown>) => put(`attendees/${aid}`, body),
    deleteAttendee: (aid: number) => del(`attendees/${aid}`),
    attendance: (id: number, body: Record<string, unknown>) => post(`${id}/attendance`, body),
    addAgenda: (id: number, body: Record<string, unknown>) => post(`${id}/agenda`, body),
    updateAgenda: (aid: number, body: Record<string, unknown>) => put(`agenda/${aid}`, body),
    deleteAgenda: (aid: number) => del(`agenda/${aid}`),
    saveMinutes: (id: number, body: Record<string, unknown>) => put(`${id}/minutes`, body),
    actions: (q: Q) => api<ActionItem[]>('actions', { query: q }).then((r) => r.data ?? []),
    addAction: (id: number, body: Record<string, unknown>) => post(`${id}/actions`, body),
    updateAction: (aid: number, body: Record<string, unknown>) => put(`actions/${aid}`, body),
    deleteAction: (aid: number) => del(`actions/${aid}`),
};