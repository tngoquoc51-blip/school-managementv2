<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Api\LessonAttendanceStaffController;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Cổng giáo viên – DASHBOARD (dữ liệu thật từ SQL).
 * Đường dẫn: /api/gv/teacher/dash/...
 *
 *  GET    dash/summary          Toàn bộ số liệu trang tổng quan (1 request)
 *  GET    dash/class/{id}       Chi tiết 1 lớp: học sinh, điểm TBM, chuyên cần, cảnh báo
 *  GET    dash/todos            Việc cần làm cá nhân
 *  POST   dash/todos            Thêm việc  {title, due_date?, priority?}
 *  POST   dash/todos/{id}/toggle  Đánh dấu xong / chưa xong
 *  DELETE dash/todos/{id}       Xóa việc
 *  POST   dash/notices/{id}/read  Đánh dấu đã đọc thông báo (sm_nt_items)
 *
 * Bảng dùng sẵn: sm_teachers, sm_classes, sm_class_subjects, sm_timetable, sm_periods, sm_enrollments,
 *   sm_students, sm_grades, sm_grade_windows, sm_att_lessons, sm_att_submissions, sm_lesson_logs,
 *   sm_lesson_plans, sm_homework, sm_att_leaves, sm_tt_requests, sm_nt_items, sm_nt_state,
 *   sm_meetings, sm_meeting_attendees, sm_ev_observations, sm_conduct.
 * Bảng mới (tự tạo lần đầu): sm_tdash_todos.
 */
class TeacherDashboardController extends LessonAttendanceStaffController
{
    private const TZ = 'Asia/Ho_Chi_Minh';
    private const ADMIN = ['academic', 'principal', 'vice_principal', 'super_admin'];

