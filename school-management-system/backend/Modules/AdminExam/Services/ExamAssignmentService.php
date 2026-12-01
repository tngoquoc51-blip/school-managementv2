<?php

namespace Modules\AdminExam\Services;

use DomainException;
use Illuminate\Support\Facades\DB;

/**
 * Phân phòng thi + giám thị, tự động xếp, phát hiện xung đột.
 * Quy ước: mỗi (môn thi × lớp) = 1 phòng thi, có 2 giám thị. Phòng mặc định là phòng học của lớp.
 */
class ExamAssignmentService
{
    /* ------------------------------------------------------------------ */
    /* Đọc                                                                 */
    /* ------------------------------------------------------------------ */

    /** Danh sách lớp của khối kèm phân công hiện có cho một lịch thi. */
    public function forSchedule(int $scheduleId): array
    {
        $s = $this->scheduleRow($scheduleId);
        $rows = DB::select(
            'SELECT c.id AS class_id, c.name AS class_name, c.room AS class_room, c.homeroom_teacher_id,
                    ht.full_name AS homeroom_name,
                    (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) AS students,
                    a.id AS assignment_id, a.room, a.proctor1_id, a.proctor2_id, a.note,
                    t1.full_name AS proctor1_name, t2.full_name AS proctor2_name,
                    st.full_name AS subject_teacher
             FROM sm_classes c
             LEFT JOIN sm_teachers ht ON ht.id = c.homeroom_teacher_id
             LEFT JOIN sm_exam_assignments a ON a.class_id = c.id AND a.schedule_id = ?
             LEFT JOIN sm_teachers t1 ON t1.id = a.proctor1_id
             LEFT JOIN sm_teachers t2 ON t2.id = a.proctor2_id
             LEFT JOIN sm_class_subjects cs ON cs.class_id = c.id AND cs.subject_id = ?
             LEFT JOIN sm_teachers st ON st.id = cs.teacher_id
             WHERE c.school_year_id = ? AND c.grade = ? AND c.status = "active" ORDER BY c.name',
            [$scheduleId, $s->subject_id, $s->school_year_id, $s->grade]);

        return ['schedule' => $s, 'classes' => $rows];
    }

    /** Tổng số phòng cần / đã phân đủ (phòng + 2 giám thị) của một kỳ thi. */
    public function coverage(int $periodId): array
    {
        $r = DB::selectOne(
            'SELECT COALESCE(SUM(x.need), 0) AS need, COALESCE(SUM(x.done), 0) AS done FROM (
                SELECT (SELECT COUNT(*) FROM sm_classes c WHERE c.school_year_id = p.school_year_id AND c.grade = es.grade AND c.status = "active") AS need,
                       (SELECT COUNT(*) FROM sm_exam_assignments a WHERE a.schedule_id = es.id AND a.room IS NOT NULL AND a.room <> ""
                           AND a.proctor1_id IS NOT NULL AND a.proctor2_id IS NOT NULL) AS done
                FROM sm_exam_schedules es JOIN sm_exam_periods p ON p.id = es.exam_period_id WHERE es.exam_period_id = ?) x', [$periodId]);

        return ['need' => (int) $r->need, 'done' => (int) $r->done];
    }

    /** Lịch coi thi của một giáo viên (dùng cho cổng GVCN / GVBM). Chỉ hiện kỳ thi đã công bố. */
    public function duties(int $teacherId, ?int $year): array
    {
        $sql = 'SELECT a.id, es.exam_date, es.start_time, es.duration_minutes,
                       TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i") AS end_time,
                       s.name AS subject, es.grade, c.name AS class_name, a.room, p.name AS period_name, es.exam_format,
                       IF(a.proctor1_id = ?, "Giám thị 1", "Giám thị 2") AS role,
                       COALESCE(st.status, "draft") AS status
                FROM sm_exam_assignments a
                JOIN sm_exam_schedules es ON es.id = a.schedule_id
                JOIN sm_exam_periods p ON p.id = es.exam_period_id
                JOIN sm_subjects s ON s.id = es.subject_id
                JOIN sm_classes c ON c.id = a.class_id
                LEFT JOIN sm_exam_period_states st ON st.period_id = p.id
                WHERE (a.proctor1_id = ? OR a.proctor2_id = ?) AND COALESCE(st.status, "draft") <> "draft"';
        $bind = [$teacherId, $teacherId, $teacherId];
        if ($year) {
            $sql .= ' AND p.school_year_id = ?';
            $bind[] = $year;
        }

        return DB::select($sql . ' ORDER BY es.exam_date, es.start_time', $bind);
    }

