<?php

namespace Modules\AdminExam\Controllers;

use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\AdminExam\Services\ExamAssignmentService;

/**
 * Phía giáo viên (đã đăng nhập bằng StaffToken) – chỉ ĐỌC dữ liệu do Admin / BGH thiết lập:
 *  - GET /api/v1/gv/homeroom/exams       : GVCN xem lịch thi, phòng thi, giám thị, bài kiểm tra của lớp chủ nhiệm
 *  - GET /api/v1/gv/teacher/exams/duties : mọi giáo viên xem lịch coi thi của mình
 * Chỉ hiển thị kỳ thi đã “Công bố” trở lên; bản nháp không lộ ra ngoài.
 */
class TeacherExamViewController extends Controller
{
    public function __construct(private ExamAssignmentService $assign) {}

    private function teacherId(Request $r): int
    {
        $staff = (array) $r->attributes->get('sm_staff', []);
        $id = $staff['id'] ?? null;
        $tid = $id ? DB::table('sm_staff_accounts')->where('id', $id)->value('teacher_id') : null;
        $tid = $tid ?: ($staff['teacher_id'] ?? null);
        if (! $tid) {
            throw new DomainException('Tài khoản này chưa gắn với giáo viên.');
        }

        return (int) $tid;
    }

    private function currentYear(): ?int
    {
        $id = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id') ?? DB::table('sm_school_years')->max('id');

        return $id ? (int) $id : null;
    }

    private function fail(DomainException $e): JsonResponse
    {
        return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
    }

    public function duties(Request $r): JsonResponse
    {
        try {
            $tid = $this->teacherId($r);

            return response()->json(['success' => true, 'message' => 'OK', 'data' => $this->assign->duties($tid, $this->currentYear())]);
        } catch (DomainException $e) {
            return $this->fail($e);
        }
    }

    public function homeroom(Request $r): JsonResponse
    {
        try {
            $tid = $this->teacherId($r);
            $year = $this->currentYear();
            $class = DB::selectOne(
                'SELECT c.id, c.name, c.grade, c.room, c.school_year_id,
                        (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) AS students
                 FROM sm_classes c WHERE c.school_year_id = ? AND c.homeroom_teacher_id = ? LIMIT 1', [$year, $tid]);
            if (! $class) {
                throw new DomainException('Bạn chưa được phân công chủ nhiệm lớp nào trong năm học hiện tại.');
            }

            $exams = DB::select(
                'SELECT es.id AS schedule_id, p.id AS period_id, p.name AS period_name, p.semester, COALESCE(st.status, "draft") AS status,
                        s.name AS subject, es.exam_date, es.start_time, es.duration_minutes, es.exam_format,
                        TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i") AS end_time,
                        a.room, t1.full_name AS proctor1, t2.full_name AS proctor2
                 FROM sm_exam_schedules es
                 JOIN sm_exam_periods p ON p.id = es.exam_period_id
                 JOIN sm_subjects s ON s.id = es.subject_id
                 LEFT JOIN sm_exam_period_states st ON st.period_id = p.id
                 LEFT JOIN sm_exam_assignments a ON a.schedule_id = es.id AND a.class_id = ?
                 LEFT JOIN sm_teachers t1 ON t1.id = a.proctor1_id
                 LEFT JOIN sm_teachers t2 ON t2.id = a.proctor2_id
                 WHERE p.school_year_id = ? AND es.grade = ? AND COALESCE(st.status, "draft") <> "draft"
                 ORDER BY es.exam_date, es.start_time', [$class->id, $year, $class->grade]);

            $tests = [];
            if (Schema::hasTable('sm_tch_tests')) {
                $tests = DB::select(
                    'SELECT t.id, t.title, t.kind, t.test_date, t.start_time, t.duration_minutes, t.status, s.name AS subject, th.full_name AS teacher,
                            (SELECT COUNT(score) FROM sm_tch_scores sc WHERE sc.test_id = t.id) AS scored
                     FROM sm_tch_tests t JOIN sm_subjects s ON s.id = t.subject_id LEFT JOIN sm_teachers th ON th.id = t.teacher_id
                     WHERE t.class_id = ? AND t.school_year_id = ? ORDER BY t.test_date, t.start_time', [$class->id, $year]);
            }

            return response()->json(['success' => true, 'message' => 'OK', 'data' => [
                'class' => $class, 'today' => date('Y-m-d'), 'exams' => $exams, 'tests' => $tests, 'duties' => $this->assign->duties($tid, $year),
            ]]);
        } catch (DomainException $e) {
            return $this->fail($e);
        }
    }
}
