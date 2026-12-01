<?php

namespace Modules\AdminTimetable\Services;

use Carbon\Carbon;
use DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Nghiệp vụ Admin – Thời khóa biểu.
 * Dùng chung các bảng mà cổng giáo viên, GVCN, Ban giám hiệu và học sinh đang đọc:
 * sm_timetable (lớp × thứ × tiết → phân công môn), sm_class_subjects (lớp × môn → giáo viên), sm_periods (khung giờ tiết),
 * sm_tt_requests (yêu cầu đổi tiết). Sửa ở đây là tất cả các cổng thấy ngay, không cần đồng bộ thêm.
 */
class AdminTimetableService
{
    public const DAYS = [2, 3, 4, 5, 6, 7];            // 2 = Thứ hai … 7 = Thứ bảy (khớp sm_timetable.weekday)
    private const TZ = 'Asia/Ho_Chi_Minh';

    /* ------------------------------------------------------------------ */
    /* Ngữ cảnh                                                            */
    /* ------------------------------------------------------------------ */

    public function year(): int
    {
        $r = DB::selectOne('SELECT id FROM sm_school_years WHERE is_current = 1 ORDER BY id DESC LIMIT 1')
            ?: DB::selectOne('SELECT id FROM sm_school_years ORDER BY id DESC LIMIT 1');

        return (int) ($r->id ?? 0);
    }

    public function periods(): array
    {
        return DB::select('SELECT id, TIME_FORMAT(start_time, "%H:%i") AS start_time, TIME_FORMAT(end_time, "%H:%i") AS end_time FROM sm_periods ORDER BY id');
    }

