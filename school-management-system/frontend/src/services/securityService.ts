import api from './api';

/** API quản lý bảo mật tài khoản - chỉ super_admin gọi được */
export const securityService = {
    lockedAccounts: () => api.get('/auth/admin/security/locked').then((r) => r.data.data as any[]),

    unlock: (userId: number) => api.post(`/auth/admin/users/${userId}/unlock`).then((r) => r.data),

    lock: (userId: number, reason?: string) =>
        api.post(`/auth/admin/users/${userId}/lock`, { reason }).then((r) => r.data),

    attempts: (params: { page?: number; success?: boolean; ip?: string; q?: string } = {}) =>
        api.get('/auth/admin/security/attempts', { params }).then(
            (r) => r.data.data as { items: any[]; total: number; page: number; last_page: number }
        ),

    suspicious: () =>
        api.get('/auth/admin/security/suspicious').then((r) => r.data.data as { ips: any[]; fake_accounts: any[] }),

    unblockIp: (ip: string) => api.post('/auth/admin/security/ip/unblock', { ip }).then((r) => r.data),

    clearFakeAccount: (id: number) => api.delete(`/auth/admin/security/fake-accounts/${id}`).then((r) => r.data),
};