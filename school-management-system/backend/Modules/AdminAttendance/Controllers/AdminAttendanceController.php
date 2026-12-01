<?php

namespace Modules\AdminAttendance\Controllers;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

/**
 * Phần RIÊNG của Admin trong module Điểm danh (phần còn lại dùng chung GvAttendanceController của Ban giám hiệu):
 *  - homeroom : theo dõi 18 GVCN (cn0001–cn0018) – lớp đã điểm danh chưa, sĩ số, tiết đã khóa, đơn nghỉ chờ duyệt
 *  - heatmap  : bản đồ nhiệt tỉ lệ chuyên cần theo lớp × ngày
 *  - remind   : gửi thông báo nhắc điểm danh tới giáo viên
 */
class AdminAttendanceController extends Controller
{
    private const TZ = 'Asia/Ho_Chi_Minh';

    private function today(): string
    {
        return Carbon::now(self::TZ)->toDateString();
    }

    private function date(?string $s): string
    {
        return is_string($s) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) && strtotime($s) !== false ? $s : $this->today();
    }

    private function yearId(): int
    {
        $row = DB::selectOne('SELECT id FROM sm_school_years WHERE is_current = 1 ORDER BY id DESC LIMIT 1') ?: DB::selectOne('SELECT id FROM sm_school_years ORDER BY id DESC LIMIT 1');

        return (int) ($row->id ?? 0);
    }

    private function lateCountsPresent(): bool
    {
        try {
            return (string) (DB::scalar("SELECT v FROM sm_ca_settings WHERE k = 'late_counts_present'") ?? '1') === '1';
        } catch (\Throwable $e) {
            return true;
        }
    }

    /* ---------------------------------------------------------------- */

    public function homeroom(Request $r): JsonResponse
    {
        $date = $this->date($r->query('date'));
        $y = $this->yearId();
        $wd = (int) date('N', strtotime($date)) + 1;     // cùng quy ước thứ với sm_timetable.weekday của BGH
        $from30 = Carbon::parse($date)->subDays(29)->toDateString();
        $late = $this->lateCountsPresent();

        $rows = DB::select(
            'SELECT c.id, c.grade, c.name, c.homeroom_teacher_id, t.full_name AS teacher, t.code AS teacher_code,
                    (SELECT sa.username FROM sm_staff_accounts sa WHERE sa.teacher_id = c.homeroom_teacher_id AND sa.role = "homeroom_teacher" LIMIT 1) AS account,
                    (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) AS students,
                    COALESCE(d.n, 0) AS marked, COALESCE(d.present, 0) AS present, COALESCE(d.late, 0) AS late,
                    COALESCE(d.excused, 0) AS excused, COALESCE(d.unexcused, 0) AS unexcused,
                    COALESCE(m.n, 0) AS n30, COALESCE(m.ok, 0) AS ok30,
                    (SELECT COUNT(*) FROM sm_att_leaves l JOIN sm_enrollments e2 ON e2.student_id = l.student_id AND e2.school_year_id = c.school_year_id
                      WHERE e2.class_id = c.id AND l.status = "pending") AS pending_leaves
             FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
             LEFT JOIN (SELECT e.class_id, COUNT(r.id) n, SUM(r.status = "present") present, SUM(r.status = "late") late,
                               SUM(r.status = "excused") excused, SUM(r.status = "unexcused") unexcused
                        FROM sm_att_records r JOIN sm_enrollments e ON e.student_id = r.student_id AND e.school_year_id = r.school_year_id
                        WHERE r.att_date = ? GROUP BY e.class_id) d ON d.class_id = c.id
             LEFT JOIN (SELECT e.class_id, COUNT(r.id) n, SUM(r.status = "present" OR (? = 1 AND r.status = "late")) ok
                        FROM sm_att_records r JOIN sm_enrollments e ON e.student_id = r.student_id AND e.school_year_id = r.school_year_id
                        WHERE r.att_date BETWEEN ? AND ? GROUP BY e.class_id) m ON m.class_id = c.id
             WHERE c.school_year_id = ? ORDER BY c.grade, c.name', [$date, $late ? 1 : 0, $from30, $date, $y]);

        $lessons = [];
        try {
            foreach (DB::select(
                'SELECT t.class_id, COUNT(*) AS total, COALESCE(SUM(sb.status = "submitted"), 0) AS locked
                 FROM sm_timetable t LEFT JOIN sm_att_submissions sb ON sb.class_subject_id = t.class_subject_id AND sb.period = t.period AND sb.att_date = ?
                 WHERE t.weekday = ? GROUP BY t.class_id', [$date, $wd]) as $x) {
                $lessons[(int) $x->class_id] = [(int) $x->total, (int) $x->locked];
            }
        } catch (\Throwable $e) {
            // chưa có bảng sm_att_submissions → bỏ qua phần tiết học
        }

        $sum = ['classes' => 0, 'marked' => 0, 'students' => 0, 'present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0, 'pending_leaves' => 0];
        $out = [];
        foreach ($rows as $x) {
            $isMarked = (int) $x->marked > 0;
            $sum['classes']++;
            $sum['marked'] += $isMarked ? 1 : 0;
            $sum['students'] += (int) $x->students;
            foreach (['present', 'late', 'excused', 'unexcused'] as $k) {
                $sum[$k] += (int) $x->$k;
            }
            $sum['pending_leaves'] += (int) $x->pending_leaves;
            [$lt, $ll] = $lessons[(int) $x->id] ?? [0, 0];
            $out[] = [
                'id' => (int) $x->id, 'grade' => (int) $x->grade, 'name' => $x->name, 'students' => (int) $x->students,
                'teacher' => $x->teacher, 'teacher_code' => $x->teacher_code, 'account' => $x->account,
                'marked' => $isMarked, 'counts' => ['present' => (int) $x->present, 'late' => (int) $x->late, 'excused' => (int) $x->excused, 'unexcused' => (int) $x->unexcused],
                'rate30' => (int) $x->n30 > 0 ? round((int) $x->ok30 * 100 / (int) $x->n30, 1) : null,
                'pending_leaves' => (int) $x->pending_leaves, 'lessons_total' => $lt, 'lessons_locked' => $ll,
            ];
        }

        return response()->json(['data' => $out, 'summary' => $sum, 'date' => $date, 'is_weekend' => Carbon::parse($date)->isWeekend()]);
    }

    public function heatmap(Request $r): JsonResponse
    {
        $to = $this->date($r->query('to'));
        $from = $this->date($r->query('from') ?: Carbon::parse($to)->subDays(13)->toDateString());
        if ($from > $to) {
            [$from, $to] = [$to, $from];
        }
        if (Carbon::parse($from)->diffInDays(Carbon::parse($to)) > 44) {
            $from = Carbon::parse($to)->subDays(44)->toDateString();
        }
        $y = $this->yearId();
        $late = $this->lateCountsPresent();

        $dates = [];
        for ($d = Carbon::parse($from); $d->toDateString() <= $to; $d->addDay()) {
            if ($d->dayOfWeek !== 0) {                  // bỏ Chủ nhật
                $dates[] = $d->toDateString();
            }
        }
        $cells = [];
        foreach (DB::select(
            'SELECT e.class_id, r.att_date AS d, COUNT(r.id) AS n, SUM(r.status = "present" OR (? = 1 AND r.status = "late")) AS ok
             FROM sm_att_records r JOIN sm_enrollments e ON e.student_id = r.student_id AND e.school_year_id = r.school_year_id
             WHERE e.school_year_id = ? AND r.att_date BETWEEN ? AND ? GROUP BY e.class_id, r.att_date', [$late ? 1 : 0, $y, $from, $to]) as $x) {
            $cells[(int) $x->class_id][substr((string) $x->d, 0, 10)] = (int) $x->n > 0 ? round((int) $x->ok * 100 / (int) $x->n, 1) : null;
        }
        $classes = [];
        foreach (DB::select('SELECT id, grade, name FROM sm_classes WHERE school_year_id = ? ORDER BY grade, name', [$y]) as $c) {
            $classes[] = ['id' => (int) $c->id, 'grade' => (int) $c->grade, 'name' => $c->name, 'cells' => (object) ($cells[(int) $c->id] ?? [])];
        }

        return response()->json(['data' => ['dates' => $dates, 'classes' => $classes, 'from' => $from, 'to' => $to]]);
    }

    /** Gửi thông báo nhắc: kind = homeroom (lớp chưa điểm danh ngày) | teachers (tiết đã qua chưa nộp / chưa khóa). */
    public function remind(Request $r): JsonResponse
    {
        $d = $r->validate(['kind' => 'required|in:homeroom,teachers', 'date' => 'nullable|date_format:Y-m-d', 'message' => 'nullable|string|max:500']);
        $date = $this->date($d['date'] ?? null);
        $y = $this->yearId();
        $vn = Carbon::parse($date)->format('d/m/Y');

        if ($d['kind'] === 'homeroom') {
            $names = array_column(DB::select(
                'SELECT c.name FROM sm_classes c WHERE c.school_year_id = ? AND NOT EXISTS (
                    SELECT 1 FROM sm_att_records r JOIN sm_enrollments e ON e.student_id = r.student_id AND e.school_year_id = r.school_year_id
                    WHERE e.class_id = c.id AND r.att_date = ?) ORDER BY c.grade, c.name', [$y, $date]), 'name');
            $title = "Nhắc điểm danh ngày {$vn}";
            $body = $names ? 'Các lớp chưa điểm danh: ' . implode(', ', $names) . '. Giáo viên chủ nhiệm vui lòng hoàn tất điểm danh trong ngày.' : '';
        } else {
            $wd = (int) date('N', strtotime($date)) + 1;
            $nowHm = Carbon::now(self::TZ)->format('H:i:s');
            $rows = DB::select(
                'SELECT tc.full_name AS teacher, COUNT(*) AS n
                 FROM sm_timetable t JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ?
                 LEFT JOIN sm_teachers tc ON tc.id = cs.teacher_id LEFT JOIN sm_periods p ON p.id = t.period
                 LEFT JOIN sm_att_submissions sb ON sb.class_subject_id = cs.id AND sb.period = t.period AND sb.att_date = ?
                 WHERE t.weekday = ? AND (sb.status IS NULL OR sb.status <> "submitted") AND (? < ? OR p.end_time IS NULL OR p.end_time < ?)
                 GROUP BY tc.id, tc.full_name ORDER BY n DESC LIMIT 30', [$y, $date, $wd, $date, $this->today(), $nowHm]);
            $list = array_map(fn ($x) => ($x->teacher ?: 'Chưa phân công') . " ({$x->n} tiết)", $rows);
            $names = $list;
            $title = "Nhắc nộp điểm danh tiết học ngày {$vn}";
            $body = $list ? 'Giáo viên chưa nộp điểm danh: ' . implode(', ', array_slice($list, 0, 12)) . (count($list) > 12 ? '…' : '') . '. Vui lòng hoàn tất và gửi điểm danh.' : '';
        }

        if (! $names) {
            return response()->json(['success' => false, 'message' => 'Không có đối tượng nào cần nhắc cho ngày này.'], 422);
        }
        if (! empty($d['message'])) {
            $body = trim($d['message']) . "\n" . $body;
        }
        $u = $r->user();
        DB::insert('INSERT INTO sm_notifications (title, body, type, priority, audience, sender_id, sender_name, created_at) VALUES (?, ?, "attendance", "high", "staff", ?, ?, ?)',
            [$title, $body, $u?->id, $u?->name ?? 'Quản trị hệ thống', now()]);
        DB::insert('INSERT INTO sm_ca_history (kind, class_id, student_id, att_date, summary, actor, actor_name, created_at) VALUES ("remind", NULL, NULL, ?, ?, ?, ?, ?)',
            [$date, mb_substr($title . ': ' . count($names) . ($d['kind'] === 'homeroom' ? ' lớp' : ' giáo viên'), 0, 255), mb_substr((string) ($u->username ?? $u->email ?? 'admin'), 0, 40), mb_substr((string) ($u->name ?? 'Quản trị'), 0, 80), now()]);

        return response()->json(['success' => true, 'message' => 'Đã gửi thông báo nhắc tới giáo viên.', 'data' => ['count' => count($names), 'items' => array_slice($names, 0, 30)]]);
    }
}
