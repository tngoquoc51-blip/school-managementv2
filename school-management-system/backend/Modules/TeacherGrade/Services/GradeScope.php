<?php

namespace Modules\TeacherGrade\Services;

use Illuminate\Support\Facades\DB;
use Modules\Academic\Repositories\GradeWindowRepository;
use Modules\TeacherGrade\Exceptions\GradeException;
use Modules\TeacherGrade\Support\GradeRules;

/**
 * Ngữ cảnh + phân quyền: giáo viên này dạy lớp/môn nào, chủ nhiệm lớp nào,
 * và kỳ nhập điểm (do Giáo vụ/Quản trị mở) hiện có đang cho phép nhập hay không.
 */
class GradeScope
{
    public function __construct(private GradeWindowRepository $windows) {}

    public function context(array $actor, ?int $teacherParam): array
    {
        $isAdmin = in_array($actor['role'], GradeRules::ADMIN_ROLES, true);
        $tid = ($isAdmin && $teacherParam) ? $teacherParam : $actor['teacher_id'];
        if (! $tid) {
            throw new GradeException('Tài khoản này chưa gắn với giáo viên.', 403);
        }
        $teacher = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')
            ->where('t.id', $tid)->first(['t.id', 't.code', 't.full_name', 's.name as main_subject']);
        if (! $teacher) {
            throw new GradeException('Không tìm thấy giáo viên.', 404);
        }
        $year = DB::table('sm_school_years')->where('is_current', 1)->first()
            ?? DB::table('sm_school_years')->orderByDesc('id')->first();
        if (! $year) {
            throw new GradeException('Chưa cấu hình năm học.', 422);
        }

        $assignments = DB::table('sm_class_subjects as cs')
            ->join('sm_classes as c', 'c.id', '=', 'cs.class_id')
            ->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')
            ->where('cs.teacher_id', $tid)->where('c.school_year_id', $year->id)
            ->orderBy('c.grade')->orderBy('c.name')->orderBy('s.sort_order')
            ->get(['cs.id as cs_id', 'c.id as class_id', 'c.name as class_name', 'c.grade',
                's.id as subject_id', 's.name as subject_name', 's.kind', 's.periods_per_week', 's.color'])
            ->map(function ($a) {
                $a = (array) $a;
                $a['class_id'] = (int) $a['class_id'];
                $a['subject_id'] = (int) $a['subject_id'];
                $a['required_tx'] = GradeRules::requiredTx((int) $a['periods_per_week']);

                return $a;
            })->all();

        $homeroom = DB::table('sm_classes as c')
            ->where('c.school_year_id', $year->id)->where('c.homeroom_teacher_id', $tid)
            ->orderBy('c.grade')->orderBy('c.name')
            ->get(['c.id as class_id', 'c.name as class_name', 'c.grade'])
            ->map(fn ($c) => ['class_id' => (int) $c->class_id, 'class_name' => $c->class_name, 'grade' => (int) $c->grade])->all();

        return [
            'actor' => $actor, 'teacher' => $teacher, 'year' => $year,
            'assignments' => $assignments, 'homeroom' => $homeroom,
            'is_admin' => $isAdmin,
            // Quản trị xem thay giáo viên chỉ để kiểm tra: không được ghi điểm qua màn hình này.
            'read_only' => $isAdmin && (int) $tid !== (int) ($actor['teacher_id'] ?? 0),
        ];
    }

    public function teaches(array $ctx, int $classId, int $subjectId): bool
    {
        foreach ($ctx['assignments'] as $a) {
            if ($a['class_id'] === $classId && $a['subject_id'] === $subjectId) {
                return true;
            }
        }

        return false;
    }

    public function teachesClass(array $ctx, int $classId): bool
    {
        foreach ($ctx['assignments'] as $a) {
            if ($a['class_id'] === $classId) {
                return true;
            }
        }

        return false;
    }

    public function isHomeroom(array $ctx, int $classId): bool
    {
        foreach ($ctx['homeroom'] as $h) {
            if ($h['class_id'] === $classId) {
                return true;
            }
        }

        return false;
    }