    public function meta(): array
    {
        $y = $this->year();

        return [
            'year_id' => $y,
            'year_label' => (string) DB::scalar('SELECT label FROM sm_school_years WHERE id = ?', [$y]),
            'days' => self::DAYS,
            'periods' => $this->periods(),
            'classes' => DB::select(
                'SELECT c.id, c.grade, c.name, c.room, c.homeroom_teacher_id, ht.full_name AS homeroom
                 FROM sm_classes c LEFT JOIN sm_teachers ht ON ht.id = c.homeroom_teacher_id
                 WHERE c.school_year_id = ? AND c.status = "active" ORDER BY c.grade, c.name', [$y]),
            'subjects' => DB::select('SELECT id, code, name, color, periods_per_week FROM sm_subjects WHERE status = "active" ORDER BY sort_order, name'),
            'teachers' => DB::select('SELECT t.id, t.code, t.full_name, s.name AS main_subject FROM sm_teachers t LEFT JOIN sm_subjects s ON s.id = t.main_subject_id ORDER BY t.full_name'),
            'has_requests' => Schema::hasTable('sm_tt_requests'),
        ];
    }

    /* ------------------------------------------------------------------ */
    /* Tổng quan                                                           */
    /* ------------------------------------------------------------------ */

    public function overview(): array
    {
        $y = $this->year();
        $periods = $this->periods();
        $P = count($periods);
        $perClass = count(self::DAYS) * $P;

        $classes = DB::select('SELECT id, grade, name FROM sm_classes WHERE school_year_id = ? AND status = "active" ORDER BY grade, name', [$y]);
        $fill = [];
        foreach (DB::select('SELECT t.class_id, COUNT(*) AS n FROM sm_timetable t JOIN sm_classes c ON c.id = t.class_id WHERE c.school_year_id = ? AND c.status = "active" GROUP BY t.class_id', [$y]) as $r) {
            $fill[(int) $r->class_id] = (int) $r->n;
        }
        $byGrade = [];
        $full = 0;
        $filled = 0;
        $classRows = [];
        foreach ($classes as $c) {
            $n = $fill[(int) $c->id] ?? 0;
            $filled += $n;
            $full += $n >= $perClass ? 1 : 0;
            $g = (int) $c->grade;
            $byGrade[$g] ??= ['grade' => $g, 'classes' => 0, 'filled' => 0, 'slots' => 0];
            $byGrade[$g]['classes']++;
            $byGrade[$g]['filled'] += $n;
            $byGrade[$g]['slots'] += $perClass;
            $classRows[] = ['id' => (int) $c->id, 'name' => $c->name, 'grade' => $g, 'filled' => $n, 'slots' => $perClass];
        }

        $clashes = $this->teacherClashes($y);
        $quota = $this->quotaIssues($y);

        $loads = DB::select(
            'SELECT th.id, th.code, th.full_name, COUNT(t.id) AS periods
             FROM sm_teachers th LEFT JOIN sm_class_subjects cs ON cs.teacher_id = th.id
             LEFT JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ?
             LEFT JOIN sm_timetable t ON t.class_subject_id = cs.id AND t.class_id = c.id
             GROUP BY th.id, th.code, th.full_name ORDER BY periods DESC, th.full_name', [$y]);
        $loadVals = array_map(fn ($l) => (int) $l->periods, $loads);
        $active = array_filter($loadVals, fn ($v) => $v > 0);

        $pending = 0;
        $recent = [];
        if (Schema::hasTable('sm_tt_requests')) {
            $pending = (int) DB::scalar('SELECT COUNT(*) FROM sm_tt_requests WHERE status = "pending"');
            $recent = $this->requests('pending', 5);
        }

        $now = Carbon::now(self::TZ);
        $wd = (int) $now->format('N') + 1;
        $cur = DB::selectOne('SELECT id FROM sm_periods WHERE start_time <= ? AND end_time >= ? LIMIT 1', [$now->format('H:i:s'), $now->format('H:i:s')]);
        $lessons = [];
        if ($cur && $wd <= 7) {
            $lessons = DB::select(
                'SELECT c.name AS class_name, s.name AS subject, s.color, th.full_name AS teacher
                 FROM sm_timetable t JOIN sm_classes c ON c.id = t.class_id AND c.school_year_id = ?
                 JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers th ON th.id = cs.teacher_id
                 WHERE t.weekday = ? AND t.period = ? ORDER BY c.grade, c.name', [$y, $wd, $cur->id]);
        }

        return [
            'kpi' => [
                'classes' => count($classes), 'classes_full' => $full, 'filled' => $filled, 'slots' => $perClass * count($classes),
                'clashes' => count($clashes), 'quota' => count($quota), 'pending' => $pending,
                'teachers' => count($loads), 'teachers_idle' => count($loads) - count($active),
                'avg_load' => $active ? round(array_sum($active) / count($active), 1) : 0, 'max_load' => $loadVals ? max($loadVals) : 0,
            ],
            'periods' => $periods, 'by_grade' => array_values($byGrade), 'classes' => $classRows,
            'loads' => array_slice($loads, 0, 12), 'recent_requests' => $recent,
            'now' => ['weekday' => $wd, 'period' => $cur->id ?? null, 'time' => $now->format('H:i'), 'lessons' => $lessons],
        ];
    }

    /* ------------------------------------------------------------------ */
    /* Thời khóa biểu lớp                                                  */
    /* ------------------------------------------------------------------ */

    public function classGrid(int $classId): array
    {
        $class = DB::selectOne(
            'SELECT c.id, c.grade, c.name, c.room, c.school_year_id, ht.full_name AS homeroom
             FROM sm_classes c LEFT JOIN sm_teachers ht ON ht.id = c.homeroom_teacher_id WHERE c.id = ?', [$classId]);
        if (! $class) {
            throw new DomainException('Không tìm thấy lớp.');
        }
        $cells = DB::select(
            'SELECT t.weekday, t.period, t.class_subject_id, s.name AS subject, s.code, s.color, cs.teacher_id, th.full_name AS teacher
             FROM sm_timetable t JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_subjects s ON s.id = cs.subject_id
             LEFT JOIN sm_teachers th ON th.id = cs.teacher_id WHERE t.class_id = ?', [$classId]);
        $subjects = DB::select(
            'SELECT cs.id AS class_subject_id, s.id AS subject_id, s.name, s.code, s.color, s.periods_per_week AS req, cs.teacher_id, th.full_name AS teacher,
                    (SELECT COUNT(*) FROM sm_timetable t WHERE t.class_subject_id = cs.id) AS got
             FROM sm_class_subjects cs JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers th ON th.id = cs.teacher_id
             WHERE cs.class_id = ? ORDER BY s.sort_order, s.name', [$classId]);

        $busy = [];
        $tids = array_values(array_unique(array_map(fn ($s) => (int) $s->teacher_id, $subjects)));
        if ($tids) {
            $in = implode(',', array_fill(0, count($tids), '?'));
            $busy = DB::select(
                "SELECT cs.teacher_id, t.weekday, t.period, c.name AS class_name
                 FROM sm_timetable t JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_classes c ON c.id = t.class_id
                 WHERE t.class_id <> ? AND cs.teacher_id IN ({$in})", array_merge([$classId], $tids));
        }

        return ['class' => $class, 'cells' => $cells, 'subjects' => $subjects, 'busy' => $busy];
    }

    /** Lưu các ô thay đổi của một lớp. slots: [{weekday, period, class_subject_id|null}] – null = xóa tiết. */
    public function saveClass(int $classId, array $slots, array $actor): array
    {
        $class = DB::selectOne('SELECT id, name FROM sm_classes WHERE id = ?', [$classId]);
        if (! $class) {
            throw new DomainException('Không tìm thấy lớp.');
        }
        $maxPeriod = (int) DB::scalar('SELECT COUNT(*) FROM sm_periods');
        $cs = [];
        foreach (DB::select('SELECT cs.id, cs.teacher_id, s.name AS subject, th.full_name AS teacher FROM sm_class_subjects cs JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers th ON th.id = cs.teacher_id WHERE cs.class_id = ?', [$classId]) as $r) {
            $cs[(int) $r->id] = $r;
        }

        $seen = [];
        foreach ($slots as $s) {
            $k = $s['weekday'] . '-' . $s['period'];
            if (isset($seen[$k])) {
                throw new DomainException("Ô Thứ {$s['weekday']} tiết {$s['period']} bị gửi trùng.");
            }
            $seen[$k] = 1;
            if (! in_array((int) $s['weekday'], self::DAYS, true) || (int) $s['period'] < 1 || (int) $s['period'] > $maxPeriod) {
                throw new DomainException("Ô Thứ {$s['weekday']} tiết {$s['period']} không hợp lệ (có {$maxPeriod} tiết/ngày).");
            }
            $id = $s['class_subject_id'] ?? null;
            if ($id === null) {
                continue;
            }
            if (! isset($cs[(int) $id])) {
                throw new DomainException('Có môn không thuộc lớp ' . $class->name . '.');
            }
            $o = DB::selectOne(
                'SELECT c.name AS class_name, s.name AS subject FROM sm_timetable t JOIN sm_class_subjects x ON x.id = t.class_subject_id
                 JOIN sm_classes c ON c.id = t.class_id JOIN sm_subjects s ON s.id = x.subject_id
                 WHERE x.teacher_id = ? AND t.weekday = ? AND t.period = ? AND t.class_id <> ? LIMIT 1',
                [$cs[(int) $id]->teacher_id, $s['weekday'], $s['period'], $classId]);
            if ($o) {
                throw new DomainException(($cs[(int) $id]->teacher ?: 'Giáo viên') . " đã dạy lớp {$o->class_name} ({$o->subject}) vào Thứ {$s['weekday']} tiết {$s['period']}.");
            }
        }

        DB::transaction(function () use ($classId, $slots) {
            foreach ($slots as $s) {
                if (($s['class_subject_id'] ?? null) === null) {
                    DB::delete('DELETE FROM sm_timetable WHERE class_id = ? AND weekday = ? AND period = ?', [$classId, $s['weekday'], $s['period']]);
                } else {
                    DB::statement('INSERT INTO sm_timetable (class_id, weekday, period, class_subject_id) VALUES (?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE class_subject_id = VALUES(class_subject_id)', [$classId, $s['weekday'], $s['period'], $s['class_subject_id']]);
                }
            }
        });
        $this->log($actor, 'tt.class_save', "Cập nhật thời khóa biểu lớp {$class->name}: " . count($slots) . ' ô');

        return $this->classGrid($classId);
    }

    /* ------------------------------------------------------------------ */
    /* Thời khóa biểu giáo viên                                            */
    /* ------------------------------------------------------------------ */

    public function teachers(): array
    {
        $y = $this->year();

        return DB::select(
            'SELECT th.id, th.code, th.full_name, s.name AS main_subject,
                    (SELECT COUNT(*) FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ? JOIN sm_timetable t ON t.class_subject_id = cs.id
                      WHERE cs.teacher_id = th.id) AS periods,
                    (SELECT COUNT(DISTINCT cs.class_id) FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ? WHERE cs.teacher_id = th.id) AS classes,
                    (SELECT c.name FROM sm_classes c WHERE c.homeroom_teacher_id = th.id AND c.school_year_id = ? LIMIT 1) AS homeroom
             FROM sm_teachers th LEFT JOIN sm_subjects s ON s.id = th.main_subject_id ORDER BY th.full_name', [$y, $y, $y]);
    }

    public function teacherGrid(int $teacherId): array
    {
        $y = $this->year();
        $t = DB::selectOne('SELECT th.id, th.code, th.full_name, s.name AS main_subject FROM sm_teachers th LEFT JOIN sm_subjects s ON s.id = th.main_subject_id WHERE th.id = ?', [$teacherId]);
        if (! $t) {
            throw new DomainException('Không tìm thấy giáo viên.');
        }
        $cells = DB::select(
            'SELECT t.weekday, t.period, c.id AS class_id, c.name AS class_name, c.room, s.name AS subject, s.color
             FROM sm_timetable t JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_classes c ON c.id = t.class_id AND c.school_year_id = ?
             JOIN sm_subjects s ON s.id = cs.subject_id WHERE cs.teacher_id = ?', [$y, $teacherId]);
        $assign = DB::select(
            'SELECT c.id AS class_id, c.name AS class_name, s.name AS subject, (SELECT COUNT(*) FROM sm_timetable x WHERE x.class_subject_id = cs.id) AS periods
             FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ? JOIN sm_subjects s ON s.id = cs.subject_id
             WHERE cs.teacher_id = ? ORDER BY c.grade, c.name', [$y, $teacherId]);
        $homeroom = DB::scalar('SELECT name FROM sm_classes WHERE homeroom_teacher_id = ? AND school_year_id = ? LIMIT 1', [$teacherId, $y]);

        return ['teacher' => $t, 'homeroom' => $homeroom, 'cells' => $cells, 'assignments' => $assign];
    }

    /* ------------------------------------------------------------------ */
    /* Kiểm tra xung đột & định mức                                        */
    /* ------------------------------------------------------------------ */

    public function teacherClashes(int $y): array
    {
        return DB::select(
            'SELECT cs.teacher_id, th.full_name AS teacher, t.weekday, t.period,
                    GROUP_CONCAT(CONCAT(c.name, " (", s.name, ")") ORDER BY c.name SEPARATOR ", ") AS classes, COUNT(*) AS n
             FROM sm_timetable t JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_classes c ON c.id = t.class_id AND c.school_year_id = ?
             JOIN sm_subjects s ON s.id = cs.subject_id JOIN sm_teachers th ON th.id = cs.teacher_id
             GROUP BY cs.teacher_id, th.full_name, t.weekday, t.period HAVING n > 1 ORDER BY t.weekday, t.period', [$y]);
    }

    public function quotaIssues(int $y): array
    {
        return DB::select(
            'SELECT c.id AS class_id, c.grade, c.name AS class_name, s.name AS subject, s.periods_per_week AS req, COUNT(t.id) AS got, th.full_name AS teacher
             FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ? AND c.status = "active"
             JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers th ON th.id = cs.teacher_id LEFT JOIN sm_timetable t ON t.class_subject_id = cs.id
             GROUP BY cs.id, c.id, c.grade, c.name, s.name, s.periods_per_week, th.full_name HAVING got <> req ORDER BY c.grade, c.name, s.name', [$y]);
    }

    public function check(): array
    {
        $y = $this->year();
        $perClass = count(self::DAYS) * count($this->periods());
        $empty = [];
        foreach (DB::select(
            'SELECT c.id, c.name, c.grade, COUNT(t.id) AS n FROM sm_classes c LEFT JOIN sm_timetable t ON t.class_id = c.id
             WHERE c.school_year_id = ? AND c.status = "active" GROUP BY c.id, c.name, c.grade HAVING n < ? ORDER BY c.grade, c.name', [$y, $perClass]) as $r) {
            $empty[] = ['class_id' => (int) $r->id, 'class_name' => $r->name, 'filled' => (int) $r->n, 'slots' => $perClass];
        }

        return ['clashes' => $this->teacherClashes($y), 'quota' => $this->quotaIssues($y), 'empty' => $empty];
    }

    /* ------------------------------------------------------------------ */
    /* Xếp thời khóa biểu tự động                                          */
    /* ------------------------------------------------------------------ */

    /**
     * d: scope (class|grade|all), class_id, grade, mode (fill|rebuild), dry_run.
     * Ràng buộc cứng: giáo viên không dạy hai lớp cùng lúc, đủ số tiết/tuần theo từng môn.
     * Ràng buộc mềm: dàn đều các ngày, tránh một môn quá 2 tiết/ngày, hạn chế tiết liền nhau.
     */
    public function generate(array $d, array $actor): array
    {
        $y = $this->year();
        $P = count($this->periods());
        if ($P < 1) {
            throw new DomainException('Chưa có khung giờ tiết học.');
        }
        $sql = 'SELECT id, grade, name FROM sm_classes WHERE school_year_id = ? AND status = "active"';
        $bind = [$y];
        if ($d['scope'] === 'class') {
            $sql .= ' AND id = ?';
            $bind[] = (int) ($d['class_id'] ?? 0);
        } elseif ($d['scope'] === 'grade') {
            $sql .= ' AND grade = ?';
            $bind[] = (int) ($d['grade'] ?? 0);
        }
        $classes = DB::select($sql . ' ORDER BY grade, name', $bind);
        if (! $classes) {
            throw new DomainException('Không có lớp nào trong phạm vi đã chọn.');
        }
        $target = array_map(fn ($c) => (int) $c->id, $classes);
        $rebuild = ($d['mode'] ?? 'fill') === 'rebuild';
        $dry = ! empty($d['dry_run']);

        $grid = [];
        $busy = [];
        foreach (DB::select(
            'SELECT t.class_id, t.weekday, t.period, t.class_subject_id, cs.teacher_id FROM sm_timetable t
             JOIN sm_class_subjects cs ON cs.id = t.class_subject_id JOIN sm_classes c ON c.id = t.class_id WHERE c.school_year_id = ?', [$y]) as $r) {
            $cid = (int) $r->class_id;
            if ($rebuild && in_array($cid, $target, true)) {
                continue;
            }
            $k = $r->weekday . '-' . $r->period;
            $grid[$cid][$k] = (int) $r->class_subject_id;
            $busy[(int) $r->teacher_id][$k] = true;
        }

        $demand = [];                                   // tổng số tiết/tuần mỗi giáo viên phải dạy → xếp người "khó" trước
        foreach (DB::select('SELECT cs.teacher_id, SUM(s.periods_per_week) AS n FROM sm_class_subjects cs JOIN sm_subjects s ON s.id = cs.subject_id JOIN sm_classes c ON c.id = cs.class_id WHERE c.school_year_id = ? GROUP BY cs.teacher_id', [$y]) as $r) {
            $demand[(int) $r->teacher_id] = (int) $r->n;
        }

        $slots = [];
        foreach (self::DAYS as $dd) {
            for ($p = 1; $p <= $P; $p++) {
                $slots[] = [$dd, $p];
            }
        }

        $place = [];
        $unplaced = [];
        $byClass = [];
        foreach ($classes as $c) {
            $cid = (int) $c->id;
            $subs = DB::select(
                'SELECT cs.id, cs.teacher_id, s.name, s.periods_per_week AS req FROM sm_class_subjects cs JOIN sm_subjects s ON s.id = cs.subject_id
                 WHERE cs.class_id = ? AND s.status = "active"', [$cid]);
            $have = [];
            $perDay = [];
            foreach ($grid[$cid] ?? [] as $k => $csId) {
                $have[$csId] = ($have[$csId] ?? 0) + 1;
                $perDay[$csId][(int) explode('-', $k)[0]] = ($perDay[$csId][(int) explode('-', $k)[0]] ?? 0) + 1;
            }
            $need = [];
            foreach ($subs as $s) {
                $need[(int) $s->id] = max(0, (int) $s->req - ($have[(int) $s->id] ?? 0));
            }
            usort($subs, fn ($a, $b) => [$demand[(int) $b->teacher_id] ?? 0, $need[(int) $b->id]] <=> [$demand[(int) $a->teacher_id] ?? 0, $need[(int) $a->id]]);

            $placed = 0;
            do {
                $progress = false;
                foreach ($subs as $s) {
                    $sid = (int) $s->id;
                    if ($need[$sid] <= 0) {
                        continue;
                    }
                    $best = null;
                    $bestScore = PHP_INT_MAX;
                    foreach ($slots as [$dd, $p]) {
                        $k = "{$dd}-{$p}";
                        if (isset($grid[$cid][$k]) || ! empty($busy[(int) $s->teacher_id][$k])) {
                            continue;
                        }
                        $pd = $perDay[$sid][$dd] ?? 0;
                        $score = $pd * ($pd >= 2 ? 100 : 20);
                        foreach ([$p - 1, $p + 1] as $adj) {
                            if (($grid[$cid]["{$dd}-{$adj}"] ?? 0) === $sid) {
                                $score += 6;
                            }
                        }
                        $score += (crc32("{$cid}-{$sid}-{$k}") % 5);   // xáo nhẹ để các lớp không giống hệt nhau
                        if ($score < $bestScore) {
                            $bestScore = $score;
                            $best = [$dd, $p, $k];
                        }
                    }
                    if ($best) {
                        [$dd, $p, $k] = $best;
                        $grid[$cid][$k] = $sid;
                        $busy[(int) $s->teacher_id][$k] = true;
                        $perDay[$sid][$dd] = ($perDay[$sid][$dd] ?? 0) + 1;
                        $place[] = ['class_id' => $cid, 'weekday' => $dd, 'period' => $p, 'class_subject_id' => $sid];
                        $need[$sid]--;
                        $placed++;
                        $progress = true;
                    }
                }
            } while ($progress);

            $miss = 0;
            foreach ($subs as $s) {
                if ($need[(int) $s->id] > 0) {
                    $miss += $need[(int) $s->id];
                    $unplaced[] = ['class_name' => $c->name, 'subject' => $s->name, 'missing' => $need[(int) $s->id]];
                }
            }
            $byClass[] = ['class_id' => $cid, 'name' => $c->name, 'placed' => $placed, 'missing' => $miss];
        }

        if (! $dry) {
            DB::transaction(function () use ($rebuild, $target, $place) {
                if ($rebuild) {
                    DB::delete('DELETE FROM sm_timetable WHERE class_id IN (' . implode(',', $target) . ')');
                }
                foreach (array_chunk($place, 200) as $chunk) {
                    DB::table('sm_timetable')->insert($chunk);
                }
            });
            $this->log($actor, 'tt.generate', 'Xếp thời khóa biểu tự động (' . ($rebuild ? 'xếp lại từ đầu' : 'điền ô trống') . '): ' . count($place) . ' tiết cho ' . count($classes) . ' lớp');
        }

        return ['dry_run' => $dry, 'mode' => $rebuild ? 'rebuild' : 'fill', 'classes' => count($classes), 'placed' => count($place), 'unplaced' => $unplaced, 'by_class' => $byClass];
    }

    /* ------------------------------------------------------------------ */
    /* Yêu cầu đổi tiết của giáo viên                                      */
    /* ------------------------------------------------------------------ */

    public function requests(string $status = 'all', int $limit = 100): array
    {
        if (! Schema::hasTable('sm_tt_requests')) {
            return [];
        }
        $sql = 'SELECT r.id, r.kind, r.att_date, r.period, r.to_date, r.to_period, r.to_room, r.reason, r.status, r.review_note, r.reviewed_at, r.created_at,
                       th.full_name AS teacher, c.name AS class_name, s.name AS subject
                FROM sm_tt_requests r JOIN sm_teachers th ON th.id = r.teacher_id JOIN sm_classes c ON c.id = r.class_id
                JOIN sm_class_subjects cs ON cs.id = r.class_subject_id JOIN sm_subjects s ON s.id = cs.subject_id';
        $bind = [];
        if ($status !== 'all') {
            $sql .= ' WHERE r.status = ?';
            $bind[] = $status;
        }

        return DB::select($sql . ' ORDER BY r.created_at DESC LIMIT ' . min(max($limit, 1), 300), $bind);
    }

    public function requestCounts(): array
    {
        $out = ['all' => 0, 'pending' => 0, 'approved' => 0, 'rejected' => 0, 'cancelled' => 0];
        if (Schema::hasTable('sm_tt_requests')) {
            foreach (DB::select('SELECT status, COUNT(*) AS n FROM sm_tt_requests GROUP BY status') as $r) {
                $out[$r->status] = (int) $r->n;
                $out['all'] += (int) $r->n;
            }
        }

        return $out;
    }

    public function review(int $id, string $action, ?string $note, array $actor): void
    {
        if ($action === 'reject' && trim((string) $note) === '') {
            throw new DomainException('Hãy nhập lý do từ chối.');
        }
        $n = DB::update('UPDATE sm_tt_requests SET status = ?, reviewed_by = NULL, reviewed_at = ?, review_note = ?, updated_at = ? WHERE id = ? AND status = "pending"',
            [$action === 'approve' ? 'approved' : 'rejected', now(), mb_substr('[Quản trị] ' . trim((string) $note), 0, 500), now(), $id]);
        if (! $n) {
            throw new DomainException('Yêu cầu đã được xử lý hoặc không tồn tại.');
        }
        $this->log($actor, 'tt.request_review', ($action === 'approve' ? 'Duyệt' : 'Từ chối') . " yêu cầu đổi tiết #{$id}");
    }

    /* ------------------------------------------------------------------ */
    /* Khung giờ tiết học, xuất dữ liệu, thông báo, nhật ký                */
    /* ------------------------------------------------------------------ */

    /** list: [{start_time:'HH:MM', end_time:'HH:MM'}] theo thứ tự tiết 1..n. */
    public function savePeriods(array $list, array $actor): array
    {
        $n = count($list);
        if ($n < 1 || $n > 10) {
            throw new DomainException('Số tiết mỗi ngày phải từ 1 đến 10.');
        }
        $prev = '00:00';
        foreach ($list as $i => $p) {
            if ($p['end_time'] <= $p['start_time']) {
                throw new DomainException('Tiết ' . ($i + 1) . ': giờ kết thúc phải sau giờ bắt đầu.');
            }
            if ($p['start_time'] < $prev) {
                throw new DomainException('Tiết ' . ($i + 1) . ' bắt đầu trước khi tiết trước kết thúc.');
            }
            $prev = $p['end_time'];
        }
        $used = (int) DB::scalar('SELECT COUNT(*) FROM sm_timetable WHERE period > ?', [$n]);
        if ($used > 0) {
            throw new DomainException("Còn {$used} tiết đã xếp ở các tiết sau tiết {$n}. Hãy xóa hoặc dời chúng trước khi giảm số tiết.");
        }
        DB::transaction(function () use ($list, $n) {
            foreach ($list as $i => $p) {
                DB::statement('INSERT INTO sm_periods (id, start_time, end_time) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE start_time = VALUES(start_time), end_time = VALUES(end_time)',
                    [$i + 1, $p['start_time'] . ':00', $p['end_time'] . ':00']);
            }
            DB::delete('DELETE FROM sm_periods WHERE id > ?', [$n]);
        });
        $this->log($actor, 'tt.periods_save', "Cập nhật khung giờ: {$n} tiết/ngày");

        return $this->periods();
    }

    public function export(?int $classId, ?int $teacherId): array
    {
        $y = $this->year();
        $sql = 'SELECT c.grade, c.name AS class_name, c.room, t.weekday, t.period, TIME_FORMAT(p.start_time, "%H:%i") AS start_time, TIME_FORMAT(p.end_time, "%H:%i") AS end_time,
                       s.name AS subject, th.full_name AS teacher
                FROM sm_timetable t JOIN sm_classes c ON c.id = t.class_id AND c.school_year_id = ? JOIN sm_class_subjects cs ON cs.id = t.class_subject_id
                JOIN sm_subjects s ON s.id = cs.subject_id LEFT JOIN sm_teachers th ON th.id = cs.teacher_id LEFT JOIN sm_periods p ON p.id = t.period WHERE 1 = 1';
        $bind = [$y];
        if ($classId) {
            $sql .= ' AND t.class_id = ?';
            $bind[] = $classId;
        }
        if ($teacherId) {
            $sql .= ' AND cs.teacher_id = ?';
            $bind[] = $teacherId;
        }

        return DB::select($sql . ' ORDER BY c.grade, c.name, t.weekday, t.period', $bind);
    }

    public function notify(string $message, array $actor): void
    {
        $body = trim($message) !== '' ? trim($message) : 'Thời khóa biểu đã được cập nhật. Vui lòng xem lại lịch dạy của bạn trong mục Thời khóa biểu.';
        DB::insert('INSERT INTO sm_notifications (title, body, type, priority, audience, sender_id, sender_name, created_at) VALUES (?, ?, "timetable", "high", "staff", ?, ?, ?)',
            ['Cập nhật thời khóa biểu', $body, $actor['id'] ?? null, $actor['name'] ?? 'Quản trị hệ thống', now()]);
        $this->log($actor, 'tt.notify', 'Gửi thông báo cập nhật thời khóa biểu tới giáo viên');
    }

    public function activity(int $limit = 60): array
    {
        $limit = min(max($limit, 1), 200);

        return DB::select(
            "SELECT l.id, l.action, l.description, l.created_at, COALESCE(u.name, 'Quản trị') AS actor
             FROM admin_activity_logs l LEFT JOIN users u ON u.id = l.user_id WHERE l.action LIKE 'tt.%' ORDER BY l.id DESC LIMIT {$limit}");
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
