<?php
// Đặt tại: backend/Modules/AcademicAssign/Services/AssignService.php

namespace Modules\AcademicAssign\Services;

use Illuminate\Support\Facades\DB;

/**
 * Phân công giảng dạy – dữ liệu thật:
 *  sm_class_subjects (lớp ↔ môn ↔ giáo viên) · sm_classes · sm_subjects · sm_teachers · sm_tch_subjects
 *  sm_timetable (kiểm tra trùng tiết) · sm_grades (đồng bộ giáo viên chấm) · sm_class_activity (nhật ký)
 */
class AssignService
{
    public const MIN = 12;   // dưới mức này: thiếu giờ
    public const STD = 17;   // định mức chuẩn tiết/tuần
    public const MAX = 19;   // vượt mức này: quá tải
    /** Môn do giáo viên chủ nhiệm phụ trách, không gắn với chuyên môn riêng (HĐ trải nghiệm, hướng nghiệp). */
    public const OPEN_CODES = ['HDTN'];
    public const WEEKDAY = [2 => 'Thứ 2', 3 => 'Thứ 3', 4 => 'Thứ 4', 5 => 'Thứ 5', 6 => 'Thứ 6', 7 => 'Thứ 7', 8 => 'Chủ nhật'];

    private function all(string $sql, array $b = []): array
    {
        return array_map(fn ($r) => (array) $r, DB::select($sql, $b));
    }

    public function year(?int $y): int
    {
        if ($y) return $y;
        return (int) (DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id')
            ?? DB::table('sm_school_years')->orderByDesc('id')->value('id'));
    }

    public static function level(int $p): string
    {
        if ($p <= 0) return 'free';
        if ($p > self::MAX) return 'over';
        if ($p >= self::MAX - 1) return 'high';
        if ($p < self::MIN) return 'under';
        return 'ok';
    }

    /* ------------------------------------------------------------------ nền tảng dữ liệu */