    /** Được XEM bảng điểm lớp/môn này? (dạy lớp, chủ nhiệm lớp, hoặc quản trị) */
    public function assertCanView(array $ctx, int $classId): void
    {
        if ($ctx['is_admin'] || $this->teachesClass($ctx, $classId) || $this->isHomeroom($ctx, $classId)) {
            return;
        }
        throw new GradeException('Bạn chỉ được xem điểm của lớp mình dạy hoặc lớp mình chủ nhiệm.', 403);
    }

    public function assertSemester(int $semester): void
    {
        if (! in_array($semester, [1, 2], true)) {
            throw new GradeException('Học kỳ không hợp lệ.', 422);
        }
    }

    /** Trạng thái khóa/mở nhập điểm của một lớp-môn trong một học kỳ. */
    public function lockState(array $ctx, int $semester, int $classId, int $subjectId): array
    {
        $yearId = (int) $ctx['year']->id;
        $w = $this->windows->find($yearId, $semester);
        $windowOpen = $w && $w->status === 'open' && (! $w->closes_at || now()->lt($w->closes_at));

        if ($windowOpen) {
            return ['open' => true, 'mode' => 'window', 'closes_at' => $w->closes_at, 'expires_at' => null,
                'message' => 'Kỳ nhập điểm đang mở cho toàn trường.'];
        }

        $ex = $w ? DB::table('sm_grade_window_exceptions')
            ->where('window_id', $w->id)->where('class_id', $classId)
            ->where(fn ($q) => $q->whereNull('subject_id')->orWhere('subject_id', $subjectId))
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->orderByDesc('id')->first() : null;
        if ($ex) {
            return ['open' => true, 'mode' => 'exception', 'closes_at' => null, 'expires_at' => $ex->expires_at,
                'message' => 'Giáo vụ đã mở riêng cho lớp/môn này' . ($ex->expires_at ? ' đến ' . date('H:i d/m/Y', strtotime($ex->expires_at)) : '') . '.'];
        }

        $why = ! $w || $w->status !== 'open'
            ? 'Kỳ nhập điểm đang bị khóa. Chỉ nhà trường mới có thể mở.'
            : 'Kỳ nhập điểm đã hết hạn.';

        return ['open' => false, 'mode' => 'closed', 'closes_at' => $w->closes_at ?? null, 'expires_at' => null,
            'message' => $why, 'note' => $w->note ?? null];
    }

    /** Chặn ở tầng máy chủ: không chỉ ẩn nút ở giao diện. */
    public function assertCanEdit(array $ctx, int $semester, int $classId, int $subjectId): array
    {
        $this->assertSemester($semester);
        if ($ctx['read_only']) {
            throw new GradeException('Chế độ xem thay giáo viên: không được sửa điểm.', 403);
        }
        if (! $this->teaches($ctx, $classId, $subjectId)) {
            throw new GradeException('Bạn không được phân công dạy môn này ở lớp này nên không thể nhập điểm.', 403);
        }
        $lock = $this->lockState($ctx, $semester, $classId, $subjectId);
        if (! $lock['open']) {
            throw new GradeException($lock['message'] . ' Bạn có thể gửi yêu cầu mở khóa cho Giáo vụ.', 423, ['lock' => $lock]);
        }

        return $lock;
    }

    public function windowsOverview(array $ctx): array
    {
        $out = [];
        foreach ([1, 2] as $sem) {
            $w = $this->windows->find((int) $ctx['year']->id, $sem);
            $open = $w && $w->status === 'open' && (! $w->closes_at || now()->lt($w->closes_at));
            $out[] = [
                'semester' => $sem, 'open' => (bool) $open, 'status' => $w->status ?? 'closed',
                'opened_at' => $w->opened_at ?? null, 'closes_at' => $w->closes_at ?? null, 'note' => $w->note ?? null,
            ];
        }

        return $out;
    }

    public function log(array $ctx, string $action, string $summary): void
    {
        DB::table('sm_tch_activity')->insert([
            'teacher_id' => $ctx['teacher']->id, 'action' => $action,
            'summary' => mb_substr($summary, 0, 255), 'created_at' => now(),
        ]);
    }

    public function classStudents(int $yearId, int $classId)
    {
        return DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')
            ->where('e.class_id', $classId)->where('e.school_year_id', $yearId)
            ->orderByRaw("SUBSTRING_INDEX(s.full_name, ' ', -1), s.full_name")
            ->get(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date']);
    }
}
