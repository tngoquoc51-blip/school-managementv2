<?php

namespace Modules\Notification\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Modules\Notification\Services\NotificationService;
use Modules\Notification\Resources\NotificationResource;

class NoticeController extends Controller
{
    public function __construct(private NotificationService $service) {}

    /**
     * Danh sách thông báo
     */
    public function index(Request $request)
    {
        $filters = [
            'unread'   => $request->boolean('unread'),
            'user_id'  => $request->user()?->id,
            'per_page' => $request->integer('per_page', 20),
        ];

        $data = $this->service->list($filters);

        return NotificationResource::collection($data);
    }

    /**
     * Đánh dấu 1 thông báo đã đọc
     */
    public function markAsRead(int $id)
    {
        $notification = $this->service->markAsRead($id);
        return new NotificationResource($notification);
    }

    /**
     * Đánh dấu tất cả đã đọc
     */
    public function markAllAsRead()
    {
        $count = $this->service->markAllAsRead(auth()->id());

        return response()->json([
            'message' => "Đã đánh dấu {$count} thông báo là đã đọc",
            'count'   => $count,
        ]);
    }
}
