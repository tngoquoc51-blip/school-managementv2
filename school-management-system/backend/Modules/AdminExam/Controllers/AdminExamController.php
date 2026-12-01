<?php

namespace Modules\AdminExam\Controllers;

use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;
use Modules\AdminExam\Services\AdminExamService;
use Modules\AdminExam\Services\ExamAssignmentService;

/** API Admin – Lịch thi & Kiểm tra: /api/v1/admin/exams/... (Sanctum + AdminAccess). */
class AdminExamController extends Controller
{
    public function __construct(private AdminExamService $svc, private ExamAssignmentService $assign) {}

    /* ---- tiện ích ---- */

    private function ok(mixed $data = null, string $message = 'OK'): JsonResponse
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data]);
    }

    private function run(callable $fn, string $message = 'OK'): JsonResponse
    {
        try {
            return $this->ok($fn(), $message);
        } catch (DomainException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    private function actor(Request $r): array
    {
        $u = $r->user();

        return ['id' => $u?->id, 'name' => $u?->name ?? 'Quản trị hệ thống', 'ip' => $r->ip(), 'ua' => $r->userAgent()];
    }

    private function year(Request $r): int
    {
        return $this->svc->year($r->integer('year') ?: null);
    }

    /* ---- tổng quan ---- */

    public function meta(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->meta($this->year($r)));
    }

    public function overview(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->overview($this->year($r)));
    }

    public function activity(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->activity($r->integer('limit') ?: 60));
    }

    /* ---- kỳ thi ---- */

    public function periods(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->periods($this->year($r)));
    }

    private function periodRules(): array
    {
        return [
            'school_year_id' => 'sometimes|integer',
            'code' => 'required|string|max:6',
            'name' => 'required|string|max:60',
            'semester' => 'required|integer|in:1,2',
            'start_date' => 'required|date_format:Y-m-d',
            'end_date' => 'required|date_format:Y-m-d',
            'note' => 'nullable|string|max:255',
        ];
    }

    public function storePeriod(Request $r): JsonResponse
    {
        $d = $r->validate(['school_year_id' => 'required|integer'] + $this->periodRules());

        return $this->run(fn () => $this->svc->createPeriod($d, $this->actor($r)), 'Đã tạo kỳ thi');
    }

    public function updatePeriod(Request $r, int $id): JsonResponse
    {
        $d = $r->validate($this->periodRules());

        return $this->run(fn () => $this->svc->updatePeriod($id, $d, $this->actor($r)), 'Đã cập nhật kỳ thi');
    }

    public function destroyPeriod(Request $r, int $id): JsonResponse
    {
        return $this->run(function () use ($r, $id) {
            $this->svc->deletePeriod($id, $this->actor($r));

            return null;
        }, 'Đã xóa kỳ thi');
    }

    public function status(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['status' => ['required', Rule::in(array_keys(AdminExamService::STATUSES))], 'note' => 'nullable|string|max:255']);

        return $this->run(fn () => $this->svc->setStatus($id, $d['status'], $d['note'] ?? null, $this->actor($r)), 'Đã cập nhật trạng thái kỳ thi');
    }

    public function notify(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['message' => 'nullable|string|max:500']);

        return $this->run(fn () => $this->svc->notifyPeriod($id, $d['message'] ?? null, $this->actor($r)), 'Đã gửi thông báo tới giáo viên');
    }

    /* ---- lịch thi ---- */

    public function schedule(int $id): JsonResponse
    {
        return $this->run(fn () => $this->svc->schedule($id));
    }

    public function saveSchedule(Request $r, int $id): JsonResponse
    {
        $d = $r->validate([
            'grade' => 'required|integer|in:10,11,12',
            'subject_id' => 'required|integer',
            'exam_date' => 'required|date_format:Y-m-d',
            'start_time' => 'required|date_format:H:i:s',
            'duration_minutes' => 'required|integer|between:15,240',
            'exam_format' => 'required|string|max:30',
        ]);

        return $this->run(fn () => $this->svc->saveSchedule($id, $d, $this->actor($r)), 'Đã lưu lịch thi');
    }

    public function destroySchedule(Request $r, int $id): JsonResponse
    {
        return $this->run(fn () => $this->svc->schedule($this->svc->deleteSchedule($id, $this->actor($r))), 'Đã xóa lịch thi');
    }

    public function copySchedule(Request $r, int $id): JsonResponse
    {
        $d = $r->validate(['from_period_id' => 'required|integer', 'shift_days' => 'required|integer|between:-400,400']);

        return $this->run(fn () => $this->svc->copySchedule($id, $d['from_period_id'], $d['shift_days'], $this->actor($r)), 'Đã sao chép lịch thi');
    }

    public function export(int $id): JsonResponse
    {
        return $this->run(fn () => $this->svc->export($id));
    }

    public function conflicts(int $id): JsonResponse
    {
        return $this->run(fn () => $this->assign->conflicts($id));
    }

    /* ---- phân phòng & giám thị ---- */

    public function assignments(int $scheduleId): JsonResponse
    {
        return $this->run(fn () => $this->assign->forSchedule($scheduleId));
    }

    public function saveAssignment(Request $r, int $scheduleId, int $classId): JsonResponse
    {
        $d = $r->validate([
            'room' => 'nullable|string|max:30', 'proctor1_id' => 'nullable|integer', 'proctor2_id' => 'nullable|integer', 'note' => 'nullable|string|max:255',
        ]);

        return $this->run(fn () => $this->assign->save($scheduleId, $classId, $d, $this->actor($r)), 'Đã lưu phân công');
    }

    public function clearAssignment(Request $r, int $scheduleId, int $classId): JsonResponse
    {
        return $this->run(fn () => $this->assign->clear($scheduleId, $classId, $this->actor($r)), 'Đã xóa phân công');
    }

    public function autoAssign(Request $r, int $periodId): JsonResponse
    {
        $d = $r->validate(['schedule_id' => 'nullable|integer', 'overwrite' => 'sometimes|boolean']);

        return $this->run(fn () => $this->assign->auto($periodId, $d['schedule_id'] ?? null, (bool) ($d['overwrite'] ?? false), $this->actor($r)), 'Đã phân công tự động');
    }

    /* ---- lịch tổng hợp & bài kiểm tra ---- */

    public function calendar(Request $r): JsonResponse
    {
        $d = $r->validate(['from' => 'required|date_format:Y-m-d', 'to' => 'required|date_format:Y-m-d', 'grade' => 'nullable|integer|in:10,11,12', 'class_id' => 'nullable|integer']);

        return $this->run(fn () => $this->svc->calendar($d['from'], $d['to'], $d['grade'] ?? null, $d['class_id'] ?? null));
    }

    public function tests(Request $r): JsonResponse
    {
        return $this->run(fn () => $this->svc->tests($this->year($r), $r->only(['status', 'semester', 'class_id', 'teacher_id', 'subject_id', 'kind', 'q', 'limit'])));
    }
}
