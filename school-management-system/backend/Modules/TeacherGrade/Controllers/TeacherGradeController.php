<?php

namespace Modules\TeacherGrade\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Modules\TeacherGrade\Exceptions\GradeException;
use Modules\TeacherGrade\Services\GradeInsightService;
use Modules\TeacherGrade\Services\GradeScope;
use Modules\TeacherGrade\Services\GradeSheetService;
use Modules\TeacherGrade\Services\UnlockRequestService;

class TeacherGradeController extends Controller
{
    public function __construct(
        private GradeScope $scope,
        private GradeSheetService $sheets,
        private GradeInsightService $insight,
        private UnlockRequestService $unlock,
    ) {}

    private function out(mixed $data = null, string $message = 'OK', int $code = 200): JsonResponse
    {
        return response()->json(['success' => true, 'message' => $message, 'data' => $data], $code);
    }

    /** Chạy trong ngữ cảnh giáo viên; GradeException → JSON lỗi có mã HTTP đúng. */
    private function run(Request $r, callable $fn, string $message = 'OK', int $code = 200): JsonResponse
    {
        try {
            $ctx = $this->scope->context($r->attributes->get('grade_actor'), $r->integer('teacher_id') ?: null);

            return $this->out($fn($ctx), $message, $code);
        } catch (GradeException $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()] + $e->extra, $e->status);
        }
    }

    public function meta(Request $r) { return $this->run($r, fn ($c) => $this->insight->meta($c)); }

    public function overview(Request $r)
    {
        return $this->run($r, fn ($c) => $this->insight->overview($c, $r->integer('semester', 1)));
    }

    public function sheet(Request $r)
    {
        return $this->run($r, fn ($c) => $this->sheets->sheet($c, $r->integer('class_id'), $r->integer('subject_id'), $r->integer('semester', 1)));
    }

    public function save(Request $r)
    {
        $d = $r->validate([
            'class_id' => 'required|integer', 'subject_id' => 'required|integer', 'semester' => 'required|integer|in:1,2',
            'reason' => 'nullable|string|max:255', 'rows' => 'required|array|min:1|max:120',
            'rows.*.student_id' => 'required|integer', 'rows.*.version' => 'nullable|string|max:30',
            'rows.*.assessment' => 'nullable|string|max:12',
        ]);
        $rows = $r->input('rows', []);

        return $this->run($r, function ($c) use ($d, $rows) {
            $res = $this->sheets->save($c, (int) $d['class_id'], (int) $d['subject_id'], (int) $d['semester'], $rows, $d['reason'] ?? null);

            return $res;
        }, 'Đã lưu điểm');
    }

    public function history(Request $r)
    {
        return $this->run($r, fn ($c) => $this->sheets->history($c, $r->integer('class_id'), $r->integer('subject_id'),
            $r->integer('semester', 1), $r->integer('student_id') ?: null));
    }

    public function homeroom(Request $r)
    {
        return $this->run($r, fn ($c) => $this->insight->homeroom($c, $r->integer('class_id'), (int) $r->query('semester', 1)));
    }

    public function student(Request $r, int $id) { return $this->run($r, fn ($c) => $this->insight->student($c, $id)); }

    /* ---- Yêu cầu mở khóa (giáo viên) ---- */
    public function myRequests(Request $r) { return $this->run($r, fn ($c) => $this->unlock->mine($c)); }

    public function createRequest(Request $r)
    {
        $d = $r->validate(['class_id' => 'required|integer', 'subject_id' => 'required|integer', 'semester' => 'required|integer|in:1,2', 'reason' => 'required|string|max:500']);

        return $this->run($r, fn ($c) => $this->unlock->create($c, (int) $d['class_id'], (int) $d['subject_id'], (int) $d['semester'], $d['reason']), 'Đã gửi yêu cầu', 201);
    }

    public function cancelRequest(Request $r, int $id) { return $this->run($r, fn ($c) => $this->unlock->cancel($c, $id), 'Đã hủy yêu cầu'); }
}
