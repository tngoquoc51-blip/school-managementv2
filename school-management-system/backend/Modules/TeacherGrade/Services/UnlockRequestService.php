<?php

namespace Modules\TeacherGrade\Services;

use Illuminate\Support\Facades\DB;
use Modules\Academic\Repositories\GradeWindowRepository;
use Modules\TeacherGrade\Exceptions\GradeException;

/** Giáo viên xin mở khóa nhập điểm → Giáo vụ/BGH duyệt (tạo "ngoại lệ" trong sm_grade_window_exceptions có sẵn). */
class UnlockRequestService
{
    public function __construct(private GradeScope $scope, private GradeWindowRepository $windows) {}

    private function fmt($r): array
    {
        return (array) $r;
    }

    public function mine(array $ctx): array
    {
        return DB::table('sm_grade_unlock_requests as r')->join('sm_classes as c', 'c.id', '=', 'r.class_id')->join('sm_subjects as s', 's.id', '=', 'r.subject_id')
            ->where('r.teacher_id', $ctx['teacher']->id)->where('r.school_year_id', $ctx['year']->id)->orderByDesc('r.id')->limit(50)
            ->get(['r.id', 'r.semester', 'r.class_id', 'c.name as class_name', 'r.subject_id', 's.name as subject_name', 'r.reason', 'r.status',
                'r.decided_by_name', 'r.decision_note', 'r.expires_at', 'r.decided_at', 'r.created_at'])->map(fn ($r) => $this->fmt($r))->all();
    }

    public function create(array $ctx, int $classId, int $subjectId, int $semester, string $reason): array
    {
        $this->scope->assertSemester($semester);
        if ($ctx['read_only'] || ! $this->scope->teaches($ctx, $classId, $subjectId)) {
            throw new GradeException('Bạn không được phân công dạy môn này ở lớp này.', 403);
        }
        $reason = trim($reason);
        if (mb_strlen($reason) < 10) {
            throw new GradeException('Hãy nêu rõ lý do (tối thiểu 10 ký tự) để Giáo vụ xem xét.', 422);
        }
        if ($this->scope->lockState($ctx, $semester, $classId, $subjectId)['open']) {
            throw new GradeException('Lớp/môn này đang được mở nhập điểm, không cần xin mở khóa.', 409);
        }
        $dup = DB::table('sm_grade_unlock_requests')->where('teacher_id', $ctx['teacher']->id)->where('school_year_id', $ctx['year']->id)
            ->where('semester', $semester)->where('class_id', $classId)->where('subject_id', $subjectId)->where('status', 'pending')->exists();
        if ($dup) {
            throw new GradeException('Bạn đã gửi yêu cầu cho lớp/môn này và đang chờ duyệt.', 409);
        }
        $id = DB::table('sm_grade_unlock_requests')->insertGetId([
            'teacher_id' => $ctx['teacher']->id, 'school_year_id' => $ctx['year']->id, 'semester' => $semester,
            'class_id' => $classId, 'subject_id' => $subjectId, 'reason' => mb_substr($reason, 0, 500),
            'status' => 'pending', 'requested_by' => $ctx['actor']['id'], 'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->scope->log($ctx, 'grade.unlock_request', 'Gửi yêu cầu mở khóa nhập điểm #' . $id);

        return ['id' => $id];
    }

    public function cancel(array $ctx, int $id): void
    {
        $n = DB::table('sm_grade_unlock_requests')->where('id', $id)->where('teacher_id', $ctx['teacher']->id)->where('status', 'pending')
            ->update(['status' => 'cancelled', 'updated_at' => now()]);
        if (! $n) {
            throw new GradeException('Không thể hủy yêu cầu này.', 404);
        }
    }

    /* ---------------- Phía Giáo vụ / BGH (đăng nhập Admin bằng Sanctum; quyền đã kiểm ở middleware AcademicStaff) ---------------- */

    public function listAll(string $status): array
    {
        $q = DB::table('sm_grade_unlock_requests as r')->join('sm_classes as c', 'c.id', '=', 'r.class_id')->join('sm_subjects as s', 's.id', '=', 'r.subject_id')
            ->join('sm_teachers as t', 't.id', '=', 'r.teacher_id');
        if ($status !== 'all') {
            $q->where('r.status', $status);
        }

        return $q->orderByRaw("FIELD(r.status,'pending','approved','rejected','cancelled')")->orderByDesc('r.id')->limit(200)
            ->get(['r.id', 'r.school_year_id', 'r.semester', 'r.class_id', 'c.name as class_name', 'r.subject_id', 's.name as subject_name', 't.full_name as teacher_name',
                'r.reason', 'r.status', 'r.decided_by_name', 'r.decision_note', 'r.expires_at', 'r.decided_at', 'r.created_at'])
            ->map(fn ($r) => $this->fmt($r))->all();
    }

    public function counts(): array
    {
        $rows = DB::table('sm_grade_unlock_requests')->selectRaw('status, COUNT(*) as n')->groupBy('status')->pluck('n', 'status');

        return ['pending' => (int) ($rows['pending'] ?? 0), 'approved' => (int) ($rows['approved'] ?? 0),
            'rejected' => (int) ($rows['rejected'] ?? 0), 'cancelled' => (int) ($rows['cancelled'] ?? 0)];
    }

    /** Duyệt (mở riêng lớp-môn trong N giờ qua cơ chế "ngoại lệ" có sẵn) hoặc từ chối. $userId = users.id của người duyệt. */
    public function resolve(?int $userId, string $userName, int $id, string $decision, int $hours, ?string $note): array
    {
        $r = DB::table('sm_grade_unlock_requests')->where('id', $id)->first();
        if (! $r || $r->status !== 'pending') {
            throw new GradeException('Yêu cầu không tồn tại hoặc đã được xử lý.', 404);
        }
        $expires = null;
        DB::transaction(function () use ($userId, $userName, $r, $decision, $hours, $note, &$expires) {
            if ($decision === 'approve') {
                $hours = max(1, min($hours, 24 * 14));
                $expires = now()->addHours($hours)->format('Y-m-d H:i:s');
                $w = $this->windows->find((int) $r->school_year_id, (int) $r->semester);
                $wid = $w ? $w->id : $this->windows->upsert((int) $r->school_year_id, (int) $r->semester, ['status' => 'closed']);
                $this->windows->addException($wid, (int) $r->class_id, (int) $r->subject_id, $expires, $userId);
                $this->windows->log((int) $r->school_year_id, (int) $r->semester, $userId, 'add_exception',
                    "Duyệt yêu cầu #{$r->id} của GV #{$r->teacher_id}: mở lớp #{$r->class_id}, môn #{$r->subject_id} trong {$hours} giờ");
            }
            DB::table('sm_grade_unlock_requests')->where('id', $r->id)->update([
                'status' => $decision === 'approve' ? 'approved' : 'rejected', 'decided_by' => $userId,
                'decided_by_name' => mb_substr($userName, 0, 80), 'decision_note' => $note ? mb_substr($note, 0, 255) : null,
                'expires_at' => $expires, 'decided_at' => now(), 'updated_at' => now(),
            ]);
        });

        return ['status' => $decision === 'approve' ? 'approved' : 'rejected', 'expires_at' => $expires];
    }
}
