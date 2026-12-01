<?php

namespace Modules\AcademicContact\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

/**
 * Phần mở rộng của module "Liên hệ & Hỗ trợ" (Giáo vụ) – liên kết tin nhắn với học sinh và 18 GVCN (cn0001–cn0018):
 *   GET  /api/gv/website/inbox-x/directory           danh sách lớp + GVCN + tài khoản GVCN (để chuyển tin)
 *   GET  /api/gv/website/inbox-x/students?q=         tra cứu học sinh theo tên / mã (kèm lớp, GVCN)
 *   POST /api/gv/website/inbox-x/{id}/forward        chuyển tin cho GVCN của một lớp (giao việc + ghi nhật ký)
 *   POST /api/gv/website/inbox-x/{id}/link-student   gắn tin với một học sinh (ghi vào nhật ký xử lý)
 * Nghiệp vụ còn lại (hộp thư, trả lời, mẫu, báo cáo…) dùng GvContactController có sẵn tại /api/gv/website/inbox/*.
 */
class ContactLinkController extends Controller
{
    private function me(Request $r): array
    {
        $s = (array) $r->attributes->get('sm_staff');

        return ['u' => mb_substr((string) ($s['username'] ?? 'staff'), 0, 30), 'n' => mb_substr((string) ($s['name'] ?? $s['full_name'] ?? $s['username'] ?? 'Nhân viên'), 0, 80)];
    }

    private function fail(string $msg, int $code = 422): JsonResponse
    {
        return response()->json(['message' => $msg], $code);
    }

    private function yearId(): int
    {
        $r = DB::selectOne('SELECT id FROM sm_school_years WHERE is_current = 1 ORDER BY id DESC LIMIT 1') ?: DB::selectOne('SELECT id FROM sm_school_years ORDER BY id DESC LIMIT 1');

        return (int) ($r->id ?? 0);
    }

    private function log(int $id, string $kind, string $body, array $me): void
    {
        DB::insert('INSERT INTO sm_contact_events (contact_id, kind, channel, body, actor, actor_name, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?)',
            [$id, $kind, mb_substr($body, 0, 2000), $me['u'], $me['n'], now()->format('Y-m-d H:i:s')]);
    }

    public function directory(): JsonResponse
    {
        $rows = DB::select(
            'SELECT c.id, c.grade, c.name, t.full_name AS teacher,
                    (SELECT sa.username FROM sm_staff_accounts sa WHERE sa.teacher_id = c.homeroom_teacher_id AND sa.role = "homeroom_teacher" AND sa.status = "active" LIMIT 1) AS account
             FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
             WHERE c.school_year_id = ? AND c.status = "active" ORDER BY c.grade, c.name', [$this->yearId()]);

        return response()->json(['data' => $rows]);
    }

    public function students(Request $r): JsonResponse
    {
        $q = trim((string) $r->query('q', ''));
        if (mb_strlen($q) < 2) {
            return response()->json(['data' => []]);
        }
        $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $q) . '%';
        $rows = DB::select(
            'SELECT st.id, st.code, st.full_name, c.id AS class_id, c.name AS class_name, t.full_name AS homeroom,
                    (SELECT sa.username FROM sm_staff_accounts sa WHERE sa.teacher_id = c.homeroom_teacher_id AND sa.role = "homeroom_teacher" AND sa.status = "active" LIMIT 1) AS account
             FROM sm_students st JOIN sm_enrollments e ON e.student_id = st.id AND e.school_year_id = ?
             JOIN sm_classes c ON c.id = e.class_id LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
             WHERE st.full_name LIKE ? OR st.code LIKE ? ORDER BY st.full_name LIMIT 8', [$this->yearId(), $like, $like]);

        return response()->json(['data' => $rows]);
    }

    public function forward(Request $r, int $id): JsonResponse
    {
        $c = DB::selectOne('SELECT id, status FROM sm_contacts WHERE id = ?', [$id]);
        if (! $c) {
            return $this->fail('Không tìm thấy tin nhắn.', 404);
        }
        $class = DB::selectOne(
            'SELECT c.id, c.name, t.full_name AS teacher,
                    (SELECT sa.username FROM sm_staff_accounts sa WHERE sa.teacher_id = c.homeroom_teacher_id AND sa.role = "homeroom_teacher" AND sa.status = "active" LIMIT 1) AS account
             FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE c.id = ? AND c.school_year_id = ?', [(int) $r->input('class_id'), $this->yearId()]);
        if (! $class) {
            return $this->fail('Lớp không hợp lệ.');
        }
        if (! $class->account) {
            return $this->fail("Lớp {$class->name} chưa có tài khoản giáo viên chủ nhiệm đang hoạt động.");
        }
        $me = $this->me($r);
        DB::update('UPDATE sm_contacts SET assigned_to = ?, status = IF(status = "new", "working", status), updated_at = ? WHERE id = ?', [$class->account, now()->format('Y-m-d H:i:s'), $id]);
        $this->log($id, 'assign', "Chuyển cho GVCN {$class->teacher} (lớp {$class->name}, tài khoản {$class->account})", $me);
        $note = trim((string) $r->input('note', ''));
        if ($note !== '') {
            $this->log($id, 'note', 'Gửi kèm GVCN: ' . $note, $me);
        }

        return response()->json(['message' => "Đã chuyển cho GVCN lớp {$class->name}.", 'data' => ['assigned_to' => $class->account, 'teacher' => $class->teacher]]);
    }

    public function linkStudent(Request $r, int $id): JsonResponse
    {
        if (! DB::selectOne('SELECT id FROM sm_contacts WHERE id = ?', [$id])) {
            return $this->fail('Không tìm thấy tin nhắn.', 404);
        }
        $s = DB::selectOne(
            'SELECT st.code, st.full_name, c.name AS class_name, t.full_name AS homeroom
             FROM sm_students st JOIN sm_enrollments e ON e.student_id = st.id AND e.school_year_id = ? JOIN sm_classes c ON c.id = e.class_id
             LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE st.id = ?', [$this->yearId(), (int) $r->input('student_id')]);
        if (! $s) {
            return $this->fail('Không tìm thấy học sinh trong năm học hiện tại.');
        }
        $this->log($id, 'note', "Liên quan học sinh {$s->full_name} ({$s->code}) – lớp {$s->class_name}, GVCN {$s->homeroom}", $this->me($r));

        return response()->json(['message' => 'Đã gắn tin nhắn với học sinh.', 'data' => $s]);
    }
}