    /* ------------------------------------------------------------------ */
    /* Ghi                                                                 */
    /* ------------------------------------------------------------------ */

    public function save(int $scheduleId, int $classId, array $d, array $actor): array
    {
        $s = $this->scheduleRow($scheduleId);
        $class = DB::selectOne('SELECT id, name, grade, school_year_id FROM sm_classes WHERE id = ?', [$classId]);
        if (! $class || (int) $class->grade !== (int) $s->grade || (int) $class->school_year_id !== (int) $s->school_year_id) {
            throw new DomainException('Lớp không thuộc khối / năm học của lịch thi này.');
        }
        $p1 = $d['proctor1_id'] ?? null;
        $p2 = $d['proctor2_id'] ?? null;
        $room = isset($d['room']) ? trim($d['room']) : null;
        if ($p1 && $p2 && (int) $p1 === (int) $p2) {
            throw new DomainException('Hai giám thị phải là hai giáo viên khác nhau.');
        }
        foreach ([$p1, $p2] as $tid) {
            if ($tid && ! DB::scalar('SELECT COUNT(*) FROM sm_teachers WHERE id = ?', [$tid])) {
                throw new DomainException('Giáo viên được chọn không tồn tại.');
            }
        }
        // Chặn cứng: giáo viên / phòng bị trùng giờ với lịch khác.
        foreach ($this->busyRows($s->exam_date, $scheduleId, $classId) as $o) {
            if (! $this->overlap($s->start_time, $s->end_time, $o->start_time, $o->end_time)) {
                continue;
            }
            foreach ([$p1, $p2] as $tid) {
                if ($tid && ((int) $o->proctor1_id === (int) $tid || (int) $o->proctor2_id === (int) $tid)) {
                    $name = DB::scalar('SELECT full_name FROM sm_teachers WHERE id = ?', [$tid]);
                    throw new DomainException("{$name} đã coi thi {$o->subject} lớp {$o->class_name} lúc {$this->hm($o->start_time)}–{$this->hm($o->end_time)} cùng ngày.");
                }
            }
            if ($room !== null && $room !== '' && mb_strtolower((string) $o->room) === mb_strtolower($room)) {
                throw new DomainException("Phòng {$room} đang được dùng cho {$o->subject} lớp {$o->class_name} cùng khung giờ.");
            }
        }
        DB::statement(
            'INSERT INTO sm_exam_assignments (schedule_id, class_id, room, proctor1_id, proctor2_id, note, updated_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE room = VALUES(room), proctor1_id = VALUES(proctor1_id), proctor2_id = VALUES(proctor2_id),
                note = VALUES(note), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
            [$scheduleId, $classId, $room ?: null, $p1 ?: null, $p2 ?: null, $d['note'] ?? null, $actor['id'] ?? null, now(), now()]);
        $this->log($actor, 'exam.assign_save', "{$s->subject} khối {$s->grade}: lớp {$class->name} – phòng " . ($room ?: '—'));

        return $this->forSchedule($scheduleId);
    }

    public function clear(int $scheduleId, int $classId, array $actor): array
    {
        $s = $this->scheduleRow($scheduleId);
        DB::delete('DELETE FROM sm_exam_assignments WHERE schedule_id = ? AND class_id = ?', [$scheduleId, $classId]);
        $this->log($actor, 'exam.assign_clear', "Xóa phân công {$s->subject} khối {$s->grade} (lớp #{$classId})");

        return $this->forSchedule($scheduleId);
    }

