import api from '@/services/api';

const B = '/academic/grade-unlock-requests';

export type UnlockStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type AdminUnlockRequest = {
    id: number; school_year_id: number; semester: number; class_id: number; class_name: string; subject_id: number; subject_name: string;
    teacher_name: string; reason: string; status: UnlockStatus; decided_by_name: string | null; decision_note: string | null;
    expires_at: string | null; decided_at: string | null; created_at: string;
};
export type AdminUnlockList = { items: AdminUnlockRequest[]; counts: Record<UnlockStatus, number> };

export const gradeUnlockService = {
    list: (status: UnlockStatus | 'all') => api.get(B, { params: { status } }).then((r) => r.data.data as AdminUnlockList),
    decide: (id: number, decision: 'approve' | 'reject', hours: number, note: string) =>
        api.post(`${B}/${id}/decision`, { decision, hours, note: note || null }).then((r) => r.data.data as { status: string; expires_at: string | null }),
};