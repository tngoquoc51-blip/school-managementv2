<?php

namespace Modules\ParentPortal\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\ParentPortal\Services\AcademicService;
use Modules\ParentPortal\Services\FinanceService;
use Modules\ParentPortal\Services\LifeService;
use Modules\ParentPortal\Services\NoticeService;
use Modules\ParentPortal\Services\PortalService;
use Modules\ParentPortal\Support\Ctx;
use Modules\ParentPortal\Support\PortalException;

class PortalController extends Controller
{
    public function __construct(
        private PortalService $portal,
        private AcademicService $academic,
        private LifeService $life,
        private FinanceService $finance,
        private NoticeService $notices,
    ) {}

    /** Chạy một thao tác, đổi PortalException thành JSON chuẩn. */
    private function run(callable $fn, string $message = 'OK', int $status = 200): JsonResponse
    {
        try {
            return response()->json(['success' => true, 'message' => $message, 'data' => $fn()], $status);
        } catch (PortalException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage(), 'errors' => $e->errors], $e->status);
        }
    }

    public function me(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->portal->me(Ctx::owner($r)));
    }

    public function overview(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->portal->overview(Ctx::owner($r), Ctx::child($r)));
    }

    public function academics(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->academic->academics(
            Ctx::child($r),
            $r->query('year_id') ? (int) $r->query('year_id') : null,
            $r->query('semester') !== null && $r->query('semester') !== '' ? (int) $r->query('semester') : null,
        ));
    }

    public function attendance(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->life->attendance(Ctx::child($r), $r->query('month')));
    }

    public function timetable(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->life->timetable(Ctx::child($r)));
    }

    public function fees(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->finance->fees(Ctx::child($r)));
    }

    public function profile(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->life->profile(Ctx::child($r)));
    }

    // ---- Thông báo
    public function notices(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->notices->list(Ctx::owner($r)['key'], $r->query('filter', 'all') === 'unread' ? 'unread' : 'all', max(1, (int) $r->query('page', 1)), min(50, max(5, (int) $r->query('per_page', 15)))));
    }

    public function readNotice(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $key = Ctx::owner($r)['key'];
            $this->notices->markRead($key, $id);
            return ['unread' => $this->notices->unread($key)];
        });
    }

    public function readAllNotices(Request $r): JsonResponse
    {
        return $this->run(function () use ($r) {
            $key = Ctx::owner($r)['key'];
            return ['marked' => $this->notices->markAll($key), 'unread' => 0];
        }, 'Đã đánh dấu đã đọc tất cả.');
    }

    // ---- Nhắn GVCN
    public function messages(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->life->messages(Ctx::child($r)));
    }

    public function sendMessage(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->life->sendMessage(Ctx::child($r), (string) $r->input('body', '')), 'Đã gửi tin nhắn cho GVCN.', 201);
    }

    // ---- Xin nghỉ
    public function leaves(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->life->leaves(Ctx::child($r)));
    }

    public function createLeave(Request $r): JsonResponse
    {
        return $this->run(function () use ($r) {
            $in = $r->validate([
                'from_date' => 'required|date', 'to_date' => 'required|date', 'leave_type' => 'nullable|in:sick,family,other', 'reason' => 'required|string|max:500',
            ]);
            return $this->life->createLeave(Ctx::child($r), $in, Ctx::owner($r)['name']);
        }, 'Đã gửi đơn xin nghỉ. GVCN sẽ duyệt và phản hồi.', 201);
    }

    public function cancelLeave(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $this->life->cancelLeave(Ctx::child($r), $id);
            return ['id' => $id];
        }, 'Đã hủy đơn xin nghỉ.');
    }
}
