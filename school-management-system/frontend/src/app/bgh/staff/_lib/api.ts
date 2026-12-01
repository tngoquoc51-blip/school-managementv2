import { api } from './http';
import type { Contract, Dept, EmployeeDetail, Employee, EvalList, Leave, ListMeta, Options, Stats, Substitute, Workload } from './types';

type Q = Record<string, string | number | boolean | null | undefined>;
type B = Record<string, unknown>;
const post = (p: string, body?: unknown) => api(p, { method: 'POST', body });
const put = (p: string, body?: unknown) => api(p, { method: 'PUT', body });
const del = (p: string) => api(p, { method: 'DELETE' });

export const hr = {
    options: () => api<Options>('options').then((r) => r.data),
    stats: () => api<Stats>('stats').then((r) => r.data),
    departments: () => api<Dept[]>('departments').then((r) => r.data ?? []),
    workload: () => api<Workload>('workload').then((r) => r.data),
    sync: () => api<{ created: number; linked: number; total: number }>('sync', { method: 'POST' }),
    list: async (q: Q) => { const r = await api<Employee[]>('employees', { query: q }); return { rows: r.data ?? [], meta: r.meta as ListMeta }; },
    show: (id: number) => api<EmployeeDetail>(`employees/${id}`).then((r) => r.data),
    create: (b: B) => api<{ id: number }>('employees', { method: 'POST', body: b }),
    update: (id: number, b: B) => put(`employees/${id}`, b),
    remove: (id: number) => del(`employees/${id}`),
    status: (id: number, b: B) => post(`employees/${id}/status`, b),
    note: (id: number, body: string) => post(`employees/${id}/notes`, { body }),
    contracts: async (q: Q) => { const r = await api<Contract[]>('contracts', { query: q }); return { rows: r.data ?? [], summary: (r.meta?.summary ?? {}) as Record<string, number> }; },
    addContract: (id: number, b: B) => post(`employees/${id}/contracts`, b),
    renewContract: (cid: number, b: B) => post(`contracts/${cid}/renew`, b),
    terminateContract: (cid: number, b: B) => post(`contracts/${cid}/terminate`, b),
    leaves: async (q: Q) => { const r = await api<Leave[]>('leaves', { query: q }); return { rows: r.data ?? [], summary: (r.meta?.summary ?? {}) as Record<string, number> }; },
    addLeave: (id: number, b: B) => post(`employees/${id}/leaves`, b),
    reviewLeave: (lid: number, b: B) => post(`leaves/${lid}/review`, b),
    cancelLeave: (lid: number) => post(`leaves/${lid}/cancel`),
    substitutes: (lid: number) => api<Substitute[]>(`leaves/${lid}/substitutes`).then((r) => r.data ?? []),
    addCert: (id: number, b: B) => post(`employees/${id}/certs`, b),
    deleteCert: (cid: number) => del(`certs/${cid}`),
    evaluations: (q: Q) => api<EvalList>('evaluations', { query: q }).then((r) => r.data),
    saveEvaluation: (id: number, b: B) => post(`employees/${id}/evaluations`, b),
    deleteEvaluation: (vid: number) => del(`evaluations/${vid}`),
    addRecord: (id: number, b: B) => post(`employees/${id}/records`, b),
    deleteRecord: (rid: number) => del(`records/${rid}`),
};