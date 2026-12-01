<?php

namespace Modules\AcademicTimetable\Controllers;

use App\Http\Controllers\Api\LessonAttendanceStaffController;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\AcademicTimetable\Services\TimetableService;

/**
 * API Thời khóa biểu của Giáo vụ – URL: /api/gv/ttm/...  (đi sau middleware StaffToken).
 * Chỉ các vai trò giáo vụ / Ban giám hiệu / quản trị được dùng; giáo viên bộ môn xem lịch riêng ở /teacher/timetable.
 */
class TimetableController extends LessonAttendanceStaffController
{
    private const ROLES = ['academic', 'principal', 'vice_principal', 'super_admin'];

    private function svc(): TimetableService
    {
        return app(TimetableService::class);
    }

    private function actor(Request $r): array
    {
        $st = $this->staff($r);
        abort_unless(in_array($st->role ?? '', self::ROLES, true), 403, 'Chỉ Giáo vụ và Ban giám hiệu mới được quản lý thời khóa biểu.');

        return ['id' => (int) $st->id, 'name' => (string) ($st->full_name ?? $st->username ?? 'Giáo vụ')];
    }

    private function ok($data = null, string $message = 'OK', int $code = 200, array $extra = []): JsonResponse
    {
        return response()->json(array_merge(['data' => $data, 'message' => $message], $extra), $code);
    }

    private function run(callable $fn)
    {
        try {
            return $fn();
        } catch (DomainException $e) {
            abort(422, $e->getMessage());
        }
    }

    public function meta(Request $r): JsonResponse
    {
        $this->actor($r);

        return $this->ok($this->run(fn () => $this->svc()->meta()));
    }

    public function view(Request $r): JsonResponse
    {
        $this->actor($r);
        $d = $r->validate(['mode' => 'required|in:class,teacher', 'id' => 'required|integer']);

        return $this->ok($this->run(fn () => $this->svc()->view($d['mode'], (int) $d['id'])));
    }

    public function school(Request $r): JsonResponse
    {
        $this->actor($r);
        $d = $r->validate(['weekday' => 'required|integer|between:2,7']);

        return $this->ok($this->run(fn () => $this->svc()->school((int) $d['weekday'])));
    }

    public function all(Request $r): JsonResponse
    {
        $this->actor($r);

        return $this->ok($this->run(fn () => $this->svc()->all()));
    }

    public function options(Request $r): JsonResponse
    {
        $this->actor($r);
        $d = $r->validate(['class_id' => 'required|integer', 'weekday' => 'required|integer|between:2,7', 'period' => 'required|integer|between:1,12']);

        return $this->ok($this->run(fn () => $this->svc()->options((int) $d['class_id'], (int) $d['weekday'], (int) $d['period'])));
    }

    public function setCell(Request $r): JsonResponse
    {
        $a = $this->actor($r);
        $d = $r->validate(['class_id' => 'required|integer', 'weekday' => 'required|integer|between:2,7', 'period' => 'required|integer|between:1,12', 'class_subject_id' => 'nullable|integer']);
        $res = $this->run(fn () => $this->svc()->setCell($a, (int) $d['class_id'], (int) $d['weekday'], (int) $d['period'], isset($d['class_subject_id']) ? (int) $d['class_subject_id'] : null));

        return $this->ok($res, !$res['changed'] ? 'Không có thay đổi.' : (isset($d['class_subject_id']) ? 'Đã xếp tiết.' : 'Đã bỏ tiết.'));
    }

    public function move(Request $r): JsonResponse
    {
        $a = $this->actor($r);
        $d = $r->validate(['class_id' => 'required|integer', 'from_weekday' => 'required|integer|between:2,7', 'from_period' => 'required|integer|between:1,12',
            'to_weekday' => 'required|integer|between:2,7', 'to_period' => 'required|integer|between:1,12', 'swap' => 'nullable|boolean']);
        $res = $this->run(fn () => $this->svc()->moveCell($a, (int) $d['class_id'], (int) $d['from_weekday'], (int) $d['from_period'], (int) $d['to_weekday'], (int) $d['to_period'], (bool) ($d['swap'] ?? false)));

        return $this->ok($res, !empty($d['swap']) ? 'Đã hoán đổi hai tiết.' : 'Đã chuyển tiết.');
    }

    public function free(Request $r): JsonResponse
    {
        $this->actor($r);
        $d = $r->validate(['weekday' => 'required|integer|between:2,7', 'period' => 'required|integer|between:1,12', 'subject_id' => 'nullable|integer']);

        return $this->ok($this->run(fn () => $this->svc()->freeTeachers((int) $d['weekday'], (int) $d['period'], isset($d['subject_id']) ? (int) $d['subject_id'] : null)));
    }

    public function check(Request $r): JsonResponse
    {
        $this->actor($r);

        return $this->ok($this->run(fn () => $this->svc()->check()));
    }

    public function autofill(Request $r): JsonResponse
    {
        $a = $this->actor($r);
        $d = $r->validate(['class_id' => 'required|integer', 'apply' => 'nullable|boolean']);
        $res = $this->run(fn () => $this->svc()->autofill($a, (int) $d['class_id'], (bool) ($d['apply'] ?? false)));

        return $this->ok($res, $res['applied'] ? 'Đã xếp ' . count($res['plan']) . ' tiết tự động.' : 'Đã tính phương án xếp.');
    }

    public function requests(Request $r): JsonResponse
    {
        $this->actor($r);

        return $this->ok($this->svc()->requests((string) $r->query('status', 'pending')));
    }

    public function review(Request $r, int $id): JsonResponse
    {
        $a = $this->actor($r);
        $d = $r->validate(['decision' => 'required|in:approve,reject', 'note' => 'nullable|string|max:500']);
        $ok = $this->run(fn () => $this->svc()->reviewRequest($a, $id, $d['decision'], $d['note'] ?? null));
        abort_unless($ok, 404, 'Yêu cầu đã được xử lý hoặc không tồn tại.');

        return $this->ok(['ok' => true], $d['decision'] === 'approve' ? 'Đã duyệt yêu cầu và báo cho giáo viên.' : 'Đã từ chối yêu cầu và báo cho giáo viên.');
    }

    public function audit(Request $r): JsonResponse
    {
        $this->actor($r);

        return $this->ok($this->svc()->auditList((int) $r->query('page', 1), 30));
    }

    public function publish(Request $r): JsonResponse
    {
        $a = $this->actor($r);
        $res = $this->run(fn () => $this->svc()->publish($a));

        return $this->ok($res, $res['changes'] ? 'Đã gửi thông báo cho ' . $res['teachers'] . ' giáo viên.' : 'Không có thay đổi nào cần công bố.');
    }

    public function settings(Request $r): JsonResponse
    {
        $this->actor($r);

        return $this->ok($this->svc()->settings());
    }

    public function saveSettings(Request $r): JsonResponse
    {
        $a = $this->actor($r);
        $d = $r->validate(['locked' => 'nullable|boolean', 'max_teacher_periods' => 'nullable|integer|between:1,40', 'max_same_day' => 'nullable|integer|between:1,5', 'lock_note' => 'nullable|string|max:200']);

        return $this->ok($this->run(fn () => $this->svc()->saveSettings($a, $d)), 'Đã lưu cài đặt thời khóa biểu.');
    }
}