    /* ---------- tiện ích ---------- */
    private function now(): Carbon { return Carbon::now(self::TZ); }
    private function utc(): string { return now()->format('Y-m-d H:i:s'); }
    private function hm($t): ?string { return $t ? substr((string) $t, 0, 5) : null; }
    private function f1($v): ?float { return $v === null ? null : round((float) $v, 1); }
    private function pct($a, $b): ?float { return $b > 0 ? round($a * 100 / $b, 1) : null; }
    private function yearId(): int
    {
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->value('id') ?: DB::table('sm_school_years')->max('id'));
    }

    /** [$staff, $teacherId] – giáo viên xem dữ liệu của chính mình; BGH có thể truyền ?teacher_id= để xem thử */
    private function who(Request $r): array
    {
        $st = $this->staff($r);
        $own = (int) ($st->teacher_id ?? 0);
        $isTeacher = in_array($st->role ?? '', ['teacher', 'homeroom_teacher'], true);
        $admin = in_array($st->role ?? '', self::ADMIN, true);
        $tid = $isTeacher ? $own : ((int) $r->query('teacher_id', 0) ?: $own);
        abort_unless($tid > 0 || $admin, 403, 'Tài khoản này chưa được liên kết với giáo viên nào.');
        abort_unless($tid > 0, 422, 'Phiên đăng nhập hiện tại là tài khoản Giáo vụ / Ban giám hiệu, không phải tài khoản giáo viên. Hãy đăng xuất và đăng nhập lại bằng tài khoản giáo viên (nếu đang mở cổng Giáo vụ ở tab khác, hãy dùng cửa sổ ẩn danh).');
        return [$st, $tid];
    }

    private function safe(callable $fn, $fallback = null)
    {
        try { return $fn(); } catch (\Throwable $e) { return $fallback; }
    }

    private function semester(int $year, int $tid): int
    {
        $cur = $this->safe(fn () => (int) DB::table('sm_semesters')->where('school_year_id', $year)->where('is_current', 1)->value('code'), 0);
        $sem = $cur ?: 1;
        $has = DB::table('sm_grades')->where('teacher_id', $tid)->where('school_year_id', $year)->where('semester', $sem)->exists();
        if (!$has) {
            $alt = (int) DB::table('sm_grades')->where('teacher_id', $tid)->where('school_year_id', $year)->max('semester');
            if ($alt) $sem = $alt;
        }
        return $sem;
    }

    private function periods(): array
    {
        $o = [];
        foreach (DB::select('SELECT id, start_time, end_time FROM sm_periods ORDER BY id') as $p)
            $o[(int) $p->id] = ['start' => $this->hm($p->start_time), 'end' => $this->hm($p->end_time)];
        return $o;
    }

    /** Tất cả tiết dạy trong tuần của giáo viên (năm học hiện tại) */
    private function slots(int $tid, int $year): array
    {
        return DB::select("SELECT t.weekday, t.period, cs.id cs_id, c.id class_id, c.name class_name, c.grade, c.room,
                s.id subject_id, s.name subject,
                (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) total
            FROM sm_timetable t
            JOIN sm_class_subjects cs ON cs.id = t.class_subject_id
            JOIN sm_classes c ON c.id = cs.class_id
            JOIN sm_subjects s ON s.id = cs.subject_id
            WHERE cs.teacher_id = ? AND c.school_year_id = ?
            ORDER BY t.weekday, t.period", [$tid, $year]);
    }

    /* =========================================================
     *  GET dash/summary
     * ========================================================= */
    public function summary(Request $r)
    {
        [, $tid] = $this->who($r);
        $now = $this->now();
        $today = $now->toDateString();
        $hmNow = $now->format('H:i');
        $wd = (int) $now->format('N') + 1;           // 2..7 = thứ 2..thứ 7, 8 = Chủ nhật
        $year = $this->yearId();
        $yearRow = DB::table('sm_school_years')->where('id', $year)->first();
        $sem = $this->semester($year, $tid);
        $per = $this->periods();
        $slots = $this->slots($tid, $year);

        /* ---- hồ sơ giáo viên ---- */
        $t = DB::table('sm_teachers as t')->leftJoin('sm_subjects as s', 's.id', '=', 't.main_subject_id')
            ->where('t.id', $tid)->first(['t.id', 't.code', 't.full_name', 't.position', 't.email', 't.phone', 's.name as subject']);
        $homeroom = DB::table('sm_classes')->where('homeroom_teacher_id', $tid)->where('school_year_id', $year)
            ->get(['id', 'name', 'grade', 'room'])->all();

        /* ---- thời khóa biểu hôm nay + trạng thái điểm danh / sổ đầu bài ---- */
        $from7 = $now->copy()->subDays(6)->toDateString();
        $att = $this->safe(fn () => $this->attKeys($tid, $from7, $today), []);
        $logs = $this->safe(fn () => $this->logKeys($tid, $from7, $today), []);

        $todayRows = [];
        foreach ($slots as $s) {
            if ((int) $s->weekday !== $wd) continue;
            $p = $per[(int) $s->period] ?? ['start' => null, 'end' => null];
            $phase = !$p['start'] ? 'upcoming' : ($hmNow < $p['start'] ? 'upcoming' : ($hmNow <= $p['end'] ? 'ongoing' : 'ended'));
            $k = "{$s->cs_id}|{$today}|{$s->period}";
            $todayRows[] = [
                'period' => (int) $s->period, 'start' => $p['start'], 'end' => $p['end'], 'phase' => $phase,
                'class_id' => (int) $s->class_id, 'class_name' => $s->class_name, 'grade' => (int) $s->grade,
                'subject' => $s->subject, 'room' => $s->room, 'students' => (int) $s->total, 'cs_id' => (int) $s->cs_id,
                'att' => ($att[$k] ?? null) ?: ['marked' => 0, 'locked' => false],
                'logged' => isset($logs["{$s->class_id}|{$today}|{$s->period}"]),
            ];
        }
        $remaining = count(array_filter($todayRows, fn ($x) => $x['phase'] !== 'ended'));

        /* ---- tiết đã qua trong 7 ngày nhưng chưa điểm danh / chưa ghi sổ ---- */
        $missingAtt = []; $missingLog = [];
        for ($i = 0; $i < 7; $i++) {
            $d = $now->copy()->subDays($i); $ds = $d->toDateString(); $w = (int) $d->format('N') + 1;
            foreach ($slots as $s) {
                if ((int) $s->weekday !== $w) continue;
                $p = $per[(int) $s->period] ?? ['start' => null, 'end' => null];
                if ($i === 0 && (!$p['end'] || $hmNow <= $p['end'])) continue;   // tiết hôm nay chưa kết thúc
                $row = ['date' => $ds, 'period' => (int) $s->period, 'class_id' => (int) $s->class_id, 'class_name' => $s->class_name, 'subject' => $s->subject, 'cs_id' => (int) $s->cs_id];
                $a = $att["{$s->cs_id}|{$ds}|{$s->period}"] ?? null;
                if (!$a || !$a['locked']) $missingAtt[] = $row + ['marked' => $a['marked'] ?? 0];
                if (!isset($logs["{$s->class_id}|{$ds}|{$s->period}"])) $missingLog[] = $row;
            }
        }

        /* ---- tuần này: số tiết theo thứ ---- */
        $week = array_fill(2, 6, 0);
        foreach ($slots as $s) if ($s->weekday >= 2 && $s->weekday <= 7) $week[(int) $s->weekday]++;
        $weekTotal = array_sum($week);

        /* ---- lớp đang dạy + điểm + chuyên cần ---- */
        $classes = [];
        foreach ($slots as $s) {
            $cid = (int) $s->class_id;
            if (!isset($classes[$cid])) $classes[$cid] = ['id' => $cid, 'name' => $s->class_name, 'grade' => (int) $s->grade, 'room' => $s->room, 'students' => (int) $s->total, 'periods' => 0, 'subject' => $s->subject];
            $classes[$cid]['periods']++;
        }
        $gr = [];
        foreach (DB::select('SELECT class_id, COUNT(*) n, AVG(tbm) av, SUM(tbm >= 8) good, SUM(tbm >= 5 AND tbm < 8) fair, SUM(tbm < 5) weak,
                SUM(gk IS NULL OR ck IS NULL OR tx1 IS NULL OR tx2 IS NULL) missing, MAX(updated_at) last_upd
            FROM sm_grades WHERE teacher_id = ? AND school_year_id = ? AND semester = ? GROUP BY class_id', [$tid, $year, $sem]) as $g) $gr[(int) $g->class_id] = $g;

        $from30 = $now->copy()->subDays(29)->toDateString();
        $ar = [];
        foreach (DB::select("SELECT l.class_id, COUNT(*) n, SUM(l.status IN ('present','late')) ok, SUM(l.status = 'unexcused') un, SUM(l.status = 'excused') ex
            FROM sm_att_lessons l JOIN sm_class_subjects cs ON cs.id = l.class_subject_id
            WHERE cs.teacher_id = ? AND l.att_date BETWEEN ? AND ? GROUP BY l.class_id", [$tid, $from30, $today]) as $a) $ar[(int) $a->class_id] = $a;

        $classList = []; $sumN = 0; $sumAvg = 0; $gradeMissingGroups = 0; $good = 0; $weak = 0; $nGr = 0;
        foreach ($classes as $cid => $c) {
            $g = $gr[$cid] ?? null; $a = $ar[$cid] ?? null;
            $c['gpa'] = $g ? $this->f1($g->av) : null;
            $c['good_pct'] = $g ? $this->pct($g->good, $g->n) : null;
            $c['weak_pct'] = $g ? $this->pct($g->weak, $g->n) : null;
            $c['grade_missing'] = $g ? (int) $g->missing : 0;
            $c['grade_done_pct'] = $g ? $this->pct($g->n - $g->missing, $g->n) : null;
            $c['att_rate'] = $a ? $this->pct($a->ok, $a->n) : null;
            $c['unexcused'] = $a ? (int) $a->un : 0;
            $c['homeroom'] = collect($homeroom)->contains(fn ($h) => (int) $h->id === $cid);
            if ($g) { $sumN += $g->n; $sumAvg += $g->av * $g->n; $good += $g->good; $weak += $g->weak; $nGr += $g->n; if ($g->missing > 0) $gradeMissingGroups++; }
            $classList[] = $c;
        }
        usort($classList, fn ($x, $y) => [$y['homeroom'], $x['grade'], $x['name']] <=> [$x['homeroom'], $y['grade'], $y['name']]);
        $studentsTaught = (int) DB::table('sm_enrollments')->whereIn('class_id', array_keys($classes) ?: [0])->where('school_year_id', $year)->count();
        $gradeWin = $this->safe(fn () => DB::table('sm_grade_windows')->where('school_year_id', $year)->where('semester', $sem)->orderByDesc('id')->first(['status', 'opened_at', 'closes_at', 'note']));

        /* ---- chuyên cần 7 ngày gần nhất ---- */
        $trend = [];
        for ($i = 6; $i >= 0; $i--) { $d = $now->copy()->subDays($i)->toDateString(); $trend[$d] = ['date' => $d, 'present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0]; }
        foreach (DB::select("SELECT l.att_date d, l.status s, COUNT(*) n FROM sm_att_lessons l JOIN sm_class_subjects cs ON cs.id = l.class_subject_id
            WHERE cs.teacher_id = ? AND l.att_date BETWEEN ? AND ? GROUP BY l.att_date, l.status", [$tid, $from7, $today]) as $x)
            if (isset($trend[$x->d])) $trend[$x->d][$x->s] = (int) $x->n;

        /* ---- học sinh cần chú ý (dữ liệu thật của từng học sinh, không trùng lặp) ---- */
        $ids = array_keys($classes) ?: [0];
        $in = implode(',', array_fill(0, count($ids), '?'));
        $lowGrade = DB::select("SELECT st.id, st.code, st.full_name, c.name class_name, c.id class_id, g.tbm, g.tx1, g.tx2, g.gk, g.ck
            FROM sm_grades g JOIN sm_students st ON st.id = g.student_id JOIN sm_classes c ON c.id = g.class_id
            WHERE g.teacher_id = ? AND g.school_year_id = ? AND g.semester = ? AND g.tbm IS NOT NULL AND g.tbm < 5
            ORDER BY g.tbm ASC, st.full_name LIMIT 8", [$tid, $year, $sem]);
        $absent = DB::select("SELECT st.id, st.code, st.full_name, c.name class_name, c.id class_id, SUM(l.status = 'unexcused') un, SUM(l.status = 'late') late, COUNT(*) n
            FROM sm_att_lessons l JOIN sm_class_subjects cs ON cs.id = l.class_subject_id
            JOIN sm_students st ON st.id = l.student_id JOIN sm_classes c ON c.id = l.class_id
            WHERE cs.teacher_id = ? AND l.att_date BETWEEN ? AND ? AND l.status IN ('unexcused','late')
            GROUP BY st.id, st.code, st.full_name, c.name, c.id HAVING un >= 2 ORDER BY un DESC, late DESC LIMIT 8", [$tid, $from30, $today]);

        /* ---- kế hoạch bài dạy ---- */
        $plans = ['pending' => 0, 'approved' => 0, 'rejected' => 0, 'revision' => 0];
        foreach (DB::select('SELECT status, COUNT(*) n FROM sm_lesson_plans WHERE teacher_id = ? GROUP BY status', [$tid]) as $p) $plans[$p->status] = (int) $p->n;
        $planRecent = DB::select('SELECT id, title, status, week_no, review_note, updated_at FROM sm_lesson_plans WHERE teacher_id = ? ORDER BY updated_at DESC LIMIT 4', [$tid]);

        /* ---- bài tập ---- */
        $hw = $this->safe(fn () => DB::selectOne("SELECT SUM(h.due_at >= ?) open_n, SUM(h.due_at >= ? AND h.due_at < ?) soon_n, COUNT(*) total
            FROM sm_homework h JOIN sm_class_subjects cs ON cs.id = h.class_subject_id WHERE cs.teacher_id = ? AND h.status = 'published'",
            [$now->format('Y-m-d H:i:s'), $now->format('Y-m-d H:i:s'), $now->copy()->addDays(3)->format('Y-m-d H:i:s'), $tid]));

        /* ---- đơn xin nghỉ của lớp chủ nhiệm ---- */
        $leaves = []; $leaveCount = 0;
        if ($homeroom) {
            $hids = array_map(fn ($h) => (int) $h->id, $homeroom);
            $inh = implode(',', array_fill(0, count($hids), '?'));
            $q = DB::select("SELECT lr.id, lr.leave_type, lr.from_date, lr.to_date, lr.reason, lr.created_at, st.full_name, st.code, c.name class_name
                FROM sm_att_leaves lr JOIN sm_students st ON st.id = lr.student_id
                JOIN sm_enrollments e ON e.student_id = st.id AND e.school_year_id = ? JOIN sm_classes c ON c.id = e.class_id
                WHERE lr.status = 'pending' AND e.class_id IN ($inh) ORDER BY lr.created_at DESC", array_merge([$year], $hids));
            $leaveCount = count($q); $leaves = array_slice($q, 0, 5);
        }

        /* ---- chủ nhiệm: tổng quan lớp ---- */
        $hr = null;
        if ($homeroom) {
            $h = $homeroom[0];
            $gen = DB::selectOne("SELECT COUNT(*) n, SUM(st.gender = 'Nam') nam, SUM(st.gender <> 'Nam') nu FROM sm_enrollments e JOIN sm_students st ON st.id = e.student_id WHERE e.class_id = ? AND e.school_year_id = ?", [$h->id, $year]);
            $gpa = DB::selectOne('SELECT AVG(tbm) av FROM sm_grades WHERE class_id = ? AND school_year_id = ? AND semester = ? AND tbm IS NOT NULL', [$h->id, $year, $sem]);
            $day = $this->safe(fn () => DB::selectOne("SELECT COUNT(*) n, SUM(status IN ('present','late')) ok, SUM(status='unexcused') un, SUM(status='excused') ex FROM sm_att_records WHERE class_id = ? AND att_date = ?", [$h->id, $today]));
            $hr = ['class_id' => (int) $h->id, 'name' => $h->name, 'room' => $h->room, 'students' => (int) $gen->n, 'male' => (int) $gen->nam, 'female' => (int) $gen->nu,
                'gpa' => $this->f1($gpa->av ?? null), 'today' => $day && $day->n ? ['present' => (int) $day->ok, 'unexcused' => (int) $day->un, 'excused' => (int) $day->ex, 'total' => (int) $day->n] : null];
        }

        /* ---- yêu cầu đổi tiết / dạy bù ---- */
        $ttr = $this->safe(fn () => DB::select("SELECT status, COUNT(*) n FROM sm_tt_requests WHERE teacher_id = ? GROUP BY status", [$tid]), []);
        $ttReq = ['pending' => 0, 'approved' => 0, 'rejected' => 0]; foreach ($ttr as $x) if (isset($ttReq[$x->status])) $ttReq[$x->status] = (int) $x->n;

        /* ---- thông báo ---- */
        $notices = $this->safe(fn () => $this->notices($tid), ['unread' => 0, 'items' => []]);

        /* ---- họp & dự giờ sắp tới ---- */
        $staffIds = $this->safe(fn () => DB::table('sm_staff_accounts')->where('teacher_id', $tid)->pluck('id')->all(), []);
        $meetings = $staffIds ? $this->safe(fn () => DB::select("SELECT m.id, m.title, m.starts_at, m.ends_at, m.location, m.room_name, m.mode, m.status
            FROM sm_meetings m JOIN sm_meeting_attendees a ON a.meeting_id = m.id WHERE a.staff_id IN (" . implode(',', array_map('intval', $staffIds)) . ")
            AND m.deleted_at IS NULL AND m.starts_at >= ? AND m.status <> 'cancelled' ORDER BY m.starts_at LIMIT 4", [$now->format('Y-m-d H:i:s')]), []) : [];
        $obs = $this->safe(fn () => DB::select("SELECT o.id, o.observed_on, o.period, o.topic, o.status, c.name class_name, s.name subject
            FROM sm_ev_observations o LEFT JOIN sm_classes c ON c.id = o.class_id LEFT JOIN sm_subjects s ON s.id = o.subject_id
            WHERE o.teacher_id = ? AND o.observed_on >= ? ORDER BY o.observed_on LIMIT 3", [$tid, $today]), []);

        /* ---- việc cần làm tổng hợp ---- */
        $todo = [];
        if ($missingAtt) $todo[] = ['key' => 'att', 'level' => 'high', 'title' => count($missingAtt) . ' tiết chưa nộp điểm danh', 'meta' => '7 ngày gần nhất', 'href' => '/teacher/attendance'];
        if ($missingLog) $todo[] = ['key' => 'log', 'level' => 'mid', 'title' => count($missingLog) . ' tiết chưa ghi sổ đầu bài', 'meta' => '7 ngày gần nhất', 'href' => '/teacher/lesson-log'];
        if ($gradeMissingGroups) $todo[] = ['key' => 'grade', 'level' => ($gradeWin && $gradeWin->status === 'open') ? 'high' : 'mid', 'title' => $gradeMissingGroups . ' lớp chưa nhập đủ điểm', 'meta' => 'Học kỳ ' . $sem, 'href' => '/teacher/grades'];
        if ($leaveCount) $todo[] = ['key' => 'leave', 'level' => 'mid', 'title' => $leaveCount . ' đơn xin nghỉ chờ duyệt', 'meta' => 'Lớp chủ nhiệm', 'href' => '/teacher/classes'];
        if ($plans['revision'] || $plans['rejected']) $todo[] = ['key' => 'plan', 'level' => 'mid', 'title' => ($plans['revision'] + $plans['rejected']) . ' kế hoạch bài dạy cần chỉnh sửa', 'meta' => 'BGH yêu cầu', 'href' => '/teacher/lesson-plan'];
        if ($notices['unread']) $todo[] = ['key' => 'notice', 'level' => 'low', 'title' => $notices['unread'] . ' thông báo chưa đọc', 'meta' => 'Từ nhà trường', 'href' => '/teacher/notifications'];

        return response()->json(['status' => 'success', 'data' => [
            'generated_at' => $now->toIso8601String(),
            'today' => $today, 'weekday' => $wd,
            'school_year' => $yearRow ? $yearRow->label : null, 'semester' => $sem,
            'teacher' => $t,
            'homeroom' => $hr,
            'kpi' => [
                'classes' => count($classes), 'students' => $studentsTaught,
                'periods_today' => count($todayRows), 'periods_left' => $remaining, 'periods_week' => $weekTotal,
                'gpa' => $sumN ? $this->f1($sumAvg / $sumN) : null, 'good_pct' => $this->pct($good, $nGr), 'weak_pct' => $this->pct($weak, $nGr),
                'grade_missing_groups' => $gradeMissingGroups, 'missing_att' => count($missingAtt), 'missing_log' => count($missingLog),
                'notices_unread' => $notices['unread'], 'leaves_pending' => $leaveCount,
            ],
            'today_schedule' => $todayRows,
            'week_load' => array_values($week),
            'classes' => $classList,
            'grade_window' => $gradeWin,
            'attendance_trend' => array_values($trend),
            'missing_attendance' => array_slice($missingAtt, 0, 8),
            'missing_logs' => array_slice($missingLog, 0, 8),
            'watch' => ['low_grade' => $lowGrade, 'absent' => $absent],
            'plans' => ['count' => $plans, 'recent' => $planRecent],
            'homework' => $hw ? ['open' => (int) $hw->open_n, 'soon' => (int) $hw->soon_n, 'total' => (int) $hw->total] : null,
            'leaves' => $leaves,
            'tt_requests' => $ttReq,
            'notices' => $notices,
            'meetings' => $meetings, 'observations' => $obs,
            'todo' => $todo,
            'personal_todos' => $this->safe(fn () => $this->todoList($tid), []),
        ]]);
    }

    /* ---- dữ liệu phụ cho summary ---- */
    private function attKeys(int $tid, string $from, string $to): array
    {
        $out = [];
        foreach (DB::select('SELECT l.class_subject_id cs, l.att_date d, l.period p, COUNT(*) n FROM sm_att_lessons l JOIN sm_class_subjects c ON c.id = l.class_subject_id
            WHERE c.teacher_id = ? AND l.att_date BETWEEN ? AND ? GROUP BY l.class_subject_id, l.att_date, l.period', [$tid, $from, $to]) as $m)
            $out["{$m->cs}|{$m->d}|{$m->p}"] = ['marked' => (int) $m->n, 'locked' => false];
        foreach (DB::select('SELECT class_subject_id cs, att_date d, period p, status FROM sm_att_submissions WHERE teacher_id = ? AND att_date BETWEEN ? AND ?', [$tid, $from, $to]) as $s) {
            $k = "{$s->cs}|{$s->d}|{$s->p}";
            $out[$k] = ['marked' => $out[$k]['marked'] ?? 0, 'locked' => $s->status === 'submitted'];
        }
        return $out;
    }

    private function logKeys(int $tid, string $from, string $to): array
    {
        $o = [];
        foreach (DB::select('SELECT class_id, lesson_date d, period p FROM sm_lesson_logs WHERE teacher_id = ? AND lesson_date BETWEEN ? AND ?', [$tid, $from, $to]) as $x)
            $o["{$x->class_id}|{$x->d}|{$x->p}"] = true;
        return $o;
    }

    private function notices(int $tid): array
    {
        $now = $this->utc();
        $rows = DB::select("SELECT i.id, i.kind, i.priority, i.title, i.body, i.link, i.sender_name, i.pinned, i.created_at, s.read_at
            FROM sm_nt_items i LEFT JOIN sm_nt_state s ON s.teacher_id = ? AND s.item_key = CONCAT('i:', i.id)
            WHERE i.status = 'active' AND i.kind <> 'reminder' AND (i.expires_at IS NULL OR i.expires_at > ?)
              AND (i.audience = 'all' OR (i.audience IN ('teacher','self') AND i.teacher_id = ?))
              AND (s.archived_at IS NULL)
            ORDER BY i.pinned DESC, i.created_at DESC, i.id DESC LIMIT 40", [$tid, $now, $tid]);
        $unread = 0; $items = [];
        foreach ($rows as $x) {
            if (!$x->read_at) $unread++;
            if (count($items) < 5) $items[] = ['id' => (int) $x->id, 'kind' => $x->kind, 'priority' => $x->priority, 'title' => $x->title, 'body' => mb_strimwidth((string) $x->body, 0, 140, '…'),
                'link' => $x->link, 'sender' => $x->sender_name ?: 'Nhà trường', 'pinned' => (bool) $x->pinned, 'created_at' => $x->created_at, 'read' => (bool) $x->read_at];
        }
        return ['unread' => $unread, 'items' => $items];
    }

    /* =========================================================
     *  POST dash/notices/{id}/read
     * ========================================================= */
    public function noticeRead(Request $r, int $id)
    {
        [, $tid] = $this->who($r);
        $key = 'i:' . $id; $now = $this->utc();
        $row = DB::table('sm_nt_state')->where('teacher_id', $tid)->where('item_key', $key)->first();
        if ($row) DB::table('sm_nt_state')->where('id', $row->id)->update(['read_at' => $row->read_at ?: $now, 'updated_at' => $now]);
        else DB::table('sm_nt_state')->insert(['teacher_id' => $tid, 'item_key' => $key, 'read_at' => $now, 'starred' => 0, 'archived_at' => null, 'snooze_until' => null, 'updated_at' => $now]);
        return response()->json(['status' => 'success', 'data' => $this->notices($tid)]);
    }

    /* =========================================================
     *  GET dash/class/{id}  – chi tiết 1 lớp
     * ========================================================= */
    public function classDetail(Request $r, int $id)
    {
        [, $tid] = $this->who($r);
        $year = $this->yearId(); $sem = $this->semester($year, $tid);
        $class = DB::table('sm_classes as c')->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
            ->where('c.id', $id)->where('c.school_year_id', $year)->first(['c.id', 'c.name', 'c.grade', 'c.room', 'c.homeroom_teacher_id', 't.full_name as homeroom_name']);
        abort_unless($class, 404, 'Không tìm thấy lớp.');
        $teaches = DB::table('sm_class_subjects')->where('class_id', $id)->where('teacher_id', $tid)->exists();
        abort_unless($teaches || (int) $class->homeroom_teacher_id === $tid, 403, 'Bạn không dạy hoặc chủ nhiệm lớp này.');

        $from30 = $this->now()->subDays(29)->toDateString(); $today = $this->now()->toDateString();
        $rows = DB::select("SELECT st.id, st.code, st.full_name, st.gender, st.birth_date,
                g.tx1, g.tx2, g.tx3, g.tx4, g.gk, g.ck, g.tbm, g.assessment,
                (SELECT COUNT(*) FROM sm_att_lessons l JOIN sm_class_subjects cs ON cs.id = l.class_subject_id WHERE l.student_id = st.id AND cs.teacher_id = ? AND l.att_date BETWEEN ? AND ?) att_n,
                (SELECT COUNT(*) FROM sm_att_lessons l JOIN sm_class_subjects cs ON cs.id = l.class_subject_id WHERE l.student_id = st.id AND cs.teacher_id = ? AND l.att_date BETWEEN ? AND ? AND l.status = 'unexcused') un,
                (SELECT COUNT(*) FROM sm_att_lessons l JOIN sm_class_subjects cs ON cs.id = l.class_subject_id WHERE l.student_id = st.id AND cs.teacher_id = ? AND l.att_date BETWEEN ? AND ? AND l.status = 'excused') ex,
                (SELECT COUNT(*) FROM sm_att_lessons l JOIN sm_class_subjects cs ON cs.id = l.class_subject_id WHERE l.student_id = st.id AND cs.teacher_id = ? AND l.att_date BETWEEN ? AND ? AND l.status = 'late') late
            FROM sm_enrollments e JOIN sm_students st ON st.id = e.student_id
            LEFT JOIN sm_grades g ON g.student_id = st.id AND g.class_id = e.class_id AND g.teacher_id = ? AND g.school_year_id = e.school_year_id AND g.semester = ?
            WHERE e.class_id = ? AND e.school_year_id = ? ORDER BY st.code",
            [$tid, $from30, $today, $tid, $from30, $today, $tid, $from30, $today, $tid, $from30, $today, $tid, $sem, $id, $year]);

        $students = []; $dist = ['gioi' => 0, 'kha' => 0, 'tb' => 0, 'yeu' => 0, 'chua' => 0]; $sum = 0; $n = 0;
        foreach ($rows as $x) {
            $tbm = $x->tbm === null ? null : (float) $x->tbm;
            if ($tbm === null) $dist['chua']++; else { $n++; $sum += $tbm; if ($tbm >= 8) $dist['gioi']++; elseif ($tbm >= 6.5) $dist['kha']++; elseif ($tbm >= 5) $dist['tb']++; else $dist['yeu']++; }
            $risk = [];
            if ($tbm !== null && $tbm < 5) $risk[] = 'Điểm TBM dưới 5';
            if ((int) $x->un >= 2) $risk[] = 'Vắng không phép ' . (int) $x->un . ' tiết/30 ngày';
            if ((int) $x->late >= 3) $risk[] = 'Đi muộn ' . (int) $x->late . ' lần';
            $students[] = ['id' => (int) $x->id, 'code' => $x->code, 'name' => $x->full_name, 'gender' => $x->gender, 'birth_date' => $x->birth_date,
                'tx1' => $this->f1($x->tx1), 'tx2' => $this->f1($x->tx2), 'tx3' => $this->f1($x->tx3), 'tx4' => $this->f1($x->tx4), 'gk' => $this->f1($x->gk), 'ck' => $this->f1($x->ck), 'tbm' => $this->f1($tbm),
                'att_rate' => $x->att_n ? $this->pct($x->att_n - $x->un - $x->ex, $x->att_n) : null, 'unexcused' => (int) $x->un, 'late' => (int) $x->late, 'risk' => $risk];
        }
        $subjects = DB::select('SELECT s.name FROM sm_class_subjects cs JOIN sm_subjects s ON s.id = cs.subject_id WHERE cs.class_id = ? AND cs.teacher_id = ?', [$id, $tid]);
        return response()->json(['status' => 'success', 'data' => [
            'class' => $class, 'semester' => $sem, 'subjects' => array_map(fn ($s) => $s->name, $subjects),
            'summary' => ['students' => count($students), 'gpa' => $n ? round($sum / $n, 2) : null, 'dist' => $dist, 'at_risk' => count(array_filter($students, fn ($s) => $s['risk']))],
            'students' => $students,
        ]]);
    }

    /* =========================================================
     *  Việc cần làm cá nhân  (bảng sm_tdash_todos)
     * ========================================================= */
    private function ensureTodoTable(): void
    {
        if (Schema::hasTable('sm_tdash_todos')) return;
        Schema::create('sm_tdash_todos', function ($t) {
            $t->bigIncrements('id');
            $t->unsignedInteger('teacher_id')->index();
            $t->string('title', 200);
            $t->date('due_date')->nullable();
            $t->string('priority', 8)->default('normal');
            $t->dateTime('done_at')->nullable();
            $t->dateTime('created_at')->nullable();
        });
    }

    private function todoList(int $tid): array
    {
        $this->ensureTodoTable();
        return DB::table('sm_tdash_todos')->where('teacher_id', $tid)->orderByRaw('done_at IS NOT NULL')->orderByRaw('due_date IS NULL')->orderBy('due_date')->orderByDesc('id')->limit(30)
            ->get()->map(fn ($x) => ['id' => (int) $x->id, 'title' => $x->title, 'due_date' => $x->due_date, 'priority' => $x->priority, 'done' => (bool) $x->done_at])->all();
    }

    public function todos(Request $r)
    {
        [, $tid] = $this->who($r);
        return response()->json(['status' => 'success', 'data' => $this->todoList($tid)]);
    }

    public function todoStore(Request $r)
    {
        [, $tid] = $this->who($r);
        $d = $r->validate(['title' => 'required|string|max:200', 'due_date' => 'nullable|date_format:Y-m-d', 'priority' => 'nullable|in:normal,high']);
        $this->ensureTodoTable();
        DB::table('sm_tdash_todos')->insert(['teacher_id' => $tid, 'title' => trim($d['title']), 'due_date' => $d['due_date'] ?? null, 'priority' => $d['priority'] ?? 'normal', 'created_at' => $this->utc()]);
        return response()->json(['status' => 'success', 'data' => $this->todoList($tid)]);
    }

    public function todoToggle(Request $r, int $id)
    {
        [, $tid] = $this->who($r);
        $this->ensureTodoTable();
        $row = DB::table('sm_tdash_todos')->where('id', $id)->where('teacher_id', $tid)->first();
        abort_unless($row, 404, 'Không tìm thấy công việc.');
        DB::table('sm_tdash_todos')->where('id', $id)->update(['done_at' => $row->done_at ? null : $this->utc()]);
        return response()->json(['status' => 'success', 'data' => $this->todoList($tid)]);
    }

    public function todoDestroy(Request $r, int $id)
    {
        [, $tid] = $this->who($r);
        $this->ensureTodoTable();
        DB::table('sm_tdash_todos')->where('id', $id)->where('teacher_id', $tid)->delete();
        return response()->json(['status' => 'success', 'data' => $this->todoList($tid)]);
    }
}