    /** Giáo viên + tải giảng dạy của năm học. Key = teacher_id. */
    public function loads(int $year): array
    {
        $rows = $this->all("SELECT t.id, t.code, t.full_name, t.gender, t.status, t.main_subject_id, t.phone, t.email,
                s.name AS main_subject, s.color,
                COALESCE(l.periods,0) periods, COALESCE(l.classes,0) classes, COALESCE(l.assignments,0) assignments
            FROM sm_teachers t
            LEFT JOIN sm_subjects s ON s.id = t.main_subject_id
            LEFT JOIN (SELECT cs.teacher_id, SUM(sb.periods_per_week) periods, COUNT(DISTINCT cs.class_id) classes, COUNT(*) assignments
                       FROM sm_class_subjects cs
                       JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ?
                       JOIN sm_subjects sb ON sb.id = cs.subject_id GROUP BY cs.teacher_id) l ON l.teacher_id = t.id
            ORDER BY t.full_name", [$year]);
        $home = [];
        foreach ($this->all('SELECT id, name, homeroom_teacher_id FROM sm_classes WHERE school_year_id = ? AND homeroom_teacher_id IS NOT NULL', [$year]) as $c) {
            $home[(int) $c['homeroom_teacher_id']] = ['id' => (int) $c['id'], 'name' => $c['name']];
        }
        $out = [];
        foreach ($rows as $r) {
            $r['id'] = (int) $r['id']; $r['periods'] = (int) $r['periods']; $r['classes'] = (int) $r['classes']; $r['assignments'] = (int) $r['assignments'];
            $r['level'] = self::level($r['periods']);
            $r['homeroom'] = $home[$r['id']] ?? null;
            $out[$r['id']] = $r;
        }
        return $out;
    }

    /** ID các môn không yêu cầu chuyên môn riêng. */
    public function openSubjectIds(): array
    {
        return array_map('intval', DB::table('sm_subjects')->whereIn('code', self::OPEN_CODES)->pluck('id')->all());
    }

    /** subject_id => [teacher_id,...] những giáo viên đang hoạt động đủ chuyên môn. */
    public function qualified(): array
    {
        $rows = $this->all("SELECT x.subject_id, x.teacher_id FROM (
                SELECT subject_id, teacher_id FROM sm_tch_subjects
                UNION SELECT main_subject_id, id FROM sm_teachers) x
            JOIN sm_teachers t ON t.id = x.teacher_id AND t.status = 'active'");
        $m = [];
        foreach ($rows as $r) $m[(int) $r['subject_id']][] = (int) $r['teacher_id'];
        $open = $this->openSubjectIds();
        if ($open) {
            $all = array_map('intval', array_column($this->all("SELECT id FROM sm_teachers WHERE status = 'active'"), 'id'));
            foreach ($open as $sid) $m[$sid] = $all;
        }
        return $m;
    }

    private function isQualified(int $teacherId, int $subjectId): bool
    {
        return in_array($teacherId, $this->qualified()[$subjectId] ?? [], true);
    }

    /** Tiết của $csId trùng với các tiết giáo viên $teacherId đang dạy (bỏ qua các cs trong $exclude). */
    public function slotConflicts(int $teacherId, int $csId, int $year, array $exclude = []): array
    {
        $ex = array_values(array_unique(array_merge([$csId], $exclude)));
        $in = implode(',', array_fill(0, count($ex), '?'));
        $rows = $this->all("SELECT mine.weekday, mine.period, c.name AS class_name, sb.name AS subject
            FROM sm_timetable mine
            JOIN sm_timetable tt ON tt.weekday = mine.weekday AND tt.period = mine.period
            JOIN sm_class_subjects o ON o.id = tt.class_subject_id AND o.teacher_id = ?
            JOIN sm_classes c ON c.id = tt.class_id AND c.school_year_id = ?
            JOIN sm_subjects sb ON sb.id = o.subject_id
            WHERE mine.class_subject_id = ? AND tt.class_subject_id NOT IN ($in)
            ORDER BY mine.weekday, mine.period", array_merge([$teacherId, $year, $csId], $ex));
        foreach ($rows as &$r) { $r['weekday'] = (int) $r['weekday']; $r['period'] = (int) $r['period']; $r['label'] = (self::WEEKDAY[$r['weekday']] ?? '') . ' tiết ' . $r['period']; }
        unset($r);
        return $rows;
    }

    private function csRow(int $csId): ?array
    {
        $r = DB::selectOne("SELECT cs.id, cs.class_id, cs.subject_id, cs.teacher_id, c.school_year_id, c.name AS class_name, c.grade,
                sb.name AS subject, sb.periods_per_week AS periods, t.full_name AS teacher, t.code AS teacher_code
            FROM sm_class_subjects cs
            JOIN sm_classes c ON c.id = cs.class_id
            JOIN sm_subjects sb ON sb.id = cs.subject_id
            LEFT JOIN sm_teachers t ON t.id = cs.teacher_id WHERE cs.id = ?", [$csId]);
        return $r ? (array) $r : null;
    }

    private function log(int $classId, array $staff, string $action, array $detail): void
    {
        try {
            DB::table('sm_class_activity')->insert([
                'class_id' => $classId, 'user_id' => ($staff['id'] ?? 0) ?: null, 'action' => $action,
                'detail' => mb_substr(json_encode($detail, JSON_UNESCAPED_UNICODE), 0, 500), 'created_at' => now(),
            ]);
        } catch (\Throwable $e) { /* nhật ký không được làm hỏng thao tác chính */ }
    }

    /* ------------------------------------------------------------------ META */

    public function meta(int $year): array
    {
        $years = DB::table('sm_school_years')->orderByDesc('id')->get(['id', 'label', 'is_current'])->all();
        $classes = $this->all("SELECT c.id, c.name, c.grade, c.homeroom_teacher_id, t.full_name AS homeroom,
                (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) AS students,
                (SELECT COUNT(*) FROM sm_class_subjects x WHERE x.class_id = c.id) AS subjects
            FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
            WHERE c.school_year_id = ? ORDER BY c.grade, c.name", [$year]);
        $subjects = $this->all("SELECT id, code, name, periods_per_week AS periods, color, category, grades FROM sm_subjects WHERE status = 'active' ORDER BY sort_order, id");
        $q = $this->qualified();
        $teachers = [];
        foreach ($this->loads($year) as $t) {
            $t['subject_ids'] = array_values(array_map('intval', array_keys(array_filter($q, fn ($ids) => in_array($t['id'], $ids, true)))));
            $teachers[] = $t;
        }
        return ['year' => $year, 'years' => $years, 'classes' => $classes, 'subjects' => $subjects, 'teachers' => $teachers,
            'limits' => ['min' => self::MIN, 'std' => self::STD, 'max' => self::MAX],
            'weekdays' => self::WEEKDAY];
    }

    /* ------------------------------------------------------------------ TỔNG QUAN */

    public function overview(int $year): array
    {
        $loads = $this->loads($year);
        $active = array_filter($loads, fn ($t) => $t['status'] === 'active');
        $lv = ['free' => 0, 'under' => 0, 'ok' => 0, 'high' => 0, 'over' => 0];
        foreach ($active as $t) $lv[$t['level']]++;
        $totalPeriods = array_sum(array_map(fn ($t) => $t['periods'], $active));
        $teaching = array_filter($active, fn ($t) => $t['periods'] > 0);

        $counts = DB::selectOne("SELECT COUNT(DISTINCT c.id) classes, COUNT(cs.id) assignments
            FROM sm_classes c LEFT JOIN sm_class_subjects cs ON cs.class_id = c.id WHERE c.school_year_id = ?", [$year]);
        $emptyClasses = $this->all("SELECT c.id, c.name FROM sm_classes c WHERE c.school_year_id = ?
            AND NOT EXISTS (SELECT 1 FROM sm_class_subjects x WHERE x.class_id = c.id) ORDER BY c.grade, c.name", [$year]);
        $missing = $this->all("SELECT c.id AS class_id, c.name AS class_name, s.id AS subject_id, s.name AS subject
            FROM sm_classes c JOIN sm_subjects s ON FIND_IN_SET(c.grade, s.grades) > 0 AND s.status = 'active'
            WHERE c.school_year_id = ? AND EXISTS (SELECT 1 FROM sm_class_subjects x WHERE x.class_id = c.id)
              AND NOT EXISTS (SELECT 1 FROM sm_class_subjects cs WHERE cs.class_id = c.id AND cs.subject_id = s.id)
            ORDER BY c.grade, c.name, s.sort_order", [$year]);
        $unqualified = $this->all("SELECT cs.id AS cs_id, c.name AS class_name, sb.name AS subject, t.full_name AS teacher
            FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ?
            JOIN sm_subjects sb ON sb.id = cs.subject_id JOIN sm_teachers t ON t.id = cs.teacher_id
            WHERE sb.code NOT IN ('HDTN') AND t.main_subject_id <> cs.subject_id
              AND NOT EXISTS (SELECT 1 FROM sm_tch_subjects ts WHERE ts.teacher_id = cs.teacher_id AND ts.subject_id = cs.subject_id)", [$year]);
        $inactive = $this->all("SELECT cs.id AS cs_id, c.name AS class_name, sb.name AS subject, t.full_name AS teacher
            FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ?
            JOIN sm_subjects sb ON sb.id = cs.subject_id JOIN sm_teachers t ON t.id = cs.teacher_id WHERE t.status <> 'active'", [$year]);
        $conflicts = $this->conflicts($year);

        // Theo môn
        $bySubject = $this->all("SELECT sb.id, sb.name, sb.color, sb.periods_per_week AS periods,
                COUNT(cs.id) classes, COUNT(DISTINCT cs.teacher_id) teachers
            FROM sm_subjects sb LEFT JOIN sm_class_subjects cs ON cs.subject_id = sb.id
                 AND cs.class_id IN (SELECT id FROM sm_classes WHERE school_year_id = ?)
            WHERE sb.status = 'active' GROUP BY sb.id, sb.name, sb.color, sb.periods_per_week, sb.sort_order ORDER BY sb.sort_order", [$year]);
        $q = $this->qualified();
        foreach ($bySubject as &$s) { $s['qualified'] = count($q[(int) $s['id']] ?? []); $s['classes'] = (int) $s['classes']; $s['teachers'] = (int) $s['teachers']; }
        unset($s);

        // Biểu đồ phân bố tải
        $hist = [];
        foreach ($active as $t) $hist[$t['periods']] = ($hist[$t['periods']] ?? 0) + 1;
        ksort($hist);
        $histogram = array_map(fn ($p, $n) => ['periods' => $p, 'teachers' => $n], array_keys($hist), array_values($hist));

        $alerts = [];
        if ($lv['over']) $alerts[] = ['level' => 'danger', 'title' => $lv['over'] . ' giáo viên quá tải (trên ' . self::MAX . ' tiết/tuần)', 'text' => 'Nên chuyển bớt lớp cho giáo viên cùng bộ môn đang thiếu giờ.', 'tab' => 'suggest'];
        if ($conflicts) $alerts[] = ['level' => 'danger', 'title' => count($conflicts) . ' tiết giáo viên bị trùng lịch', 'text' => 'Một giáo viên đang được xếp dạy 2 lớp cùng lúc trong thời khóa biểu.', 'tab' => 'conflicts'];
        if ($unqualified) $alerts[] = ['level' => 'danger', 'title' => count($unqualified) . ' phân công sai chuyên môn', 'text' => 'Giáo viên được phân công môn không thuộc chuyên môn đăng ký.', 'tab' => 'matrix'];
        if ($inactive) $alerts[] = ['level' => 'warn', 'title' => count($inactive) . ' phân công cho giáo viên đã nghỉ', 'text' => 'Cần phân công lại giáo viên khác.', 'tab' => 'matrix'];
        if ($missing) $alerts[] = ['level' => 'warn', 'title' => count($missing) . ' môn chưa có giáo viên', 'text' => 'Ví dụ: ' . implode(', ', array_map(fn ($m) => $m['subject'] . ' – ' . $m['class_name'], array_slice($missing, 0, 3))) . '.', 'tab' => 'classes'];
        if ($emptyClasses) $alerts[] = ['level' => 'info', 'title' => count($emptyClasses) . ' lớp chưa được phân công môn nào', 'text' => implode(', ', array_map(fn ($c) => $c['name'], array_slice($emptyClasses, 0, 5))) . '.', 'tab' => 'classes'];
        if ($lv['high']) $alerts[] = ['level' => 'info', 'title' => $lv['high'] . ' giáo viên gần chạm trần ' . self::MAX . ' tiết', 'text' => 'Cân nhắc khi phân công thêm lớp.', 'tab' => 'teachers'];
        if ($lv['under']) $alerts[] = ['level' => 'info', 'title' => $lv['under'] . ' giáo viên dạy dưới ' . self::MIN . ' tiết', 'text' => 'Có thể nhận thêm lớp để cân bằng khối lượng.', 'tab' => 'suggest'];
        if (!$alerts) $alerts[] = ['level' => 'ok', 'title' => 'Phân công đang ổn định', 'text' => 'Không có cảnh báo nào.', 'tab' => 'overview'];

        return [
            'kpi' => [
                'classes' => (int) $counts->classes, 'assignments' => (int) $counts->assignments,
                'teachers' => count($active), 'teaching' => count($teaching),
                'avg_periods' => count($teaching) ? round($totalPeriods / count($teaching), 1) : 0,
                'conflicts' => count($conflicts), 'missing' => count($missing), 'empty_classes' => count($emptyClasses),
                'unqualified' => count($unqualified), 'inactive' => count($inactive), 'levels' => $lv,
            ],
            'histogram' => $histogram, 'by_subject' => $bySubject, 'alerts' => $alerts,
            'recent' => $this->history($year, 1, 6)['rows'],
        ];
    }

    /* ------------------------------------------------------------------ MA TRẬN */

    public function matrix(int $year, ?int $grade): array
    {
        $loads = $this->loads($year);
        $classes = $this->all("SELECT c.id, c.name, c.grade, t.full_name AS homeroom FROM sm_classes c
            LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE c.school_year_id = ?" . ($grade ? ' AND c.grade = ?' : '') . ' ORDER BY c.grade, c.name',
            $grade ? [$year, $grade] : [$year]);
        $subjects = $this->all("SELECT id, code, name, periods_per_week AS periods, color FROM sm_subjects WHERE status = 'active' ORDER BY sort_order, id");
        $bad = [];
        foreach ($this->conflicts($year) as $c) foreach ($c['items'] as $i) $bad[$i['cs_id']] = true;
        $cells = [];
        foreach ($this->all("SELECT cs.id, cs.class_id, cs.subject_id, cs.teacher_id FROM sm_class_subjects cs
                JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ?", [$year]) as $r) {
            $t = $loads[(int) $r['teacher_id']] ?? null;
            $cells[(int) $r['class_id']][(int) $r['subject_id']] = [
                'id' => (int) $r['id'], 'teacher_id' => (int) $r['teacher_id'], 'name' => $t['full_name'] ?? '—', 'code' => $t['code'] ?? '',
                'level' => $t['level'] ?? 'ok', 'periods' => $t['periods'] ?? 0, 'conflict' => isset($bad[(int) $r['id']]), 'inactive' => ($t['status'] ?? 'active') !== 'active',
            ];
        }
        return ['classes' => $classes, 'subjects' => $subjects, 'cells' => $cells];
    }

    /* ------------------------------------------------------------------ THEO LỚP */

    public function classDetail(int $classId, int $year): ?array
    {
        $c = DB::selectOne("SELECT c.id, c.name, c.grade, c.room, c.homeroom_teacher_id, t.full_name AS homeroom,
                (SELECT COUNT(*) FROM sm_enrollments e WHERE e.class_id = c.id AND e.school_year_id = c.school_year_id) AS students
            FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE c.id = ?", [$classId]);
        if (!$c) return null;
        $loads = $this->loads((int) DB::table('sm_classes')->where('id', $classId)->value('school_year_id'));
        $rows = $this->all("SELECT cs.id, cs.subject_id, cs.teacher_id, sb.name AS subject, sb.color, sb.periods_per_week AS periods,
                (SELECT COUNT(*) FROM sm_timetable tt WHERE tt.class_subject_id = cs.id) AS placed
            FROM sm_class_subjects cs JOIN sm_subjects sb ON sb.id = cs.subject_id
            WHERE cs.class_id = ? ORDER BY sb.sort_order", [$classId]);
        $bad = [];
        foreach ($this->conflicts($year) as $x) foreach ($x['items'] as $i) $bad[$i['cs_id']] = true;
        $q = $this->qualified();
        foreach ($rows as &$r) {
            $t = $loads[(int) $r['teacher_id']] ?? null;
            $r['teacher'] = $t['full_name'] ?? '—'; $r['teacher_code'] = $t['code'] ?? '';
            $r['teacher_load'] = $t['periods'] ?? 0; $r['teacher_level'] = $t['level'] ?? 'ok';
            $r['periods'] = (int) $r['periods']; $r['placed'] = (int) $r['placed'];
            $r['conflict'] = isset($bad[(int) $r['id']]);
            $r['qualified'] = in_array((int) $r['teacher_id'], $q[(int) $r['subject_id']] ?? [], true);
            $r['id'] = (int) $r['id']; $r['teacher_id'] = (int) $r['teacher_id'];
        }
        unset($r);
        $missing = $this->all("SELECT s.id, s.name FROM sm_subjects s WHERE s.status = 'active' AND FIND_IN_SET(?, s.grades) > 0
            AND NOT EXISTS (SELECT 1 FROM sm_class_subjects cs WHERE cs.class_id = ? AND cs.subject_id = s.id) ORDER BY s.sort_order", [(int) $c->grade, $classId]);
        return ['class' => (array) $c, 'rows' => $rows, 'missing' => $missing,
            'total_periods' => array_sum(array_column($rows, 'periods'))];
    }

    /** Thêm một môn còn thiếu cho lớp. */
    public function addSubject(int $classId, int $subjectId, int $teacherId, array $staff): array
    {
        $c = DB::table('sm_classes')->where('id', $classId)->first();
        $s = DB::table('sm_subjects')->where('id', $subjectId)->first();
        $t = DB::table('sm_teachers')->where('id', $teacherId)->first();
        if (!$c || !$s || !$t) return $this->fail(404, 'Không tìm thấy lớp, môn hoặc giáo viên.');
        if (DB::table('sm_class_subjects')->where('class_id', $classId)->where('subject_id', $subjectId)->exists()) return $this->fail(422, 'Lớp này đã có môn ' . $s->name . '.');
        if ($t->status !== 'active') return $this->fail(422, 'Giáo viên này không còn hoạt động.');
        if (!$this->isQualified($teacherId, $subjectId)) return $this->fail(422, $t->full_name . ' không thuộc chuyên môn ' . $s->name . '.');
        $id = DB::table('sm_class_subjects')->insertGetId(['class_id' => $classId, 'subject_id' => $subjectId, 'teacher_id' => $teacherId]);
        $this->log($classId, $staff, 'assign.add', ['cs' => $id, 'subject' => $s->name, 'to' => $teacherId, 'toName' => $t->full_name]);
        return ['ok' => true, 'status' => 200, 'message' => 'Đã thêm môn ' . $s->name . ' cho lớp ' . $c->name . ' – ' . $t->full_name . '.', 'data' => ['id' => $id]];
    }

    /** Gỡ môn khỏi lớp – chỉ khi chưa có tiết trong thời khóa biểu và chưa có điểm. */
    public function removeSubject(int $csId, array $staff): array
    {
        $cs = $this->csRow($csId);
        if (!$cs) return $this->fail(404, 'Không tìm thấy phân công.');
        if (DB::table('sm_timetable')->where('class_subject_id', $csId)->exists()) return $this->fail(422, 'Môn này đã được xếp vào thời khóa biểu. Hãy gỡ khỏi thời khóa biểu trước.');
        $hasGrades = false;
        try { $hasGrades = DB::table('sm_grades')->where('class_id', $cs['class_id'])->where('subject_id', $cs['subject_id'])->where('school_year_id', $cs['school_year_id'])->exists(); } catch (\Throwable $e) {}
        if ($hasGrades) return $this->fail(422, 'Môn này đã có điểm của học sinh nên không thể gỡ.');
        DB::table('sm_class_subjects')->where('id', $csId)->delete();
        $this->log((int) $cs['class_id'], $staff, 'assign.remove', ['cs' => $csId, 'subject' => $cs['subject'], 'from' => (int) $cs['teacher_id'], 'fromName' => $cs['teacher']]);
        return ['ok' => true, 'status' => 200, 'message' => 'Đã gỡ môn ' . $cs['subject'] . ' khỏi lớp ' . $cs['class_name'] . '.', 'data' => []];
    }

    /* ------------------------------------------------------------------ GIÁO VIÊN */

    public function teachers(int $year, array $q): array
    {
        $assign = [];
        foreach ($this->all("SELECT cs.id AS cs_id, cs.teacher_id, c.id AS class_id, c.name AS class_name, c.grade, sb.id AS subject_id, sb.name AS subject, sb.periods_per_week AS periods
                FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ?
                JOIN sm_subjects sb ON sb.id = cs.subject_id ORDER BY c.grade, c.name, sb.sort_order", [$year]) as $r) {
            $r['cs_id'] = (int) $r['cs_id']; $r['periods'] = (int) $r['periods'];
            $assign[(int) $r['teacher_id']][] = $r;
        }
        $kw = mb_strtolower(trim((string) ($q['q'] ?? '')));
        $level = $q['level'] ?? ''; $subject = (int) ($q['subject_id'] ?? 0);
        $qual = $this->qualified();
        $out = [];
        foreach ($this->loads($year) as $t) {
            if ($kw !== '' && !str_contains(mb_strtolower($t['full_name'] . ' ' . $t['code']), $kw)) continue;
            if ($level && $t['level'] !== $level) continue;
            if ($subject && !in_array($t['id'], $qual[$subject] ?? [], true)) continue;
            $t['assignments_list'] = $assign[$t['id']] ?? [];
            $out[] = $t;
        }
        return $out;
    }

    public function teacherDetail(int $id, int $year): ?array
    {
        $t = $this->loads($year)[$id] ?? null;
        if (!$t) return null;
        $list = $this->teachers($year, ['q' => $t['code']]);
        $assign = [];
        foreach ($list as $x) if ($x['id'] === $id) $assign = $x['assignments_list'];
        $grid = [];
        foreach ($this->all("SELECT tt.weekday, tt.period, c.name AS class_name, sb.name AS subject, sb.color
                FROM sm_timetable tt JOIN sm_class_subjects cs ON cs.id = tt.class_subject_id AND cs.teacher_id = ?
                JOIN sm_classes c ON c.id = tt.class_id AND c.school_year_id = ? JOIN sm_subjects sb ON sb.id = cs.subject_id", [$id, $year]) as $r) {
            $grid[(int) $r['weekday']][(int) $r['period']] = $r;
        }
        $periods = $this->all('SELECT id, start_time, end_time FROM sm_periods ORDER BY id');
        $placed = 0; foreach ($grid as $d) $placed += count($d);
        return ['teacher' => $t, 'assignments' => $assign, 'grid' => $grid, 'periods' => $periods,
            'placed' => $placed, 'weekdays' => [2, 3, 4, 5, 6, 7],
            'qualified_subjects' => $this->all("SELECT sb.id, sb.name FROM sm_subjects sb WHERE sb.id IN (SELECT subject_id FROM sm_tch_subjects WHERE teacher_id = ?) OR sb.id = ?", [$id, $t['main_subject_id']])];
    }

    /* ------------------------------------------------------------------ ỨNG VIÊN / THAO TÁC */

    public function candidates(int $csId): ?array
    {
        $cs = $this->csRow($csId);
        if (!$cs) return null;
        $year = (int) $cs['school_year_id'];
        $loads = $this->loads($year);
        $homeId = (int) DB::table('sm_classes')->where('id', $cs['class_id'])->value('homeroom_teacher_id');
        $list = [];
        foreach ($this->qualified()[(int) $cs['subject_id']] ?? [] as $tid) {
            $t = $loads[$tid] ?? null; if (!$t) continue;
            $cur = $tid === (int) $cs['teacher_id'];
            $conf = $cur ? [] : $this->slotConflicts($tid, $csId, $year);
            $after = $t['periods'] + ($cur ? 0 : (int) $cs['periods']);
            $list[] = ['id' => $tid, 'code' => $t['code'], 'name' => $t['full_name'], 'periods' => $t['periods'], 'classes' => $t['classes'],
                'level' => $t['level'], 'after' => $after, 'after_level' => self::level($after), 'current' => $cur,
                'conflicts' => $conf, 'homeroom' => $t['homeroom']['name'] ?? null, 'class_homeroom' => $tid === $homeId];
        }
        usort($list, fn ($a, $b) => [$b['current'], count($a['conflicts']) > 0, $a['periods']] <=> [$a['current'], count($b['conflicts']) > 0, $b['periods']]);
        return ['cs' => $cs, 'candidates' => $list, 'limits' => ['min' => self::MIN, 'std' => self::STD, 'max' => self::MAX]];
    }

    private function fail(int $status, string $msg, ?string $code = null): array
    {
        return ['ok' => false, 'status' => $status, 'message' => $msg, 'code' => $code];
    }

    public function reassign(int $csId, int $teacherId, array $staff, bool $confirmOverload = false, string $action = 'assign.reassign'): array
    {
        $cs = $this->csRow($csId);
        if (!$cs) return $this->fail(404, 'Không tìm thấy phân công.');
        $t = DB::table('sm_teachers')->where('id', $teacherId)->first();
        if (!$t) return $this->fail(404, 'Không tìm thấy giáo viên.');
        if ($t->status !== 'active') return $this->fail(422, $t->full_name . ' hiện không còn hoạt động.');
        if ((int) $cs['teacher_id'] === $teacherId) return $this->fail(422, $t->full_name . ' đang được phân công môn này rồi.');
        if (!$this->isQualified($teacherId, (int) $cs['subject_id'])) return $this->fail(422, $t->full_name . ' không thuộc chuyên môn ' . $cs['subject'] . '.');
        $year = (int) $cs['school_year_id'];

        $conf = $this->slotConflicts($teacherId, $csId, $year);
        if ($conf) {
            $f = $conf[0];
            return $this->fail(422, 'Trùng lịch: ' . $t->full_name . ' đã dạy lớp ' . $f['class_name'] . ' vào ' . $f['label'] . (count($conf) > 1 ? ' (và ' . (count($conf) - 1) . ' tiết khác)' : '') . '.', 'conflict');
        }
        $load = $this->loads($year)[$teacherId]['periods'] ?? 0;
        if ($load + (int) $cs['periods'] > self::MAX && !$confirmOverload) {
            return $this->fail(422, $t->full_name . ' sẽ dạy ' . ($load + (int) $cs['periods']) . ' tiết/tuần, vượt định mức ' . self::MAX . ' tiết. Hãy xác nhận nếu vẫn muốn phân công.', 'overload');
        }

        DB::transaction(function () use ($csId, $teacherId, $cs, $year) {
            DB::table('sm_class_subjects')->where('id', $csId)->update(['teacher_id' => $teacherId]);
            try {
                DB::table('sm_grades')->where('class_id', $cs['class_id'])->where('subject_id', $cs['subject_id'])->where('school_year_id', $year)->update(['teacher_id' => $teacherId]);
            } catch (\Throwable $e) { /* bảng điểm có thể chưa có dữ liệu */ }
        });
        $this->log((int) $cs['class_id'], $staff, $action, ['cs' => $csId, 'subject' => $cs['subject'], 'from' => (int) $cs['teacher_id'], 'fromName' => $cs['teacher'],
            'to' => $teacherId, 'toName' => $t->full_name]);

        return ['ok' => true, 'status' => 200, 'message' => 'Đã phân công ' . $t->full_name . ' dạy ' . $cs['subject'] . ' lớp ' . $cs['class_name'] . '.',
            'data' => ['cs_id' => $csId, 'teacher_id' => $teacherId]];
    }

    /** Phân công 1 giáo viên cho nhiều lớp của cùng một môn. */
    public function bulk(int $subjectId, int $teacherId, array $classIds, array $staff, bool $confirm): array
    {
        $t = DB::table('sm_teachers')->where('id', $teacherId)->first();
        if (!$t) return $this->fail(404, 'Không tìm thấy giáo viên.');
        if (!$classIds) return $this->fail(422, 'Hãy chọn ít nhất một lớp.');
        $in = implode(',', array_fill(0, count($classIds), '?'));
        $rows = $this->all("SELECT cs.id, cs.teacher_id, c.id AS class_id, c.name AS class_name, c.school_year_id, sb.periods_per_week AS periods
            FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id JOIN sm_subjects sb ON sb.id = cs.subject_id
            WHERE cs.subject_id = ? AND cs.class_id IN ($in) ORDER BY c.grade, c.name", array_merge([$subjectId], array_map('intval', $classIds)));
        if (!$rows) return $this->fail(404, 'Không tìm thấy phân công phù hợp.');
        $year = (int) $rows[0]['school_year_id'];
        $add = 0; foreach ($rows as $r) if ((int) $r['teacher_id'] !== $teacherId) $add += (int) $r['periods'];
        $load = $this->loads($year)[$teacherId]['periods'] ?? 0;
        if ($load + $add > self::MAX && !$confirm) {
            return $this->fail(422, $t->full_name . ' sẽ dạy ' . ($load + $add) . ' tiết/tuần, vượt định mức ' . self::MAX . ' tiết. Hãy xác nhận nếu vẫn muốn phân công.', 'overload');
        }
        $results = []; $ok = 0;
        foreach ($rows as $r) {
            if ((int) $r['teacher_id'] === $teacherId) { $results[] = ['class_name' => $r['class_name'], 'ok' => true, 'message' => 'Đã phân công trước đó.']; continue; }
            $x = $this->reassign((int) $r['id'], $teacherId, $staff, true, 'assign.bulk');
            if ($x['ok']) $ok++;
            $results[] = ['class_name' => $r['class_name'], 'ok' => $x['ok'], 'message' => $x['message']];
        }
        return ['ok' => true, 'status' => 200, 'message' => "Đã phân công thành công $ok/" . count($rows) . ' lớp.', 'data' => ['results' => $results, 'done' => $ok]];
    }

    /** Đổi chéo giáo viên giữa hai lớp của cùng một môn. */
    public function swap(int $csA, int $csB, array $staff): array
    {
        $a = $this->csRow($csA); $b = $this->csRow($csB);
        if (!$a || !$b) return $this->fail(404, 'Không tìm thấy phân công.');
        if ((int) $a['subject_id'] !== (int) $b['subject_id']) return $this->fail(422, 'Chỉ đổi chéo được hai lớp của cùng một môn học.');
        if ((int) $a['teacher_id'] === (int) $b['teacher_id']) return $this->fail(422, 'Hai lớp đang do cùng một giáo viên phụ trách.');
        $year = (int) $a['school_year_id'];
        foreach ([[(int) $b['teacher_id'], $csA, $b['teacher']], [(int) $a['teacher_id'], $csB, $a['teacher']]] as [$tid, $cs, $name]) {
            $conf = $this->slotConflicts($tid, $cs, $year, [$csA, $csB]);
            if ($conf) return $this->fail(422, 'Trùng lịch: ' . $name . ' đã dạy lớp ' . $conf[0]['class_name'] . ' vào ' . $conf[0]['label'] . '.', 'conflict');
        }
        DB::transaction(function () use ($csA, $csB, $a, $b, $year) {
            DB::table('sm_class_subjects')->where('id', $csA)->update(['teacher_id' => $b['teacher_id']]);
            DB::table('sm_class_subjects')->where('id', $csB)->update(['teacher_id' => $a['teacher_id']]);
            try {
                DB::table('sm_grades')->where('class_id', $a['class_id'])->where('subject_id', $a['subject_id'])->where('school_year_id', $year)->update(['teacher_id' => $b['teacher_id']]);
                DB::table('sm_grades')->where('class_id', $b['class_id'])->where('subject_id', $b['subject_id'])->where('school_year_id', $year)->update(['teacher_id' => $a['teacher_id']]);
            } catch (\Throwable $e) {}
        });
        $this->log((int) $a['class_id'], $staff, 'assign.swap', ['cs' => $csA, 'subject' => $a['subject'], 'from' => (int) $a['teacher_id'], 'fromName' => $a['teacher'], 'to' => (int) $b['teacher_id'], 'toName' => $b['teacher']]);
        $this->log((int) $b['class_id'], $staff, 'assign.swap', ['cs' => $csB, 'subject' => $b['subject'], 'from' => (int) $b['teacher_id'], 'fromName' => $b['teacher'], 'to' => (int) $a['teacher_id'], 'toName' => $a['teacher']]);
        return ['ok' => true, 'status' => 200, 'message' => "Đã đổi chéo {$a['teacher']} (lớp {$a['class_name']}) với {$b['teacher']} (lớp {$b['class_name']}).", 'data' => []];
    }

    /* ------------------------------------------------------------------ ĐỀ XUẤT CÂN BẰNG */

    public function suggest(int $year): array
    {
        $loads = $this->loads($year);
        $qual = $this->qualified();
        $assign = $this->all("SELECT cs.id, cs.teacher_id, cs.subject_id, c.name AS class_name, sb.name AS subject, sb.periods_per_week AS periods
            FROM sm_class_subjects cs JOIN sm_classes c ON c.id = cs.class_id AND c.school_year_id = ?
            JOIN sm_subjects sb ON sb.id = cs.subject_id", [$year]);
        $work = []; foreach ($loads as $id => $t) $work[$id] = $t['periods'];
        $moved = [];
        $open = $this->openSubjectIds();
        $donors = array_filter($loads, fn ($t) => $t['status'] === 'active' && $t['periods'] > self::STD);
        uasort($donors, fn ($a, $b) => $b['periods'] <=> $a['periods']);
        $proposals = [];
        foreach ($donors as $did => $d) {
            foreach ($assign as $a) {
                if ((int) $a['teacher_id'] !== $did || isset($moved[$a['id']]) || in_array((int) $a['subject_id'], $open, true)) continue;
                if ($work[$did] <= self::STD) break;
                $p = (int) $a['periods'];
                $best = null;
                foreach ($qual[(int) $a['subject_id']] ?? [] as $rid) {
                    if ($rid === $did) continue;
                    $after = $work[$rid] + $p;
                    if ($after > self::STD || $after >= $work[$did]) continue;
                    if ($this->slotConflicts($rid, (int) $a['id'], $year)) continue;
                    if ($best === null || $work[$rid] < $work[$best]) $best = $rid;
                }
                if ($best === null) continue;
                $proposals[] = ['cs_id' => (int) $a['id'], 'class_name' => $a['class_name'], 'subject' => $a['subject'], 'periods' => $p,
                    'from_id' => $did, 'from' => $d['full_name'], 'from_before' => $work[$did], 'from_after' => $work[$did] - $p,
                    'to_id' => $best, 'to' => $loads[$best]['full_name'], 'to_before' => $work[$best], 'to_after' => $work[$best] + $p];
                $work[$did] -= $p; $work[$best] += $p; $moved[$a['id']] = true;
            }
        }
        $still = array_values(array_map(fn ($id) => ['id' => $id, 'name' => $loads[$id]['full_name'], 'periods' => $work[$id]],
            array_filter(array_keys($donors), fn ($id) => $work[$id] > self::STD)));
        return ['proposals' => $proposals, 'unresolved' => $still, 'limits' => ['std' => self::STD]];
    }

    public function applySuggestions(array $items, array $staff): array
    {
        $results = []; $ok = 0;
        foreach ($items as $it) {
            $x = $this->reassign((int) $it['cs_id'], (int) $it['teacher_id'], $staff, true, 'assign.balance');
            if ($x['ok']) $ok++;
            $results[] = ['cs_id' => (int) $it['cs_id'], 'ok' => $x['ok'], 'message' => $x['message']];
        }
        return ['ok' => true, 'status' => 200, 'message' => "Đã áp dụng $ok/" . count($items) . ' đề xuất.', 'data' => ['results' => $results, 'done' => $ok]];
    }

    /* ------------------------------------------------------------------ XUNG ĐỘT */

    public function conflicts(int $year): array
    {
        $slots = [];
        foreach ($this->all("SELECT tt.weekday, tt.period, cs.id AS cs_id, cs.teacher_id, c.name AS class_name, sb.name AS subject, t.full_name AS teacher, t.code
                FROM sm_timetable tt JOIN sm_class_subjects cs ON cs.id = tt.class_subject_id
                JOIN sm_classes c ON c.id = tt.class_id AND c.school_year_id = ?
                JOIN sm_subjects sb ON sb.id = cs.subject_id JOIN sm_teachers t ON t.id = cs.teacher_id", [$year]) as $r) {
            $slots[$r['teacher_id'] . '-' . $r['weekday'] . '-' . $r['period']][] = $r;
        }
        $out = [];
        foreach ($slots as $list) {
            if (count($list) < 2) continue;
            $f = $list[0];
            $out[] = ['teacher_id' => (int) $f['teacher_id'], 'teacher' => $f['teacher'], 'code' => $f['code'], 'weekday' => (int) $f['weekday'],
                'weekday_label' => self::WEEKDAY[(int) $f['weekday']] ?? '', 'period' => (int) $f['period'],
                'items' => array_map(fn ($i) => ['cs_id' => (int) $i['cs_id'], 'class_name' => $i['class_name'], 'subject' => $i['subject']], $list)];
        }
        usort($out, fn ($a, $b) => [$a['teacher'], $a['weekday'], $a['period']] <=> [$b['teacher'], $b['weekday'], $b['period']]);
        return $out;
    }

    /* ------------------------------------------------------------------ NHẬT KÝ */

    public function history(int $year, int $page = 1, int $per = 20, string $q = '', string $action = ''): array
    {
        $sql = "FROM sm_class_activity a JOIN sm_classes c ON c.id = a.class_id AND c.school_year_id = ?
                LEFT JOIN sm_staff_accounts s ON s.id = a.user_id WHERE a.action LIKE 'assign.%'";
        $b = [$year];
        if ($action !== '') { $sql .= ' AND a.action = ?'; $b[] = 'assign.' . $action; }
        if ($q !== '') { $sql .= ' AND (c.name LIKE ? OR a.detail LIKE ? OR s.full_name LIKE ?)'; array_push($b, "%$q%", "%$q%", "%$q%"); }
        $total = (int) DB::selectOne("SELECT COUNT(*) n $sql", $b)->n;
        $per = min(max($per, 1), 100); $page = max($page, 1);
        $rows = $this->all("SELECT a.id, a.class_id, c.name AS class_name, a.action, a.detail, a.created_at, s.full_name AS staff $sql
            ORDER BY a.id DESC LIMIT $per OFFSET " . (($page - 1) * $per), $b);
        $cur = [];
        foreach ($rows as &$r) {
            $d = json_decode((string) $r['detail'], true) ?: [];
            $r['d'] = $d;
            $r['can_undo'] = false;
            if (isset($d['cs'], $d['from'], $d['to']) && in_array($r['action'], ['assign.reassign', 'assign.bulk', 'assign.balance', 'assign.swap'], true)) {
                $cur[$d['cs']] ??= (int) DB::table('sm_class_subjects')->where('id', $d['cs'])->value('teacher_id');
                $r['can_undo'] = $cur[$d['cs']] === (int) $d['to'];
            }
            unset($r['detail']);
        }
        unset($r);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per_page' => $per];
    }
}