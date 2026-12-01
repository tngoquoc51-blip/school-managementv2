'use client';

interface Props {
    item: {
        id: number;
        title: string;
        message: string | null;
        is_read: boolean;
        created_at: string;
    };
    onMarkRead: (id: number) => void;
}

export default function NotificationItem({ item, onMarkRead }: Props) {
    return (
        <div className={`p-4 border-b border-gray-100 hover:bg-gray-50 transition ${!item.is_read ? 'bg-blue-50/40' : ''}`}>
            <div className="flex justify-between items-start gap-4">
                <div className="flex-1 min-w-0">
                    <div className="font-medium text-gray-900">{item.title}</div>
                    {item.message && (
                        <div className="text-sm text-gray-600 mt-1">{item.message}</div>
                    )}
                    <div className="text-xs text-gray-400 mt-2">{item.created_at}</div>
                </div>

                {!item.is_read && (
                    <button
                        onClick={() => onMarkRead(item.id)}
                        className="text-xs px-3 py-1.5 rounded-md border border-gray-200 hover:bg-white text-gray-700 whitespace-nowrap"
                    >
                        Đánh dấu đã đọc
                    </button>
                )}
            </div>
        </div>
    );
}