'use client';

import { useEffect, useState } from 'react';
import { notificationService, NotificationItem } from '../services/notificationService';
import NotificationItemComponent from './NotificationItem';

export default function NotificationList() {
    const [items, setItems] = useState<NotificationItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<'all' | 'unread'>('all');
    const [unreadCount, setUnreadCount] = useState(0);

    const load = async () => {
        setLoading(true);
        try {
            const res = await notificationService.list({
                unread: filter === 'unread',
            });
            setItems(res.data || res);
            // giả sử API trả về meta hoặc tự đếm
            setUnreadCount((res.data || res).filter((n: any) => !n.is_read).length);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, [filter]);

    const handleMarkRead = async (id: number) => {
        await notificationService.markAsRead(id);
        load();
    };

    const handleMarkAll = async () => {
        await notificationService.markAllAsRead();
        load();
    };

    return (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                    <h2 className="text-lg font-semibold">Thông báo</h2>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Hộp thư quản trị · {unreadCount} chưa đọc
                    </p>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={load}
                        className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 hover:bg-gray-50"
                    >
                        Làm mới
                    </button>
                    <button
                        onClick={handleMarkAll}
                        className="px-3 py-1.5 text-sm rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                        Đọc tất cả
                    </button>
                </div>
            </div>

            {/* Filter */}
            <div className="px-5 py-3 border-b border-gray-100 flex gap-2">
                <button
                    onClick={() => setFilter('all')}
                    className={`px-3 py-1 text-sm rounded-full ${filter === 'all' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700'}`}
                >
                    Tất cả
                </button>
                <button
                    onClick={() => setFilter('unread')}
                    className={`px-3 py-1 text-sm rounded-full ${filter === 'unread' ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700'}`}
                >
                    Chưa đọc ({unreadCount})
                </button>
            </div>

            {/* List */}
            <div>
                {loading ? (
                    <div className="p-8 text-center text-gray-400">Đang tải...</div>
                ) : items.length === 0 ? (
                    <div className="p-8 text-center text-gray-400">Không có thông báo nào</div>
                ) : (
                    items.map((item) => (
                        <NotificationItemComponent
                            key={item.id}
                            item={item}
                            onMarkRead={handleMarkRead}
                        />
                    ))
                )}
            </div>
        </div>
    );
}