    /**
     * Tự động xếp phòng + giám thị cho một lịch thi hoặc cả kỳ thi.
     * Ràng buộc: không trùng giờ, không coi thi lớp mình dạy môn đó hoặc lớp mình chủ nhiệm,
     * phân công đều (ai ít ca nhất được xếp trước).
     */
    public function auto(int $periodId, ?int $scheduleId, bool $overwrite, array $actor): array
    {
        $period = DB::selectOne('SELECT id, name, school_year_id, start_date, end_date FROM sm_exam_periods WHERE id = ?', [$periodId]);
        if (! $period) {
            throw new DomainException('Không tìm thấy kỳ thi.');
        }
        $schedules = $this->periodSchedules($periodId, $scheduleId);
        if (! $schedules) {
            throw new DomainException('Chưa có lịch thi để phân công.');
        }
        $targetIds = array_map(fn ($s) => (int) $s->id, $schedules);

        $teachers = DB::select('SELECT id, full_name FROM sm_teachers ORDER BY id');
        if (count($teachers) < 2) {
            throw new DomainException('Cần ít nhất 2 giáo viên để phân công coi thi.');
        }
        $names = [];
        foreach ($teachers as $t) {
            $names[(int) $t->id] = $t->full_name;
        }

        // Ca bận + số ca đã nhận của từng giáo viên (bỏ qua các lịch sẽ bị xếp lại nếu overwrite).
        $busy = [];
        $load = array_fill_keys(array_keys($names), 0);
        $existing = DB::select(
            'SELECT a.schedule_id, a.class_id, a.room, a.proctor1_id, a.proctor2_id, es.exam_date, es.exam_period_id,
                    es.start_time, TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i:%s") AS end_time
             FROM sm_exam_assignments a JOIN sm_exam_schedules es ON es.id = a.schedule_id
             WHERE es.exam_date BETWEEN ? AND ?', [$period->start_date, $period->end_date]);
        $keep = [];
        $roomsUsed = [];
        foreach ($existing as $a) {
            $isTarget = in_array((int) $a->schedule_id, $targetIds, true);
            if ($isTarget && $overwrite) {
                continue;
            }
            foreach ([$a->proctor1_id, $a->proctor2_id] as $tid) {
                if ($tid) {
                    $busy[(int) $tid][] = [$a->exam_date, $a->start_time, $a->end_time];
                    if ((int) $a->exam_period_id === $periodId) {
                        $load[(int) $tid] = ($load[(int) $tid] ?? 0) + 1;
                    }
                }
            }
            if ($a->room !== null && $a->room !== '') {
                $roomsUsed[] = [mb_strtolower($a->room), $a->exam_date, $a->start_time, $a->end_time];
            }
            if ($isTarget) {
                $keep[(int) $a->schedule_id][(int) $a->class_id] = $a;
            }
        }

        // Giáo viên dạy môn X ở lớp Y (không coi thi chính lớp đó).
        $teaches = [];
        foreach (DB::select('SELECT class_id, subject_id, teacher_id FROM sm_class_subjects') as $r) {
            $teaches[$r->class_id . '-' . $r->subject_id] = (int) $r->teacher_id;
        }

        $assigned = 0;
        $kept = 0;
        $shortages = [];
        DB::transaction(function () use ($schedules, $period, $overwrite, $keep, $teachers, $teaches, &$busy, &$load, &$roomsUsed, &$assigned, &$kept, &$shortages, $actor, $names) {
            foreach ($schedules as $s) {
                $classes = DB::select('SELECT id, name, room, homeroom_teacher_id FROM sm_classes WHERE school_year_id = ? AND grade = ? AND status = "active" ORDER BY name',
                    [$period->school_year_id, $s->grade]);
                foreach ($classes as $c) {
                    $cur = $keep[(int) $s->id][(int) $c->id] ?? null;
                    $room = $cur->room ?? null;
                    $chosen = array_values(array_filter([$cur->proctor1_id ?? null, $cur->proctor2_id ?? null]));
                    if (! $overwrite && $room && count($chosen) === 2) {
                        $kept++;
                        continue;
                    }
                    if (! $room) {
                        $want = $c->room ?: $c->name;
                        $room = $this->roomFree($want, $s, $roomsUsed) ? $want : $this->uniqueRoom($want, $s, $roomsUsed);
                        $roomsUsed[] = [mb_strtolower($room), $s->exam_date, $s->start_time, $s->end_time];
                    }
                    $skipT = [(int) ($teaches[$c->id . '-' . $s->subject_id] ?? 0), (int) $c->homeroom_teacher_id];
                    $cand = [];
                    foreach ($teachers as $t) {
                        $tid = (int) $t->id;
                        if (in_array($tid, $chosen, true) || in_array($tid, $skipT, true) || $this->isBusy($busy[$tid] ?? [], $s)) {
                            continue;
                        }
                        $cand[] = [$load[$tid] ?? 0, $tid];
                    }
                    sort($cand);
                    while (count($chosen) < 2 && $cand) {
                        [, $tid] = array_shift($cand);
                        $chosen[] = $tid;
                        $busy[$tid][] = [$s->exam_date, $s->start_time, $s->end_time];
                        $load[$tid] = ($load[$tid] ?? 0) + 1;
                    }
                    if (count($chosen) < 2) {
                        $shortages[] = "{$s->subject} lớp {$c->name} ({$this->hm($s->start_time)} {$this->vn($s->exam_date)}) thiếu " . (2 - count($chosen)) . ' giám thị';
                    }
                    DB::statement(
                        'INSERT INTO sm_exam_assignments (schedule_id, class_id, room, proctor1_id, proctor2_id, updated_by, created_at, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                         ON DUPLICATE KEY UPDATE room = VALUES(room), proctor1_id = VALUES(proctor1_id), proctor2_id = VALUES(proctor2_id),
                            updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)',
                        [$s->id, $c->id, $room, $chosen[0] ?? null, $chosen[1] ?? null, $actor['id'] ?? null, now(), now()]);
                    $assigned++;
                }
            }
        });
        $scope = $scheduleId ? 'một lịch thi' : "kỳ thi “{$period->name}”";
        $this->log($actor, 'exam.assign_auto', "Tự động phân phòng & giám thị cho {$scope}: {$assigned} phòng, giữ nguyên {$kept}");

        return ['assigned' => $assigned, 'kept' => $kept, 'shortages' => $shortages];
    }

