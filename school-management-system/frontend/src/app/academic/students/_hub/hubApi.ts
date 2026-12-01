import { api, qs } from '../../_lib/api';

export type Filters = { q: string; grade: string; class_id: string; gender: string; account: string; flag: string; sort: string; page: number; per_page: number };

export const hub = {
    stats: () => api<any>('student-hub/stats'),
    list: (f: Filters) => api<any>(`student-hub/list${qs(f as any)}`),
    exportAll: (f: Filters) => api<any>(`student-hub/export${qs({ ...f, page: '', per_page: '' } as any)}`),
    overview: (code: string) => api<any>(`student-hub/${code}/overview`),
    create: (body: any) => api<any>('student-hub/create', { method: 'POST', body }),
    lock: (code: string, locked: boolean) => api<any>(`student-hub/${code}/lock`, { method: 'POST', body: { locked } }),
    transfer: (code: string, class_id: number) => api<any>(`student-hub/${code}/transfer`, { method: 'POST', body: { class_id } }),
    bulk: (action: 'reset_password' | 'lock' | 'unlock', codes: string[]) => api<any>('student-hub/bulk', { method: 'POST', body: { action, codes } }),
    // API có sẵn của hệ thống
    updateFields: (code: string, fields: Record<string, string>) => api<any>(`students/${code}`, { method: 'PUT', body: { fields } }),
    resetPassword: (code: string) => api<any>(`students/${code}/reset-password`, { method: 'POST' }),
};

export const FIELD_LABEL: Record<string, string> = {
    full_name: 'Họ và tên', gender: 'Giới tính', birth_date: 'Ngày sinh', phone: 'Số điện thoại', class: 'Lớp', account: 'Tài khoản',
    ethnicity: 'Dân tộc', religion: 'Tôn giáo', birth_place: 'Nơi sinh', hometown: 'Quê quán', permanent_address: 'Địa chỉ thường trú', current_address: 'Địa chỉ hiện tại',
    father_name: 'Họ tên bố', mother_name: 'Họ tên mẹ', guardian_name: 'Người giám hộ', father_phone: 'SĐT bố', mother_phone: 'SĐT mẹ', guardian_phone: 'SĐT giám hộ',
    emergency_name: 'Liên hệ khẩn cấp', emergency_phone: 'SĐT khẩn cấp', blood_type: 'Nhóm máu', height_cm: 'Chiều cao', weight_kg: 'Cân nặng', health_note: 'Ghi chú sức khỏe',
};

export const initials = (n: string) => (n || '?').trim().split(/\s+/).slice(-1)[0]?.[0]?.toUpperCase() || '?';
export const ATT_LABEL: Record<string, string> = { present: 'Có mặt', late: 'Đi muộn', excused: 'Vắng có phép', unexcused: 'Vắng không phép' };

export function downloadCsv(name: string, header: string[], rows: (string | number | null)[][]) {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}