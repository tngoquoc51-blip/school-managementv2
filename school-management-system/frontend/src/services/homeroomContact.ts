import api from '@/services/api';
import { cfg } from '@/services/teacherAttendance';

const B = '/gv/homeroom/contact';
const d = (p: Promise<any>): Promise<any> => p.then((r) => r.data);

/** GVCN: tin nhắn liên hệ do Giáo vụ chuyển – GET/POST /api/v1/gv/homeroom/contact/... */
export const homeroomContact = {
    list: (params: { status?: string; q?: string }) => d(api.get(B, { ...cfg(), params })).then((b) => b.data),
    show: (id: number) => d(api.get(`${B}/${id}`, cfg())).then((b) => b.data),
    reply: (id: number, body: { body: string; channel?: string; close?: boolean }) => d(api.post(`${B}/${id}/reply`, body, cfg())),
    note: (id: number, body: string) => d(api.post(`${B}/${id}/note`, { body }, cfg())),
    giveBack: (id: number, note: string) => d(api.post(`${B}/${id}/return`, { note }, cfg())),
};