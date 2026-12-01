<?php

namespace Modules\AdminTimetable\Controllers;

use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\AdminTimetable\Services\AdminTimetableService;

/** API Admin – Thời khóa biểu: /api/v1/admin/timetable/... (Sanctum + AdminAccess). */
class AdminTimetableController extends Controller
{
    public function __construct(private AdminTimetableService $svc) {}

    private function run(callable $fn, string $message = 'OK'): JsonResponse
    {
        try {
            return response()->json(['success' => true, 'message' => $message, 'data' => $fn()]);
        } catch (DomainException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    private function actor(Request $r): array
    {
        $u = $r->user();

        return ['id' => $u?->id, 'name' => $u?->name ?? 'Quản trị hệ thống', 'ip' => $r->ip(), 'ua' => $r->userAgent()];
    }

    public function meta(): JsonResponse
    {
        return $this->run(fn () => $this->svc->meta());
    }

    public function overview(): JsonResponse
    {
        return $this->run(fn () => $this->svc->overview());
    }

    public function classGrid(int $id): JsonResponse
    {
        return $this->run(fn () => $this->svc->classGrid($id));
    }

    public function saveClass(Request $r, int $id): JsonResponse
    {
        $d = $r->validate([
            'slots' => 'required|array|min:1|max:120',
            'slots.*.weekday' => 'required|integer|between:2,7',
            'slots.*.period' => 'required|integer|between:1,10',
            'slots.*.class_subject_id' => 'nullable|integer',
        ]);

        return $this->run(fn () => $this->svc->saveClass($id, $d['slots'], $this->actor($r)), 'Đã lưu thời khóa biểu');
    }

    public function teachers(): JsonResponse
    {
        return $this->run(fn () => $this->svc->teachers());
    }

    public function teacherGrid(int $id): JsonResponse
    {
        return $this->run(fn () => $this->svc->teacherGrid($id));
    }

    public function check(): JsonResponse
    {
        return $this->run(fn () => $this->svc->check());
    }

    public function generate(Request $r): JsonResponse
    {
        $d = $r->validate([
            'scope' => 'required|in:class,grade,all', 'class_id' => 'nullable|integer', 'grade' => 'nullable|integer|in:10,11,12',
            'mode' => 'required|in:fill,rebuild', 'dry_run' => 'sometimes|boolean',
        ]);

        return $this->run(fn () => $this->svc->generate($d, $this->actor($r)), ! empty($d['dry_run']) ? 'Đã xếp thử (chưa lưu)' : 'Đã xếp thời khóa biểu');
    }

    public function requests(Request $r): JsonResponse
    {
        return $this->run(fn () => ['items' => $this->svc->requests((string) $r->query('status', 'all')), 'counts' => $this->svc->requestCounts()]);
    }

    public function review(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['action' => 'required|in:approve,reject', 'note' => 'nullable|string|max:500']);

        return $this->run(function () use ($r, $id, $d) {
            $this->svc->review($id, $d['action'], $d['note'] ?? null, $this->actor($r));

            return null;
        }, $d['action'] === 'approve' ? 'Đã duyệt yêu cầu' : 'Đã từ chối yêu cầu');
    }

    public function savePeriods(Request $r): JsonResponse
    {
        $d = $r->validate(['periods' => 'required|array|min:1|max:10', 'periods.*.start_time' => 'required|date_format:H:i', 'periods.*.end_time' => 'required|date_format:H:i']);

        return $this->run(fn () => $this->svc->savePeriods($d['periods'], $this->actor($r)), 'Đã lưu khung giờ tiết học');
    }

    public function export(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->export($r->integer('class_id') ?: null, $r->integer('teacher_id') ?: null));
    }

    public function notify(Request $r): JsonResponse
    {
        $d = $r->validate(['message' => 'nullable|string|max:500']);

        return $this->run(function () use ($r, $d) {
            $this->svc->notify($d['message'] ?? '', $this->actor($r));

            return null;
        }, 'Đã gửi thông báo tới giáo viên');
    }

    public function activity(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->activity($r->integer('limit') ?: 60));
    }
}
