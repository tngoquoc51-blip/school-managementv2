<?php

namespace Modules\Notification\Services;

use Modules\Notification\Models\Notification;
use Illuminate\Support\Facades\Auth;

class NotificationService
{
    public function list(array $filters = [])
    {
        $query = Notification::query()->latest();

        if (!empty($filters['unread'])) {
            $query->unread();
        }

        if (!empty($filters['user_id'])) {
            $query->where('user_id', $filters['user_id']);
        }

        return $query->paginate($filters['per_page'] ?? 20);
    }

    public function markAsRead(int $id): Notification
    {
        $notification = Notification::findOrFail($id);
        $notification->markAsRead();
        return $notification;
    }

    public function markAllAsRead(?int $userId = null): int
    {
        $query = Notification::unread();
        if ($userId) {
            $query->where('user_id', $userId);
        }
        return $query->update(['read_at' => now()]);
    }

    public function create(array $data): Notification
    {
        return Notification::create($data);
    }
}
