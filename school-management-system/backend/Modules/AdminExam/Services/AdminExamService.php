<?php

namespace Modules\AdminExam\Services;

use DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Academic\Support\Bgh;

/**
 * Nghiệp vụ Admin – Lịch thi & Kiểm tra.
 * Chỉ dùng SQL thuần trên chính các bảng mà BGH / GVCN / GVBM / học sinh đang đọc:
 * sm_exam_periods, sm_exam_schedules (+ sm_exam_period_states, sm_exam_assignments của module này).
 */
class AdminExamService
{
    public const STATUSES = [
        'draft' => 'Bản nháp',
        'published' => 'Đã công bố',
        'ongoing' => 'Đang diễn ra',
        'closed' => 'Đã kết thúc',
    ];

    /** Luồng chuyển trạng thái hợp lệ. */
    public const FLOW = [
        'draft' => ['published'],
        'published' => ['draft', 'ongoing', 'closed'],
        'ongoing' => ['published', 'closed'],
        'closed' => ['ongoing'],
    ];

    public const FORMATS = ['Tự luận', 'Trắc nghiệm', 'Tự luận + Trắc nghiệm', 'Thực hành', 'Vấn đáp'];

    public function __construct(private ExamAssignmentService $assign) {}

    /* ------------------------------------------------------------------ */
    /* Ngữ cảnh                                                            */
    /* ------------------------------------------------------------------ */

