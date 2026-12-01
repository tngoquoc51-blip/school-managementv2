import api from '@/services/api'; // điều chỉnh đường dẫn nếu khác

export interface NotificationItem {
    id: number;
    type: string;
    title: string;
    message: string | null;
    data: any;
    read_at: string | null;
    is_read: boolean;
    created_at: string;
    time_ago: string;
}

export const notificationService = {
    list: (params?: { unread?: boolean; page?: number }) =>
        api.get('/notifications', { params }).then(res => res.data),

    markAsRead: (id: number) =>
        api.post(`/notifications/${id}/read`).then(res => res.data),

    markAllAsRead: () =>
        api.post('/notifications/read-all').then(res => res.data),
};