    /* ------------------------------------------------------------------ */
    /* Xung đột                                                            */
    /* ------------------------------------------------------------------ */

    public function conflicts(int $periodId): array
    {
        $period = DB::selectOne('SELECT id, school_year_id, start_date, end_date FROM sm_exam_periods WHERE id = ?', [$periodId]);
        if (! $period) {
            return [];
        }
        $out = [];
        $sch = $this->periodSchedules($periodId, null);

        // 1) Cùng một khối bị trùng giờ giữa hai môn.
        foreach ($sch as $i => $a) {
            foreach (array_slice($sch, $i + 1) as $b) {
                if ($a->grade === $b->grade && $a->exam_date === $b->exam_date && $this->overlap($a->start_time, $a->end_time, $b->start_time, $b->end_time)) {
                    $out[] = ['type' => 'grade_overlap', 'severity' => 'error', 'schedule_ids' => [(int) $a->id, (int) $b->id],
                        'text' => "Khối {$a->grade}: {$a->subject} và {$b->subject} trùng giờ ngày {$this->vn($a->exam_date)}"];
                }
            }
        }

        // 2) Giáo viên / phòng bị xếp trùng giờ, và giám thị coi thi lớp mình dạy.
        $rows = DB::select(
            'SELECT a.id, a.schedule_id, a.class_id, a.room, a.proctor1_id, a.proctor2_id, es.exam_period_id, es.exam_date, es.start_time, es.subject_id, es.grade,
                    TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i:%s") AS end_time,
                    s.name AS subject, c.name AS class_name, c.homeroom_teacher_id,
                    t1.full_name AS n1, t2.full_name AS n2
             FROM sm_exam_assignments a JOIN sm_exam_schedules es ON es.id = a.schedule_id JOIN sm_subjects s ON s.id = es.subject_id
             JOIN sm_classes c ON c.id = a.class_id LEFT JOIN sm_teachers t1 ON t1.id = a.proctor1_id LEFT JOIN sm_teachers t2 ON t2.id = a.proctor2_id
             WHERE es.exam_date BETWEEN ? AND ? ORDER BY es.exam_date, es.start_time', [$period->start_date, $period->end_date]);

        $teaches = [];
        foreach (DB::select('SELECT class_id, subject_id, teacher_id FROM sm_class_subjects') as $r) {
            $teaches[$r->class_id . '-' . $r->subject_id] = (int) $r->teacher_id;
        }
        $byDate = [];
        foreach ($rows as $r) {
            $byDate[$r->exam_date][] = $r;
        }
        $seen = [];
        foreach ($byDate as $date => $list) {
            foreach ($list as $i => $a) {
                $inPeriod = (int) $a->exam_period_id === $periodId;
                $names = [(int) $a->proctor1_id => $a->n1, (int) $a->proctor2_id => $a->n2];
                foreach ($names as $tid => $nm) {
                    if (! $tid) {
                        continue;
                    }
                    if ($inPeriod && ((int) ($teaches[$a->class_id . '-' . $a->subject_id] ?? 0) === $tid || (int) $a->homeroom_teacher_id === $tid)) {
                        $out[] = ['type' => 'bias', 'severity' => 'warn', 'schedule_ids' => [(int) $a->schedule_id],
                            'text' => "{$nm} coi thi {$a->subject} tại lớp {$a->class_name} – lớp thầy/cô dạy hoặc chủ nhiệm"];
                    }
                }
                foreach (array_slice($list, $i + 1) as $b) {
                    if (! $inPeriod && (int) $b->exam_period_id !== $periodId) {
                        continue;
                    }
                    if (! $this->overlap($a->start_time, $a->end_time, $b->start_time, $b->end_time)) {
                        continue;
                    }
                    $when = "{$this->vn($date)} {$this->hm($a->start_time)}";
                    foreach ($names as $tid => $nm) {
                        if ($tid && ((int) $b->proctor1_id === $tid || (int) $b->proctor2_id === $tid)) {
                            $k = "p{$tid}-{$a->id}-{$b->id}";
                            if (! isset($seen[$k])) {
                                $seen[$k] = 1;
                                $out[] = ['type' => 'proctor_clash', 'severity' => 'error', 'schedule_ids' => [(int) $a->schedule_id, (int) $b->schedule_id],
                                    'text' => "{$nm} bị xếp coi thi trùng giờ ({$when}): {$a->subject} lớp {$a->class_name} và {$b->subject} lớp {$b->class_name}"];
                            }
                        }
                    }
                    if ($a->room !== null && $a->room !== '' && mb_strtolower($a->room) === mb_strtolower((string) $b->room)) {
                        $out[] = ['type' => 'room_clash', 'severity' => 'error', 'schedule_ids' => [(int) $a->schedule_id, (int) $b->schedule_id],
                            'text' => "Phòng {$a->room} bị dùng chung lúc {$when}: lớp {$a->class_name} và lớp {$b->class_name}"];
                    }
                }
            }
        }

        // 3) Lịch thi chưa phân đủ phòng / giám thị.
        foreach ($sch as $s) {
            $need = (int) DB::scalar('SELECT COUNT(*) FROM sm_classes WHERE school_year_id = ? AND grade = ? AND status = "active"', [$period->school_year_id, $s->grade]);
            $done = (int) DB::scalar('SELECT COUNT(*) FROM sm_exam_assignments WHERE schedule_id = ? AND room IS NOT NULL AND room <> "" AND proctor1_id IS NOT NULL AND proctor2_id IS NOT NULL', [$s->id]);
            if ($done < $need) {
                $out[] = ['type' => 'incomplete', 'severity' => 'info', 'schedule_ids' => [(int) $s->id],
                    'text' => "{$s->subject} khối {$s->grade} ({$this->vn($s->exam_date)}): mới phân {$done}/{$need} phòng"];
            }
        }

        return $out;
    }

    /* ------------------------------------------------------------------ */
    /* Nội bộ                                                              */
    /* ------------------------------------------------------------------ */

    private function scheduleRow(int $id): object
    {
        $s = DB::selectOne(
            'SELECT es.id, es.exam_period_id, es.grade, es.subject_id, s.name AS subject, es.exam_date, es.start_time, es.duration_minutes,
                    TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i:%s") AS end_time, p.school_year_id, p.name AS period_name
             FROM sm_exam_schedules es JOIN sm_subjects s ON s.id = es.subject_id JOIN sm_exam_periods p ON p.id = es.exam_period_id WHERE es.id = ?', [$id]);
        if (! $s) {
            throw new DomainException('Không tìm thấy lịch thi.');
        }

        return $s;
    }

    private function periodSchedules(int $periodId, ?int $only): array
    {
        $sql = 'SELECT es.id, es.grade, es.subject_id, s.name AS subject, es.exam_date, es.start_time,
                       TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i:%s") AS end_time
                FROM sm_exam_schedules es JOIN sm_subjects s ON s.id = es.subject_id WHERE es.exam_period_id = ?';
        $bind = [$periodId];
        if ($only) {
            $sql .= ' AND es.id = ?';
            $bind[] = $only;
        }

        return DB::select($sql . ' ORDER BY es.exam_date, es.start_time, es.grade', $bind);
    }

    /** Các phân công khác trong cùng ngày (để kiểm tra trùng giờ khi lưu tay). */
    private function busyRows(string $date, int $exceptSchedule, int $exceptClass): array
    {
        return DB::select(
            'SELECT a.room, a.proctor1_id, a.proctor2_id, es.start_time, s.name AS subject, c.name AS class_name,
                    TIME_FORMAT(ADDTIME(es.start_time, SEC_TO_TIME(es.duration_minutes * 60)), "%H:%i:%s") AS end_time
             FROM sm_exam_assignments a JOIN sm_exam_schedules es ON es.id = a.schedule_id JOIN sm_subjects s ON s.id = es.subject_id JOIN sm_classes c ON c.id = a.class_id
             WHERE es.exam_date = ? AND NOT (a.schedule_id = ? AND a.class_id = ?)', [$date, $exceptSchedule, $exceptClass]);
    }

    private function isBusy(array $slots, object $s): bool
    {
        foreach ($slots as [$d, $st, $en]) {
            if ($d === $s->exam_date && $this->overlap($s->start_time, $s->end_time, $st, $en)) {
                return true;
            }
        }

        return false;
    }

    private function roomFree(string $room, object $s, array $used): bool
    {
        foreach ($used as [$r, $d, $st, $en]) {
            if ($r === mb_strtolower($room) && $d === $s->exam_date && $this->overlap($s->start_time, $s->end_time, $st, $en)) {
                return false;
            }
        }

        return true;
    }

    private function uniqueRoom(string $base, object $s, array $used): string
    {
        for ($i = 2; $i < 50; $i++) {
            $try = mb_substr($base, 0, 26) . "-{$i}";
            if ($this->roomFree($try, $s, $used)) {
                return $try;
            }
        }

        return $base;
    }

    private function overlap(string $aStart, string $aEnd, string $bStart, string $bEnd): bool
    {
        return $aStart < $bEnd && $bStart < $aEnd;
    }

    private function hm(string $t): string
    {
        return substr($t, 0, 5);
    }

    private function vn(string $date): string
    {
        return date('d/m', strtotime($date));
    }

    private function log(array $actor, string $action, string $desc): void
    {
        if (empty($actor['id'])) {
            return;
        }
        DB::insert('INSERT INTO admin_activity_logs (user_id, action, description, ip, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            [$actor['id'], mb_substr($action, 0, 50), mb_substr($desc, 0, 255), $actor['ip'] ?? null, mb_substr((string) ($actor['ua'] ?? ''), 0, 255) ?: null, now()]);
    }
}