    public function meta(int $year): array
    {
        $years = DB::select('SELECT id, label, start_date, end_date, is_current FROM sm_school_years ORDER BY id DESC');
        $subjects = DB::select("SELECT id, code, name, color FROM sm_subjects WHERE status = 'active' ORDER BY sort_order, name");
        $teachers = DB::select('SELECT t.id, t.code, t.full_name, s.name AS main_subject
            FROM sm_teachers t LEFT JOIN sm_subjects s ON s.id = t.main_subject_id ORDER BY t.full_name');
        $classes = DB::select("SELECT c.id, c.grade, c.name, c.room, c.homeroom_teacher_id,
                (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) AS students
            FROM sm_classes c WHERE c.school_year_id = ? AND c.status = 'active' ORDER BY c.grade, c.name", [$year]);
        $rooms = Schema::hasTable('cat_rooms')
            ? DB::select("SELECT code, name, building, capacity FROM cat_rooms WHERE is_active = 1 ORDER BY building, name")
            : [];
        $semesters = DB::select('SELECT code, name, start_date, end_date FROM sm_semesters WHERE school_year_id = ? ORDER BY code', [$year]);

        return [
            'year' => $year, 'years' => $years, 'subjects' => $subjects, 'teachers' => $teachers, 'classes' => $classes,
            'rooms' => $rooms, 'semesters' => $semesters, 'grades' => [10, 11, 12], 'formats' => self::FORMATS,
            'statuses' => self::STATUSES, 'flow' => self::FLOW,
            'has_tests' => Schema::hasTable('sm_tch_tests'),
        ];
    }

    /* ------------------------------------------------------------------ */
    /* Tổng quan                                                           */
    /* ------------------------------------------------------------------ */

    public function overview(int $year): array
    {
        $today = date('Y-m-d');
        $periods = $this->periods($year);

        $byStatus = ['draft' => 0, 'published' => 0, 'ongoing' => 0, 'closed' => 0];
        foreach ($periods as $p) {
            $byStatus[$p->status] = ($byStatus[$p->status] ?? 0) + 1;
        }

        $upcoming = DB::select(
            'SELECT es.id, es.exam_period_id AS period_id, p.name AS period_name, es.grade, s.name AS subject, es.exam_date, es.start_time,
                    es.duration_minutes, es.exam_format, COALESCE(st.status, "draft") AS status
             FROM sm_exam_schedules es
             JOIN sm_exam_periods p ON p.id = es.exam_period_id
             JOIN sm_subjects s ON s.id = es.subject_id
             LEFT JOIN sm_exam_period_states st ON st.period_id = p.id
             WHERE p.school_year_id = ? AND es.exam_date >= ?
             ORDER BY es.exam_date, es.start_time, es.grade LIMIT 8', [$year, $today]);

        $totals = DB::selectOne(
            'SELECT COUNT(*) AS schedules,
                    SUM(es.exam_date >= ? AND es.exam_date < DATE_ADD(?, INTERVAL 7 DAY)) AS next7
             FROM sm_exam_schedules es JOIN sm_exam_periods p ON p.id = es.exam_period_id WHERE p.school_year_id = ?',
            [$today, $today, $year]);

        $need = 0;
        $done = 0;
        $conflicts = 0;
        foreach ($periods as $p) {
            if ($p->status === 'closed') {
                continue;
            }
            $cov = $this->assign->coverage((int) $p->id);
            $need += $cov['need'];
            $done += $cov['done'];
            $conflicts += count($this->assign->conflicts((int) $p->id));
        }

        $tests = ['available' => false, 'draft' => 0, 'scheduled' => 0, 'grading' => 0, 'done' => 0, 'next7' => 0, 'upcoming' => []];
        if (Schema::hasTable('sm_tch_tests')) {
            $tests['available'] = true;
            foreach (DB::select('SELECT status, COUNT(*) AS n FROM sm_tch_tests WHERE school_year_id = ? GROUP BY status', [$year]) as $r) {
                $tests[$r->status] = (int) $r->n;
            }
            $tests['next7'] = (int) DB::scalar(
                'SELECT COUNT(*) FROM sm_tch_tests WHERE school_year_id = ? AND test_date >= ? AND test_date < DATE_ADD(?, INTERVAL 7 DAY)',
                [$year, $today, $today]);
            $tests['upcoming'] = DB::select(
                'SELECT t.id, t.title, t.kind, t.test_date, t.start_time, t.status, c.name AS class_name, s.name AS subject, th.full_name AS teacher
                 FROM sm_tch_tests t JOIN sm_classes c ON c.id = t.class_id JOIN sm_subjects s ON s.id = t.subject_id
                 LEFT JOIN sm_teachers th ON th.id = t.teacher_id
                 WHERE t.school_year_id = ? AND t.test_date >= ? ORDER BY t.test_date, t.start_time LIMIT 6', [$year, $today]);
        }

        $homeroom = (int) DB::scalar('SELECT COUNT(*) FROM sm_classes WHERE school_year_id = ? AND homeroom_teacher_id IS NOT NULL', [$year]);

        return [
            'today' => $today,
            'kpi' => [
                'periods' => count($periods), 'schedules' => (int) ($totals->schedules ?? 0), 'next7' => (int) ($totals->next7 ?? 0),
                'coverage' => $need > 0 ? round($done * 100 / $need) : null, 'need' => $need, 'done' => $done,
                'conflicts' => $conflicts, 'homeroom_classes' => $homeroom,
            ],
            'by_status' => $byStatus,
            'periods' => $periods,
            'upcoming' => $upcoming,
            'tests' => $tests,
        ];
    }

    /* ------------------------------------------------------------------ */
    /* Kỳ thi                                                              */
    /* ------------------------------------------------------------------ */

    public function periods(int $year): array
    {
        $rows = DB::select(
            'SELECT p.id, p.school_year_id, p.code, p.name, p.semester, p.start_date, p.end_date,
                    COALESCE(st.status, "draft") AS status, st.note, st.published_at,
                    (SELECT COUNT(*) FROM sm_exam_schedules es WHERE es.exam_period_id = p.id) AS schedule_count,
                    (SELECT COUNT(DISTINCT es.grade) FROM sm_exam_schedules es WHERE es.exam_period_id = p.id) AS grade_count
             FROM sm_exam_periods p LEFT JOIN sm_exam_period_states st ON st.period_id = p.id
             WHERE p.school_year_id = ? ORDER BY p.start_date, p.id', [$year]);
        foreach ($rows as $r) {
            $cov = $this->assign->coverage((int) $r->id);
            $r->coverage = $cov['need'] > 0 ? (int) round($cov['done'] * 100 / $cov['need']) : 0;
            $r->need = $cov['need'];
            $r->done = $cov['done'];
        }

        return $rows;
    }

    public function createPeriod(array $d, array $actor): array
    {
        $this->validatePeriod($d, null);
        $id = DB::transaction(function () use ($d, $actor) {
            DB::insert('INSERT INTO sm_exam_periods (school_year_id, code, name, semester, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?)',
                [$d['school_year_id'], strtoupper(trim($d['code'])), trim($d['name']), $d['semester'], $d['start_date'], $d['end_date']]);
            $id = (int) DB::getPdo()->lastInsertId();
            DB::insert('INSERT INTO sm_exam_period_states (period_id, status, note, updated_by, updated_at) VALUES (?, "draft", ?, ?, ?)',
                [$id, $d['note'] ?? null, $actor['id'] ?? null, now()]);

            return $id;
        });
        $this->log($actor, 'exam.period_create', "Tạo kỳ thi “{$d['name']}” ({$d['start_date']} → {$d['end_date']})");

        return $this->period($id);
    }

    public function updatePeriod(int $id, array $d, array $actor): array
    {
        $cur = $this->period($id);
        if ($cur['status'] === 'closed') {
            throw new DomainException('Kỳ thi đã kết thúc, hãy mở lại trước khi chỉnh sửa.');
        }
        $d['school_year_id'] = $cur['school_year_id'];
        $this->validatePeriod($d, $id);
        if ($d['start_date'] !== $cur['start_date'] || $d['end_date'] !== $cur['end_date']) {
            $out = DB::scalar('SELECT COUNT(*) FROM sm_exam_schedules WHERE exam_period_id = ? AND (exam_date < ? OR exam_date > ?)', [$id, $d['start_date'], $d['end_date']]);
            if ($out > 0) {
                throw new DomainException("Có {$out} lịch thi nằm ngoài khoảng ngày mới. Hãy dời hoặc xóa chúng trước.");
            }
        }
        DB::update('UPDATE sm_exam_periods SET code = ?, name = ?, semester = ?, start_date = ?, end_date = ? WHERE id = ?',
            [strtoupper(trim($d['code'])), trim($d['name']), $d['semester'], $d['start_date'], $d['end_date'], $id]);
        DB::statement('INSERT INTO sm_exam_period_states (period_id, status, note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE note = VALUES(note), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
            [$id, $cur['status'], $d['note'] ?? $cur['note'], $actor['id'] ?? null, now()]);
        $this->log($actor, 'exam.period_update', "Cập nhật kỳ thi “{$d['name']}”");

        return $this->period($id);
    }

    public function deletePeriod(int $id, array $actor): void
    {
        $p = $this->period($id);
        if ($p['status'] !== 'draft') {
            throw new DomainException('Chỉ xóa được kỳ thi ở trạng thái “Bản nháp”. Hãy chuyển về nháp trước.');
        }
        $n = (int) DB::scalar('SELECT COUNT(*) FROM sm_exam_schedules WHERE exam_period_id = ?', [$id]);
        if ($n > 0) {
            throw new DomainException("Kỳ thi còn {$n} lịch thi. Hãy xóa các lịch thi trước khi xóa kỳ thi.");
        }
        DB::transaction(function () use ($id) {
            DB::delete('DELETE FROM sm_exam_period_states WHERE period_id = ?', [$id]);
            DB::delete('DELETE FROM sm_exam_items WHERE period_id = ?', [$id]);
            DB::delete('DELETE FROM sm_exam_periods WHERE id = ?', [$id]);
        });
        $this->log($actor, 'exam.period_delete', "Xóa kỳ thi “{$p['name']}”");
    }

    public function setStatus(int $id, string $to, ?string $note, array $actor): array
    {
        $p = $this->period($id);
        if (! isset(self::STATUSES[$to])) {
            throw new DomainException('Trạng thái không hợp lệ.');
        }
        if (! in_array($to, self::FLOW[$p['status']] ?? [], true)) {
            throw new DomainException('Không thể chuyển từ “' . self::STATUSES[$p['status']] . '” sang “' . self::STATUSES[$to] . '”.');
        }
        if ($to === 'published') {
            $n = (int) DB::scalar('SELECT COUNT(*) FROM sm_exam_schedules WHERE exam_period_id = ?', [$id]);
            if ($n === 0) {
                throw new DomainException('Kỳ thi chưa có lịch thi nào nên chưa thể công bố.');
            }
            $errors = array_values(array_filter($this->assign->conflicts($id), fn ($c) => $c['severity'] === 'error'));
            if ($errors) {
                throw new DomainException('Còn ' . count($errors) . ' xung đột nghiêm trọng, hãy xử lý trước khi công bố: ' . $errors[0]['text']);
            }
        }
        DB::statement('INSERT INTO sm_exam_period_states (period_id, status, note, published_at, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE status = VALUES(status), note = COALESCE(VALUES(note), note),
                published_at = IF(VALUES(status) = "published" AND published_at IS NULL, VALUES(published_at), published_at),
                updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
            [$id, $to, $note, $to === 'published' ? now() : null, $actor['id'] ?? null, now()]);
        $this->log($actor, 'exam.period_status', "Kỳ thi “{$p['name']}”: " . self::STATUSES[$p['status']] . ' → ' . self::STATUSES[$to]);

        if ($to === 'published') {
            $this->broadcast($actor, "Đã công bố lịch thi: {$p['name']}",
                "Kỳ thi {$p['name']} diễn ra từ {$this->vn($p['start_date'])} đến {$this->vn($p['end_date'])}. Giáo viên xem lịch thi, phòng thi và phân công coi thi tại mục Lịch thi & Kiểm tra.", 'high');
        }

        return $this->period($id);
    }

    /** Gửi thông báo toàn trường (giáo viên / GVCN) về một kỳ thi. */
    public function notifyPeriod(int $id, ?string $message, array $actor): array
    {
        $p = $this->period($id);
        if ($p['status'] === 'draft') {
            throw new DomainException('Kỳ thi còn là bản nháp, hãy công bố trước khi gửi thông báo.');
        }
        $cov = $this->assign->coverage($id);
        $body = trim((string) $message) !== '' ? trim($message)
            : "Kỳ thi {$p['name']} ({$this->vn($p['start_date'])} – {$this->vn($p['end_date'])}). Đã phân công {$cov['done']}/{$cov['need']} phòng thi. Vui lòng kiểm tra lịch coi thi của bạn.";
        $this->broadcast($actor, "Thông báo kỳ thi: {$p['name']}", $body, 'normal');
        $this->log($actor, 'exam.period_notify', "Gửi thông báo kỳ thi “{$p['name']}”");

        return ['sent' => true];
    }

    public function period(int $id): array
    {
        $r = DB::selectOne(
            'SELECT p.id, p.school_year_id, p.code, p.name, p.semester, p.start_date, p.end_date,
                    COALESCE(st.status, "draft") AS status, st.note, st.published_at
             FROM sm_exam_periods p LEFT JOIN sm_exam_period_states st ON st.period_id = p.id WHERE p.id = ?', [$id]);
        if (! $r) {
            throw new DomainException('Không tìm thấy kỳ thi.');
        }

        return (array) $r;
    }

    private function validatePeriod(array $d, ?int $ignoreId): void
    {
        if ($d['end_date'] < $d['start_date']) {
            throw new DomainException('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
        }
        $y = DB::selectOne('SELECT label FROM sm_school_years WHERE id = ?', [$d['school_year_id']]);
        if (! $y) {
            throw new DomainException('Năm học không tồn tại.');
        }
        $dup = DB::selectOne('SELECT id FROM sm_exam_periods WHERE school_year_id = ? AND code = ? AND semester = ? AND id <> ? LIMIT 1',
            [$d['school_year_id'], strtoupper(trim($d['code'])), $d['semester'], $ignoreId ?? 0]);
        if ($dup) {
            throw new DomainException('Mã kỳ thi này đã tồn tại trong học kỳ của năm học ' . $y->label . '.');
        }
    }

    /* ------------------------------------------------------------------ */
    /* Lịch thi                                                            */
    /* ------------------------------------------------------------------ */

    public function schedule(int $periodId): array
    {
        $period = $this->period($periodId);
        $items = DB::select(
            'SELECT es.id, es.grade, es.subject_id, s.name AS subject, s.code, s.color, es.exam_date, es.start_time, es.duration_minutes, es.exam_format,
                    TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i:%s") AS end_time,
                    (SELECT COUNT(*) FROM sm_classes c WHERE c.school_year_id = ? AND c.grade = es.grade AND c.status = "active") AS class_need,
                    (SELECT COUNT(*) FROM sm_exam_assignments a WHERE a.schedule_id = es.id AND a.room IS NOT NULL AND a.room <> ""
                        AND a.proctor1_id IS NOT NULL AND a.proctor2_id IS NOT NULL) AS class_done
             FROM sm_exam_schedules es JOIN sm_subjects s ON s.id = es.subject_id
             WHERE es.exam_period_id = ? ORDER BY es.exam_date, es.start_time, es.grade', [$period['school_year_id'], $periodId]);

        return ['period' => $period, 'items' => $items, 'conflicts' => $this->assign->conflicts($periodId)];
    }

    public function saveSchedule(int $periodId, array $d, array $actor): array
    {
        $p = $this->period($periodId);
        if ($p['status'] === 'closed') {
            throw new DomainException('Kỳ thi đã kết thúc, hãy mở lại trước khi sửa lịch thi.');
        }
        if ($d['exam_date'] < $p['start_date'] || $d['exam_date'] > $p['end_date']) {
            throw new DomainException("Ngày thi phải nằm trong kỳ thi ({$this->vn($p['start_date'])} → {$this->vn($p['end_date'])}).");
        }
        $subject = DB::selectOne('SELECT name FROM sm_subjects WHERE id = ?', [$d['subject_id']]);
        if (! $subject) {
            throw new DomainException('Môn thi không tồn tại.');
        }
        $overlap = DB::selectOne(
            'SELECT s.name FROM sm_exam_schedules es JOIN sm_subjects s ON s.id = es.subject_id
             WHERE es.exam_period_id = ? AND es.grade = ? AND es.exam_date = ? AND es.subject_id <> ?
               AND es.start_time < ADDTIME(?, SEC_TO_TIME(? * 60)) AND ? < ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)) LIMIT 1',
            [$periodId, $d['grade'], $d['exam_date'], $d['subject_id'], $d['start_time'], $d['duration_minutes'], $d['start_time']]);
        if ($overlap) {
            throw new DomainException("Khối {$d['grade']} đã có môn {$overlap->name} trùng khung giờ này.");
        }
        DB::statement(
            'INSERT INTO sm_exam_schedules (exam_period_id, grade, subject_id, exam_date, start_time, duration_minutes, exam_format)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE exam_date = VALUES(exam_date), start_time = VALUES(start_time),
                duration_minutes = VALUES(duration_minutes), exam_format = VALUES(exam_format)',
            [$periodId, $d['grade'], $d['subject_id'], $d['exam_date'], $d['start_time'], $d['duration_minutes'], $d['exam_format']]);
        $this->log($actor, 'exam.schedule_save', "{$p['name']}: khối {$d['grade']} – {$subject->name} ngày {$d['exam_date']}");

        return $this->schedule($periodId);
    }

    public function deleteSchedule(int $id, array $actor): int
    {
        $row = DB::selectOne('SELECT es.exam_period_id, es.grade, s.name FROM sm_exam_schedules es JOIN sm_subjects s ON s.id = es.subject_id WHERE es.id = ?', [$id]);
        if (! $row) {
            throw new DomainException('Không tìm thấy lịch thi.');
        }
        $p = $this->period((int) $row->exam_period_id);
        if ($p['status'] === 'closed') {
            throw new DomainException('Kỳ thi đã kết thúc, không thể xóa lịch thi.');
        }
        DB::delete('DELETE FROM sm_exam_schedules WHERE id = ?', [$id]);   // sm_exam_assignments tự xóa theo (ON DELETE CASCADE)
        $this->log($actor, 'exam.schedule_delete', "Xóa lịch thi khối {$row->grade} – {$row->name} ({$p['name']})");

        return (int) $row->exam_period_id;
    }

    /** Sao chép toàn bộ lịch thi từ kỳ thi khác (dời ngày theo số ngày chỉ định). */
    public function copySchedule(int $periodId, int $fromId, int $shiftDays, array $actor): array
    {
        $to = $this->period($periodId);
        $from = $this->period($fromId);
        if ($periodId === $fromId) {
            throw new DomainException('Không thể sao chép từ chính kỳ thi này.');
        }
        if ($to['status'] === 'closed') {
            throw new DomainException('Kỳ thi đích đã kết thúc.');
        }
        $src = DB::select('SELECT grade, subject_id, exam_date, start_time, duration_minutes, exam_format FROM sm_exam_schedules WHERE exam_period_id = ?', [$fromId]);
        if (! $src) {
            throw new DomainException('Kỳ thi nguồn chưa có lịch thi.');
        }
        $copied = 0;
        $skipped = 0;
        DB::transaction(function () use ($src, $periodId, $shiftDays, $to, &$copied, &$skipped) {
            foreach ($src as $r) {
                $date = date('Y-m-d', strtotime("{$r->exam_date} {$shiftDays} days"));
                if ($date < $to['start_date'] || $date > $to['end_date']) {
                    $skipped++;
                    continue;
                }
                $n = DB::affectingStatement(
                    'INSERT IGNORE INTO sm_exam_schedules (exam_period_id, grade, subject_id, exam_date, start_time, duration_minutes, exam_format) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [$periodId, $r->grade, $r->subject_id, $date, $r->start_time, $r->duration_minutes, $r->exam_format]);
                $n > 0 ? $copied++ : $skipped++;
            }
        });
        $this->log($actor, 'exam.schedule_copy', "Sao chép lịch thi từ “{$from['name']}” sang “{$to['name']}”: {$copied} môn");

        return ['copied' => $copied, 'skipped' => $skipped, 'schedule' => $this->schedule($periodId)];
    }

    /** Dữ liệu phẳng để xuất Excel/CSV: lịch thi + phòng + giám thị theo từng lớp. */
    public function export(int $periodId): array
    {
        $p = $this->period($periodId);
        $rows = DB::select(
            'SELECT es.grade, c.name AS class_name, s.name AS subject, es.exam_date, es.start_time,
                    TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i") AS end_time,
                    es.duration_minutes, es.exam_format, a.room, t1.full_name AS proctor1, t2.full_name AS proctor2
             FROM sm_exam_schedules es
             JOIN sm_subjects s ON s.id = es.subject_id
             JOIN sm_classes c ON c.school_year_id = ? AND c.grade = es.grade AND c.status = "active"
             LEFT JOIN sm_exam_assignments a ON a.schedule_id = es.id AND a.class_id = c.id
             LEFT JOIN sm_teachers t1 ON t1.id = a.proctor1_id
             LEFT JOIN sm_teachers t2 ON t2.id = a.proctor2_id
             WHERE es.exam_period_id = ? ORDER BY es.exam_date, es.start_time, es.grade, c.name', [$p['school_year_id'], $periodId]);

        return ['period' => $p, 'rows' => $rows];
    }

    /* ------------------------------------------------------------------ */
    /* Lịch tổng hợp (lịch thi chính thức + bài kiểm tra của giáo viên)    */
    /* ------------------------------------------------------------------ */

    public function calendar(string $from, string $to, ?int $grade, ?int $classId): array
    {
        $events = [];
        $sql = 'SELECT es.id, es.exam_period_id, p.name AS period_name, es.grade, s.name AS subject, s.color, es.exam_date, es.start_time, es.duration_minutes,
                       es.exam_format, COALESCE(st.status, "draft") AS status
                FROM sm_exam_schedules es JOIN sm_exam_periods p ON p.id = es.exam_period_id JOIN sm_subjects s ON s.id = es.subject_id
                LEFT JOIN sm_exam_period_states st ON st.period_id = p.id
                WHERE es.exam_date BETWEEN ? AND ?';
        $bind = [$from, $to];
        if ($grade) {
            $sql .= ' AND es.grade = ?';
            $bind[] = $grade;
        }
        foreach (DB::select($sql . ' ORDER BY es.exam_date, es.start_time', $bind) as $r) {
            $events[] = [
                'key' => 'e' . $r->id, 'type' => 'exam', 'date' => $r->exam_date, 'start_time' => substr($r->start_time, 0, 5),
                'duration_minutes' => (int) $r->duration_minutes, 'title' => $r->subject, 'sub' => "Khối {$r->grade} · {$r->exam_format}",
                'grade' => (int) $r->grade, 'period' => $r->period_name, 'status' => $r->status, 'color' => $r->color,
            ];
        }
        if (Schema::hasTable('sm_tch_tests')) {
            $sql = 'SELECT t.id, t.title, t.kind, t.test_date, t.start_time, t.duration_minutes, t.status, c.name AS class_name, c.grade, s.name AS subject, th.full_name AS teacher
                    FROM sm_tch_tests t JOIN sm_classes c ON c.id = t.class_id JOIN sm_subjects s ON s.id = t.subject_id
                    LEFT JOIN sm_teachers th ON th.id = t.teacher_id WHERE t.test_date BETWEEN ? AND ?';
            $bind = [$from, $to];
            if ($grade) {
                $sql .= ' AND c.grade = ?';
                $bind[] = $grade;
            }
            if ($classId) {
                $sql .= ' AND t.class_id = ?';
                $bind[] = $classId;
            }
            foreach (DB::select($sql . ' ORDER BY t.test_date, t.start_time', $bind) as $r) {
                $events[] = [
                    'key' => 't' . $r->id, 'type' => 'test', 'date' => $r->test_date, 'start_time' => $r->start_time ? substr($r->start_time, 0, 5) : null,
                    'duration_minutes' => (int) $r->duration_minutes, 'title' => "{$r->subject} · {$r->class_name}", 'sub' => $r->title . ($r->teacher ? " – {$r->teacher}" : ''),
                    'grade' => (int) $r->grade, 'status' => $r->status,
                ];
            }
        }
        usort($events, fn ($a, $b) => [$a['date'], $a['start_time'] ?? ''] <=> [$b['date'], $b['start_time'] ?? '']);

        return $events;
    }

    /* ------------------------------------------------------------------ */
    /* Bài kiểm tra của giáo viên (giám sát)                               */
    /* ------------------------------------------------------------------ */

    public function tests(int $year, array $f): array
    {
        if (! Schema::hasTable('sm_tch_tests')) {
            return ['available' => false, 'items' => [], 'total' => 0, 'summary' => []];
        }
        $where = 't.school_year_id = ?';
        $bind = [$year];
        foreach (['status' => 't.status', 'semester' => 't.semester', 'class_id' => 't.class_id', 'teacher_id' => 't.teacher_id', 'subject_id' => 't.subject_id', 'kind' => 't.kind'] as $k => $col) {
            if (! empty($f[$k])) {
                $where .= " AND {$col} = ?";
                $bind[] = $f[$k];
            }
        }
        if (! empty($f['q'])) {
            $where .= ' AND (t.title LIKE ? OR th.full_name LIKE ? OR c.name LIKE ?)';
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $f['q']) . '%';
            array_push($bind, $like, $like, $like);
        }
        $limit = min(max((int) ($f['limit'] ?? 100), 1), 300);
        $items = DB::select(
            "SELECT t.id, t.title, t.kind, t.semester, t.test_date, t.start_time, t.duration_minutes, t.status, c.name AS class_name, c.grade,
                    s.name AS subject, th.full_name AS teacher, th.code AS teacher_code,
                    (SELECT COUNT(score) FROM sm_tch_scores sc WHERE sc.test_id = t.id) AS scored,
                    (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = t.class_id AND e.school_year_id = t.school_year_id) AS students
             FROM sm_tch_tests t JOIN sm_classes c ON c.id = t.class_id JOIN sm_subjects s ON s.id = t.subject_id
             LEFT JOIN sm_teachers th ON th.id = t.teacher_id
             WHERE {$where} ORDER BY t.test_date DESC, t.id DESC LIMIT {$limit}", $bind);
        $summary = DB::select("SELECT t.status, COUNT(*) AS n FROM sm_tch_tests t JOIN sm_classes c ON c.id = t.class_id
            LEFT JOIN sm_teachers th ON th.id = t.teacher_id WHERE {$where} GROUP BY t.status", $bind);

        return ['available' => true, 'items' => $items, 'total' => count($items), 'summary' => $summary];
    }

    /* ------------------------------------------------------------------ */
    /* Nhật ký                                                             */
    /* ------------------------------------------------------------------ */

    public function activity(int $limit = 60): array
    {
        $limit = min(max($limit, 1), 200);

        return DB::select(
            "SELECT l.id, l.action, l.description, l.created_at, COALESCE(u.name, 'Quản trị') AS actor
             FROM admin_activity_logs l LEFT JOIN users u ON u.id = l.user_id
             WHERE l.action LIKE 'exam.%' ORDER BY l.id DESC LIMIT {$limit}");
    }

    /* ------------------------------------------------------------------ */
    /* Tiện ích                                                            */
    /* ------------------------------------------------------------------ */

    public function year(?int $id): int
    {
        return Bgh::year($id);
    }

    private function vn(string $date): string
    {
        return date('d/m/Y', strtotime($date));
    }

    private function log(array $actor, string $action, string $desc): void
    {
        if (empty($actor['id'])) {
            return;
        }
        DB::insert('INSERT INTO admin_activity_logs (user_id, action, description, ip, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            [$actor['id'], mb_substr($action, 0, 50), mb_substr($desc, 0, 255), $actor['ip'] ?? null, mb_substr((string) ($actor['ua'] ?? ''), 0, 255) ?: null, now()]);
    }

    private function broadcast(array $actor, string $title, string $body, string $priority): void
    {
        DB::insert('INSERT INTO sm_notifications (title, body, type, priority, audience, sender_id, sender_name, created_at) VALUES (?, ?, "exam", ?, "staff", ?, ?, ?)',
            [mb_substr($title, 0, 255), $body, $priority, $actor['id'] ?? null, $actor['name'] ?? 'Quản trị hệ thống', now()]);
    }
}
