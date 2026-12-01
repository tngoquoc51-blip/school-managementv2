<?php

namespace App\Http\Controllers\Api\Homeroom;

use App\Http\Controllers\Api\LessonAttendanceStaffController;
use App\Services\Homeroom\LeaveService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Duyệt đơn xin nghỉ (GVCN): /api/gv/teacher/homeroom/lv/... — chỉ tài khoản giáo viên chủ nhiệm, chỉ thấy lớp mình chủ nhiệm. */
class HomeroomLeaveController extends LessonAttendanceStaffController
{
    public function __construct(private LeaveService $svc) {}

    /** @return array{0: object, 1: object} [staff, lớp chủ nhiệm] */
    private function ctx(Request $r): array
    {
        $st = $this->staff($r);
        abort_unless(in_array($st->role ?? '', ['teacher', 'homeroom_teacher'], true) && (int) ($st->teacher_id ?? 0) > 0, 403, 'Chỉ giáo viên chủ nhiệm mới duyệt đơn xin nghỉ.');
        return [$st, $this->svc->homeroom((int) $st->teacher_id)];
    }
    private function who(object $st): ?string { return $st->full_name ?? $st->name ?? $st->username ?? null; }
    private function ok($data = null, ?string $msg = null): JsonResponse { return response()->json(['data' => $data, 'message' => $msg]); }

    public function overview(Request $r): JsonResponse { [, $h] = $this->ctx($r); return $this->ok($this->svc->overview($h)); }

    public function index(Request $r): JsonResponse
    {
        [, $h] = $this->ctx($r);
        return $this->ok($this->svc->list($h, $r->only(['status', 'type', 'student_id', 'from', 'to', 'q']), max(5, min((int) $r->query('per', 15), 200))));
    }

    public function show(Request $r, int $id): JsonResponse { [, $h] = $this->ctx($r); return $this->ok($this->svc->show($h, $id)); }

    public function review(Request $r, int $id): JsonResponse
    {
        [$st, $h] = $this->ctx($r);
        $d = $r->validate(['decision' => 'required|in:approve,reject', 'note' => 'nullable|string|max:255']);
        $this->svc->review($h, $id, $d['decision'], $d['note'] ?? null, (int) $st->id, $this->who($st));
        return $this->ok(null, $d['decision'] === 'approve' ? 'Đã duyệt đơn xin nghỉ.' : 'Đã từ chối đơn xin nghỉ.');
    }

    public function bulk(Request $r): JsonResponse
    {
        [$st, $h] = $this->ctx($r);
        $d = $r->validate(['ids' => 'required|array|min:1|max:100', 'ids.*' => 'integer', 'decision' => 'required|in:approve,reject', 'note' => 'nullable|string|max:255']);
        return $this->ok($this->svc->bulk($h, $d['ids'], $d['decision'], $d['note'] ?? null, (int) $st->id, $this->who($st)));
    }

    public function cancel(Request $r, int $id): JsonResponse
    {
        [$st, $h] = $this->ctx($r);
        $d = $r->validate(['note' => 'nullable|string|max:255']);
        $this->svc->cancel($h, $id, $d['note'] ?? null, $this->who($st));
        return $this->ok(null, 'Đã hủy đơn.');
    }

    public function reopen(Request $r, int $id): JsonResponse { [$st, $h] = $this->ctx($r); $this->svc->reopen($h, $id, $this->who($st)); return $this->ok(null, 'Đã mở lại đơn, đơn chuyển về chờ duyệt.'); }

    public function students(Request $r): JsonResponse { [, $h] = $this->ctx($r); return $this->ok($this->svc->students($h)); }

    public function store(Request $r): JsonResponse
    {
        [$st, $h] = $this->ctx($r);
        $d = $r->validate(['student_id' => 'required|integer', 'leave_type' => 'required|in:sick,family,other', 'from_date' => 'required|date', 'to_date' => 'required|date', 'reason' => 'required|string|min:3|max:500', 'auto_approve' => 'nullable|boolean']);
        $id = $this->svc->create($h, $d, (int) $st->id, $this->who($st));
        return response()->json(['data' => ['id' => $id], 'message' => !empty($d['auto_approve']) ? 'Đã lập và duyệt đơn nghỉ.' : 'Đã lập đơn nghỉ, chờ duyệt.'], 201);
    }

    public function calendar(Request $r): JsonResponse { [, $h] = $this->ctx($r); return $this->ok($this->svc->calendar($h, (string) $r->query('month', date('Y-m')))); }
}
