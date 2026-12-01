<?php

namespace Modules\Competition\Support;

use Illuminate\Support\Facades\DB;

/**
 * Truy vấn & tính toán của module Thi đua (toàn bộ dùng SQL thật, không dữ liệu giả).
 * Bảng: sm_cp_periods / sm_cp_criteria / sm_cp_entries / sm_cp_awards / sm_cp_settings / sm_cp_log
 * Liên kết: sm_classes, sm_teachers, sm_enrollments, sm_att_records (chuyên cần), sm_grades (học lực).
 */
class CompRepo
{
    public const GROUPS = [
        'study' => 'Học tập', 'attendance' => 'Chuyên cần', 'discipline' => 'Nề nếp – kỷ luật',
        'hygiene' => 'Vệ sinh', 'movement' => 'Phong trào', 'other' => 'Khác',
    ];
    public const TIERS = ['excellent' => 'Xuất sắc', 'good' => 'Tốt', 'pass' => 'Khá', 'weak' => 'Cần cố gắng'];
    public const AWARD_TYPES = [
        'first' => 'Giải Nhất toàn trường', 'second' => 'Giải Nhì toàn trường', 'third' => 'Giải Ba toàn trường',
        'grade_first' => 'Nhất khối', 'progress' => 'Lớp tiến bộ nhất', 'special' => 'Khen thưởng đặc biệt',
    ];

    /* ------------------------------ tiện ích SQL ------------------------------ */
    public function rows(string $sql, array $b = []): array
    {
        return array_map(fn ($o) => (array) $o, DB::select($sql, $b));
    }

    public function one(string $sql, array $b = []): ?array
    {
        $r = $this->rows($sql, $b);
        return $r[0] ?? null;
    }

    public function exec(string $sql, array $b = []): int
    {
        return DB::update($sql, $b);
    }

    public function insert(string $sql, array $b = []): int
    {
        DB::insert($sql, $b);
        return (int) DB::getPdo()->lastInsertId();
    }

    public function ready(): bool
    {
        foreach (['sm_cp_periods', 'sm_cp_criteria', 'sm_cp_entries', 'sm_cp_awards', 'sm_cp_settings'] as $t) {
            if (! $this->tableExists($t)) return false;
        }
        return true;
    }

    public function tableExists(string $t): bool
    {
        return (bool) $this->one('SELECT 1 AS x FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1', [$t]);
    }

    private function num($v, int $d = 1): float
    {
        return round((float) $v, $d);
    }

    /* ------------------------------ cài đặt ------------------------------ */
    public function settings(): array
    {
        $o = [];
        foreach ($this->rows('SELECT k, v FROM sm_cp_settings') as $r) $o[$r['k']] = $r['v'];
        return $o + ['base_score' => '100', 'tier_excellent' => '105', 'tier_good' => '98', 'tier_pass' => '90', 'att_target' => '96', 'att_factor' => '1.0', 'gpa_target' => '6.5', 'gpa_factor' => '4.0', 'require_approval' => '1'];
    }

    public function settingRows(): array
    {
        return $this->rows('SELECT k, v, label FROM sm_cp_settings ORDER BY k');
    }

    public function setSetting(string $k, string $v): void
    {
        $this->exec('UPDATE sm_cp_settings SET v = ? WHERE k = ?', [$v, $k]);
    }

    /* ------------------------------ năm học, lớp ------------------------------ */
    public function year(): ?array
    {
        return $this->one('SELECT id, label, start_date, end_date FROM sm_school_years ORDER BY is_current DESC, id DESC LIMIT 1');
    }

    public function classes(int $year): array
    {
        return $this->rows(
            'SELECT c.id, c.name, c.grade, c.homeroom_teacher_id, t.full_name AS homeroom,
                    (SELECT COUNT(*) FROM sm_enrollments en WHERE en.class_id = c.id AND en.school_year_id = c.school_year_id) AS students
             FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
             WHERE c.school_year_id = ? ORDER BY c.grade, c.name',
            [$year]
        );
    }

    public function classOne(int $id): ?array
    {
        return $this->one(
            'SELECT c.id, c.name, c.grade, c.school_year_id, c.homeroom_teacher_id, t.full_name AS homeroom, t.code AS homeroom_code,
                    (SELECT COUNT(*) FROM sm_enrollments en WHERE en.class_id = c.id AND en.school_year_id = c.school_year_id) AS students
             FROM sm_classes c LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id WHERE c.id = ?',
            [$id]
        );
    }

    /* ------------------------------ kỳ thi đua ------------------------------ */
    public function periods(int $year): array
    {
        return $this->rows(
            "SELECT p.*,
                (SELECT COUNT(*) FROM sm_cp_entries e WHERE e.period_id = p.id) AS entries,
                (SELECT COUNT(*) FROM sm_cp_entries e WHERE e.period_id = p.id AND e.status = 'pending') AS pending,
                (SELECT COUNT(*) FROM sm_cp_awards a WHERE a.period_id = p.id) AS awards
             FROM sm_cp_periods p WHERE p.school_year_id = ? ORDER BY p.start_date DESC, p.id DESC",
            [$year]
        );
    }

    public function period(int $id): ?array
    {
        return $this->one(
            "SELECT p.*,
                (SELECT COUNT(*) FROM sm_cp_entries e WHERE e.period_id = p.id) AS entries,
                (SELECT COUNT(*) FROM sm_cp_entries e WHERE e.period_id = p.id AND e.status = 'pending') AS pending,
                (SELECT COUNT(*) FROM sm_cp_awards a WHERE a.period_id = p.id) AS awards
             FROM sm_cp_periods p WHERE p.id = ?",
            [$id]
        );
    }

    /** Kỳ mặc định khi mở trang: kỳ đang mở mới nhất → kỳ đã chốt/công bố mới nhất → kỳ bất kỳ. */
    public function defaultPeriod(int $year): ?int
    {
        foreach (["status = 'open'", "status IN ('closed','published')", '1 = 1'] as $w) {
            $r = $this->one("SELECT id FROM sm_cp_periods WHERE school_year_id = ? AND $w ORDER BY start_date DESC, id DESC LIMIT 1", [$year]);
            if ($r) return (int) $r['id'];
        }
        return null;
    }

    public function previousPeriod(array $p): ?array
    {
        return $this->one(
            "SELECT * FROM sm_cp_periods WHERE school_year_id = ? AND kind = ? AND start_date < ? AND status IN ('closed','published','open') ORDER BY start_date DESC LIMIT 1",
            [$p['school_year_id'], $p['kind'], $p['start_date']]
        );
    }

    public function overlap(int $year, string $kind, string $from, string $to, ?int $except = null): ?array
    {
        return $this->one(
            'SELECT id, name FROM sm_cp_periods WHERE school_year_id = ? AND kind = ? AND start_date <= ? AND end_date >= ? AND id <> ? LIMIT 1',
            [$year, $kind, $to, $from, $except ?? 0]
        );
    }

    /* ------------------------------ tiêu chí ------------------------------ */
    public function criteria(bool $onlyActive = false): array
    {
        $rows = $this->rows(
            'SELECT k.*, (SELECT COUNT(*) FROM sm_cp_entries e WHERE e.criterion_id = k.id) AS used
             FROM sm_cp_criteria k ' . ($onlyActive ? 'WHERE k.active = 1 ' : '') . 'ORDER BY FIELD(k.group_key, "study","attendance","discipline","hygiene","movement","other"), k.sort, k.id'
        );
        foreach ($rows as &$r) {
            foreach (['default_points', 'max_points'] as $f) $r[$f] = $this->num($r[$f]);
            foreach (['active', 'is_system', 'used'] as $f) $r[$f] = (int) $r[$f];
        }
        return $rows;
    }

    public function criterion(int $id): ?array
    {
        return $this->one('SELECT k.*, (SELECT COUNT(*) FROM sm_cp_entries e WHERE e.criterion_id = k.id) AS used FROM sm_cp_criteria k WHERE k.id = ?', [$id]);
    }

    /* ------------------------------ xếp hạng ------------------------------ */
    public function tierOf(float $total, array $st): string
    {
        if ($total >= (float) $st['tier_excellent']) return 'excellent';
        if ($total >= (float) $st['tier_good']) return 'good';
        if ($total >= (float) $st['tier_pass']) return 'pass';
        return 'weak';
    }

    /**
     * Bảng xếp hạng một kỳ: điểm = điểm gốc + tổng điểm đã duyệt.
     * Xếp theo tổng điểm giảm dần; bằng điểm thì lớp ít điểm trừ hơn xếp trên, rồi theo tên lớp.
     */
    public function ranking(array $period): array
    {
        $st = $this->settings();
        $base = (float) $period['base_score'];
        $groupSql = '';
        foreach (array_keys(self::GROUPS) as $g) {
            $groupSql .= ", COALESCE(SUM(CASE WHEN e.status = 'approved' AND k.group_key = '$g' THEN e.points END), 0) AS g_$g";
        }
        $rows = $this->rows(
            "SELECT c.id, c.name, c.grade, c.homeroom_teacher_id, t.full_name AS homeroom,
                    (SELECT COUNT(*) FROM sm_enrollments en WHERE en.class_id = c.id AND en.school_year_id = c.school_year_id) AS students,
                    COALESCE(SUM(CASE WHEN e.status = 'approved' THEN e.points END), 0) AS delta,
                    COALESCE(SUM(CASE WHEN e.status = 'approved' AND e.points > 0 THEN e.points END), 0) AS plus,
                    COALESCE(SUM(CASE WHEN e.status = 'approved' AND e.points < 0 THEN e.points END), 0) AS minus,
                    COALESCE(SUM(e.status = 'approved'), 0) AS entries,
                    COALESCE(SUM(e.status = 'pending'), 0) AS pending
                    $groupSql
             FROM sm_classes c
             LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
             LEFT JOIN sm_cp_entries e ON e.class_id = c.id AND e.period_id = ?
             LEFT JOIN sm_cp_criteria k ON k.id = e.criterion_id
             WHERE c.school_year_id = ?
             GROUP BY c.id, c.name, c.grade, c.homeroom_teacher_id, t.full_name",
            [$period['id'], $period['school_year_id']]
        );
        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
            $r['grade'] = (int) $r['grade'];
            $r['students'] = (int) $r['students'];
            $r['entries'] = (int) $r['entries'];
            $r['pending'] = (int) $r['pending'];
            $r['delta'] = $this->num($r['delta']);
            $r['plus'] = $this->num($r['plus']);
            $r['minus'] = $this->num($r['minus']);
            $r['total'] = $this->num($base + $r['delta']);
            $r['groups'] = [];
            foreach (array_keys(self::GROUPS) as $g) { $r['groups'][$g] = $this->num($r['g_' . $g]); unset($r['g_' . $g]); }
            $r['tier'] = $this->tierOf($r['total'], $st);
        }
        unset($r);
        usort($rows, fn ($a, $b) => [$b['total'], $b['minus'], $a['name']] <=> [$a['total'], $a['minus'], $b['name']]);
        $rank = 0; $prev = null; $i = 0;
        foreach ($rows as &$r) {
            $i++;
            if ($prev === null || $r['total'] !== $prev) { $rank = $i; $prev = $r['total']; }
            $r['rank'] = $rank;
        }
        unset($r);
        $byGrade = [];
        foreach ($rows as &$r) {
            $g = $r['grade'];
            $byGrade[$g] = ($byGrade[$g] ?? ['n' => 0, 'rank' => 0, 'prev' => null]);
            $byGrade[$g]['n']++;
            if ($byGrade[$g]['prev'] === null || $r['total'] !== $byGrade[$g]['prev']) { $byGrade[$g]['rank'] = $byGrade[$g]['n']; $byGrade[$g]['prev'] = $r['total']; }
            $r['rank_grade'] = $byGrade[$g]['rank'];
        }
        unset($r);
        return $rows;
    }

    /** class_id => ['rank'=>, 'total'=>] của một kỳ (để so sánh tiến bộ). */
    public function rankMap(array $period): array
    {
        $m = [];
        foreach ($this->ranking($period) as $r) $m[$r['id']] = ['rank' => $r['rank'], 'total' => $r['total']];
        return $m;
    }

    /* ------------------------------ tổng quan ------------------------------ */
    public function overview(array $period): array
    {
        $rk = $this->ranking($period);
        $n = count($rk);
        $totals = array_column($rk, 'total');
        $tiers = ['excellent' => 0, 'good' => 0, 'pass' => 0, 'weak' => 0];
        foreach ($rk as $r) $tiers[$r['tier']]++;

        $groups = [];
        foreach (self::GROUPS as $key => $label) {
            $groups[] = ['key' => $key, 'label' => $label, 'plus' => $this->num(array_sum(array_map(fn ($r) => max(0, $r['groups'][$key]), $rk))), 'minus' => $this->num(array_sum(array_map(fn ($r) => min(0, $r['groups'][$key]), $rk))), 'net' => $this->num(array_sum(array_map(fn ($r) => $r['groups'][$key], $rk)))];
        }
        // Cộng/trừ theo từng tiêu chí để biết nguyên nhân mất điểm nhiều nhất
        $plusSum = $this->rows(
            "SELECT k.name, k.group_key, COUNT(*) AS times, SUM(e.points) AS pts FROM sm_cp_entries e JOIN sm_cp_criteria k ON k.id = e.criterion_id
             WHERE e.period_id = ? AND e.status = 'approved' GROUP BY k.id, k.name, k.group_key ORDER BY pts ASC LIMIT 5",
            [$period['id']]
        );
        $topLoss = array_values(array_filter($plusSum, fn ($x) => (float) $x['pts'] < 0));
        foreach ($topLoss as &$x) { $x['pts'] = $this->num($x['pts']); $x['times'] = (int) $x['times']; }
        unset($x);

        $grades = [];
        foreach ($rk as $r) {
            $g = $r['grade'];
            $grades[$g] = $grades[$g] ?? ['grade' => $g, 'classes' => 0, 'sum' => 0, 'best' => null];
            $grades[$g]['classes']++;
            $grades[$g]['sum'] += $r['total'];
            if (! $grades[$g]['best'] || $r['total'] > $grades[$g]['best']['total']) $grades[$g]['best'] = ['id' => $r['id'], 'name' => $r['name'], 'total' => $r['total']];
        }
        ksort($grades);
        $grades = array_values(array_map(fn ($g) => ['grade' => $g['grade'], 'classes' => $g['classes'], 'avg' => $this->num($g['sum'] / max(1, $g['classes'])), 'best' => $g['best']], $grades));

        $trend = [];
        foreach (array_reverse($this->periods((int) $period['school_year_id'])) as $p) {
            if ($p['status'] === 'draft') continue;
            $r2 = $p['id'] == $period['id'] ? $rk : $this->ranking($p);
            if (! $r2) continue;
            $tot = array_column($r2, 'total');
            $trend[] = ['id' => (int) $p['id'], 'name' => $p['name'], 'status' => $p['status'], 'avg' => $this->num(array_sum($tot) / count($tot)), 'max' => max($tot), 'min' => min($tot), 'top' => $r2[0]['name']];
        }

        $recent = $this->rows(
            "SELECT e.id, e.points, e.event_date, e.note, e.status, c.name AS class_name, k.name AS criterion, k.group_key
             FROM sm_cp_entries e JOIN sm_classes c ON c.id = e.class_id JOIN sm_cp_criteria k ON k.id = e.criterion_id
             WHERE e.period_id = ? ORDER BY e.created_at DESC, e.id DESC LIMIT 8",
            [$period['id']]
        );
        foreach ($recent as &$x) $x['points'] = $this->num($x['points']);
        unset($x);

        return [
            'kpi' => [
                'classes' => $n,
                'entries' => (int) array_sum(array_column($rk, 'entries')),
                'pending' => (int) array_sum(array_column($rk, 'pending')),
                'avg' => $n ? $this->num(array_sum($totals) / $n) : null,
                'max' => $n ? max($totals) : null, 'min' => $n ? min($totals) : null,
                'plus' => $this->num(array_sum(array_column($rk, 'plus'))), 'minus' => $this->num(array_sum(array_column($rk, 'minus'))),
            ],
            'top' => array_slice($rk, 0, 5),
            'bottom' => array_slice(array_reverse($rk), 0, 5),
            'tiers' => $tiers, 'groups' => $groups, 'top_loss' => $topLoss, 'grades' => $grades, 'trend' => $trend, 'recent' => $recent,
        ];
    }

    /* ------------------------------ chi tiết một lớp ------------------------------ */
    public function classDetail(array $period, array $class): array
    {
        $rk = $this->ranking($period);
        $me = null;
        foreach ($rk as $r) if ($r['id'] === (int) $class['id']) $me = $r;

        $entries = $this->rows(
            "SELECT e.id, e.points, e.event_date, e.note, e.source, e.status, e.recorded_by, e.approved_by, e.reject_reason, k.name AS criterion, k.group_key, k.code
             FROM sm_cp_entries e JOIN sm_cp_criteria k ON k.id = e.criterion_id
             WHERE e.period_id = ? AND e.class_id = ? ORDER BY e.event_date DESC, e.id DESC LIMIT 200",
            [$period['id'], $class['id']]
        );
        foreach ($entries as &$x) $x['points'] = $this->num($x['points']);
        unset($x);

        $history = [];
        foreach (array_reverse($this->periods((int) $period['school_year_id'])) as $p) {
            if ($p['status'] === 'draft') continue;
            foreach ($this->ranking($p) as $r) {
                if ($r['id'] === (int) $class['id']) $history[] = ['period_id' => (int) $p['id'], 'name' => $p['name'], 'status' => $p['status'], 'total' => $r['total'], 'rank' => $r['rank'], 'of' => count($this->ranking($p))];
            }
        }

        $awards = $this->rows(
            'SELECT a.id, a.title, a.award_type, a.rank_no, a.total, p.name AS period_name FROM sm_cp_awards a JOIN sm_cp_periods p ON p.id = a.period_id WHERE a.class_id = ? ORDER BY a.created_at DESC, a.id DESC LIMIT 20',
            [$class['id']]
        );

        return [
            'class' => $class, 'period' => $period, 'summary' => $me, 'total_classes' => count($rk),
            'entries' => $entries, 'history' => $history, 'awards' => $awards, 'link' => $this->classLinks($period, (int) $class['id'], (int) $class['school_year_id']),
        ];
    }

    /** Dữ liệu liên thông từ các phân hệ khác (điểm danh, sổ điểm). Bảng chưa có thì trả null, không báo lỗi. */
    public function classLinks(array $period, int $classId, int $year): array
    {
        return ['attendance' => $this->attendanceRate($classId, $year, $period['start_date'], $period['end_date']), 'gpa' => $this->gpa($classId, $year, $this->semesterOf($period))];
    }

    public function semesterOf(array $period): ?int
    {
        if ($period['kind'] === 'year') return null;
        if ($period['kind'] === 'semester') return (int) date('n', strtotime($period['start_date'])) >= 8 || (int) date('n', strtotime($period['start_date'])) === 1 ? 1 : 2;
        $m = (int) date('n', strtotime($period['start_date']));
        return ($m >= 9 || $m === 1) ? 1 : 2;
    }

    /** Tỷ lệ chuyên cần = 1 − (lượt vắng KHÔNG phép ÷ tổng lượt điểm danh) của học sinh trong lớp. */
    public function attendanceRate(int $classId, int $year, string $from, string $to): ?array
    {
        if (! $this->tableExists('sm_att_records')) return null;
        $r = $this->one(
            "SELECT COUNT(*) AS total, SUM(a.status = 'unexcused') AS unexcused, SUM(a.status = 'excused') AS excused, SUM(a.status = 'late') AS late
             FROM sm_att_records a JOIN sm_enrollments en ON en.student_id = a.student_id AND en.school_year_id = ? AND en.class_id = ?
             WHERE a.school_year_id = ? AND a.att_date BETWEEN ? AND ?",
            [$year, $classId, $year, $from, $to]
        );
        if (! $r || ! (int) $r['total']) return null;
        return ['total' => (int) $r['total'], 'unexcused' => (int) $r['unexcused'], 'excused' => (int) $r['excused'], 'late' => (int) $r['late'],
            'rate' => round(100 * (1 - (int) $r['unexcused'] / (int) $r['total']), 2)];
    }

    public function gpa(int $classId, int $year, ?int $semester): ?array
    {
        if (! $this->tableExists('sm_grades')) return null;
        $r = $this->one(
            'SELECT ROUND(AVG(tbm), 2) AS avg, COUNT(DISTINCT student_id) AS students FROM sm_grades WHERE class_id = ? AND school_year_id = ? AND tbm IS NOT NULL' . ($semester ? ' AND semester = ?' : ''),
            $semester ? [$classId, $year, $semester] : [$classId, $year]
        );
        return $r && $r['avg'] !== null ? ['avg' => (float) $r['avg'], 'students' => (int) $r['students']] : null;
    }

    /* ------------------------------ ghi nhận điểm ------------------------------ */
    public function entries(array $q, int $page, int $per): array
    {
        $w = ['e.period_id = ?']; $b = [(int) $q['period_id']];
        foreach (['class_id' => 'e.class_id', 'criterion_id' => 'e.criterion_id'] as $k => $col) {
            if (! empty($q[$k])) { $w[] = "$col = ?"; $b[] = (int) $q[$k]; }
        }
        if (! empty($q['status']) && in_array($q['status'], ['pending', 'approved', 'rejected'], true)) { $w[] = 'e.status = ?'; $b[] = $q['status']; }
        if (! empty($q['group']) && isset(self::GROUPS[$q['group']])) { $w[] = 'k.group_key = ?'; $b[] = $q['group']; }
        if (! empty($q['grade'])) { $w[] = 'c.grade = ?'; $b[] = (int) $q['grade']; }
        if (! empty($q['kind']) && in_array($q['kind'], ['plus', 'minus'], true)) { $w[] = $q['kind'] === 'plus' ? 'e.points > 0' : 'e.points < 0'; }
        if (! empty($q['q'])) {
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], trim($q['q'])) . '%';
            $w[] = '(c.name LIKE ? OR k.name LIKE ? OR e.note LIKE ? OR e.recorded_by LIKE ?)';
            array_push($b, $like, $like, $like, $like);
        }
        $where = implode(' AND ', $w);
        $from = 'FROM sm_cp_entries e JOIN sm_classes c ON c.id = e.class_id JOIN sm_cp_criteria k ON k.id = e.criterion_id';
        $total = (int) ($this->one("SELECT COUNT(*) AS n $from WHERE $where", $b)['n'] ?? 0);
        $per = max(5, min(100, $per));
        $last = max(1, (int) ceil($total / $per));
        $page = max(1, min($page, $last));
        $items = $this->rows(
            "SELECT e.id, e.period_id, e.class_id, e.criterion_id, e.points, e.event_date, e.note, e.source, e.status, e.recorded_by, e.approved_by, e.approved_at, e.reject_reason, e.created_at,
                    c.name AS class_name, c.grade, k.name AS criterion, k.code, k.group_key
             $from WHERE $where ORDER BY e.event_date DESC, e.id DESC LIMIT $per OFFSET " . (($page - 1) * $per),
            $b
        );
        foreach ($items as &$x) { $x['points'] = $this->num($x['points']); $x['id'] = (int) $x['id']; }
        unset($x);
        $counts = $this->one("SELECT COALESCE(SUM(status='pending'),0) AS pending, COALESCE(SUM(status='approved'),0) AS approved, COALESCE(SUM(status='rejected'),0) AS rejected FROM sm_cp_entries WHERE period_id = ?", [(int) $q['period_id']]);
        return ['items' => $items, 'total' => $total, 'page' => $page, 'last_page' => $last, 'per_page' => $per, 'counts' => array_map('intval', $counts ?: [])];
    }

    public function entry(int $id): ?array
    {
        return $this->one(
            'SELECT e.*, c.name AS class_name, k.name AS criterion, k.kind AS criterion_kind, k.max_points FROM sm_cp_entries e JOIN sm_classes c ON c.id = e.class_id JOIN sm_cp_criteria k ON k.id = e.criterion_id WHERE e.id = ?',
            [$id]
        );
    }

    /* ------------------------------ đồng bộ tự động từ phân hệ khác ------------------------------ */
    public function sync(array $period, string $actor): array
    {
        $st = $this->settings();
        $classes = $this->classes((int) $period['school_year_id']);
        $crit = $this->rows("SELECT * FROM sm_cp_criteria WHERE auto_source <> 'none' AND active = 1");
        $out = ['attendance' => 0, 'grades' => 0, 'skipped' => 0, 'details' => []];
        if (! $crit) return $out + ['message' => 'Không có tiêu chí tự động đang bật'];

        $this->exec("DELETE FROM sm_cp_entries WHERE period_id = ? AND source = 'auto'", [$period['id']]);
        $sem = $this->semesterOf($period);
        foreach ($crit as $k) {
            $cap = (float) $k['max_points'];
            foreach ($classes as $c) {
                $pts = null; $note = '';
                if ($k['auto_source'] === 'attendance') {
                    $a = $this->attendanceRate((int) $c['id'], (int) $period['school_year_id'], $period['start_date'], $period['end_date']);
                    if (! $a) { $out['skipped']++; continue; }
                    $pts = ($a['rate'] - (float) $st['att_target']) * (float) $st['att_factor'];
                    $note = "Chuyên cần {$a['rate']}% (chuẩn {$st['att_target']}%) · {$a['unexcused']} lượt vắng không phép / {$a['total']} lượt";
                } else {
                    $g = $this->gpa((int) $c['id'], (int) $period['school_year_id'], $sem);
                    if (! $g) { $out['skipped']++; continue; }
                    $pts = ($g['avg'] - (float) $st['gpa_target']) * (float) $st['gpa_factor'];
                    $note = "Điểm TB môn của lớp {$g['avg']} (chuẩn {$st['gpa_target']}) · {$g['students']} học sinh";
                }
                $pts = round(max(-$cap, min($cap, $pts)), 1);
                if ($pts == 0.0) continue;
                $this->insert(
                    "INSERT INTO sm_cp_entries (period_id, class_id, criterion_id, points, event_date, note, source, status, recorded_by, approved_by, approved_at) VALUES (?,?,?,?,?,?,'auto','approved',?,?,NOW())",
                    [$period['id'], $c['id'], $k['id'], $pts, $period['end_date'] < date('Y-m-d') ? $period['end_date'] : date('Y-m-d'), $note, 'Hệ thống (đồng bộ)', $actor]
                );
                $out[$k['auto_source']]++;
            }
        }
        return $out;
    }

    /* ------------------------------ khen thưởng ------------------------------ */
    public function awards(int $periodId): array
    {
        $rows = $this->rows(
            "SELECT a.id, a.period_id, a.class_id, a.award_type, a.title, a.rank_no, a.total, a.note, a.auto_generated, a.decided_by, a.created_at,
                    c.name AS class_name, c.grade, t.full_name AS homeroom
             FROM sm_cp_awards a JOIN sm_classes c ON c.id = a.class_id LEFT JOIN sm_teachers t ON t.id = c.homeroom_teacher_id
             WHERE a.period_id = ? ORDER BY FIELD(a.award_type,'first','second','third','grade_first','progress','special'), c.grade, c.name",
            [$periodId]
        );
        foreach ($rows as &$r) { $r['total'] = $r['total'] === null ? null : $this->num($r['total']); $r['auto_generated'] = (int) $r['auto_generated']; }
        return $rows;
    }

    /** Sinh danh hiệu tự động khi công bố: Top 3 toàn trường, nhất khối, lớp tiến bộ nhất (so với kỳ trước). */
    public function generateAwards(array $period, string $actor): int
    {
        $this->exec('DELETE FROM sm_cp_awards WHERE period_id = ? AND auto_generated = 1', [$period['id']]);
        $rk = $this->ranking($period);
        $n = 0;
        $put = function (array $r, string $type, string $title, ?int $rankNo, string $note = '') use ($period, $actor, &$n) {
            $n += $this->exec(
                'INSERT IGNORE INTO sm_cp_awards (period_id, class_id, award_type, title, rank_no, total, note, auto_generated, decided_by) VALUES (?,?,?,?,?,?,?,1,?)',
                [$period['id'], $r['id'], $type, $title, $rankNo, $r['total'], $note ?: null, $actor]
            ) > 0 ? 1 : 0;
        };
        $map = [1 => ['first', 'Giải Nhất thi đua toàn trường'], 2 => ['second', 'Giải Nhì thi đua toàn trường'], 3 => ['third', 'Giải Ba thi đua toàn trường']];
        foreach ($rk as $r) {
            if ($r['rank'] <= 3) $put($r, $map[$r['rank']][0], $map[$r['rank']][1], $r['rank']);
            if ($r['rank_grade'] === 1) $put($r, 'grade_first', 'Nhất khối ' . $r['grade'], 1);
        }
        $prev = $this->previousPeriod($period);
        if ($prev) {
            $pm = $this->rankMap($prev);
            $best = null;
            foreach ($rk as $r) {
                if (! isset($pm[$r['id']])) continue;
                $gain = $pm[$r['id']]['rank'] - $r['rank'];
                if ($gain >= 3 && (! $best || $gain > $best[1])) $best = [$r, $gain, $pm[$r['id']]['rank']];
            }
            if ($best) $put($best[0], 'progress', 'Lớp tiến bộ nhất', null, "Tăng {$best[1]} hạng (từ hạng {$best[2]} lên hạng {$best[0]['rank']}) so với {$prev['name']}");
        }
        return $n;
    }

    /* ------------------------------ nhật ký ------------------------------ */
    public function log(?int $periodId, string $actor, string $action, string $summary): void
    {
        if (! $this->tableExists('sm_cp_log')) return;
        $this->exec('INSERT INTO sm_cp_log (period_id, actor, action, summary) VALUES (?,?,?,?)', [$periodId, $actor, $action, mb_substr($summary, 0, 255)]);
    }

    public function logs(?int $periodId, int $limit = 60): array
    {
        $limit = max(10, min(200, $limit));
        return $periodId
            ? $this->rows("SELECT id, period_id, actor, action, summary, created_at FROM sm_cp_log WHERE period_id = ? ORDER BY id DESC LIMIT $limit", [$periodId])
            : $this->rows("SELECT id, period_id, actor, action, summary, created_at FROM sm_cp_log ORDER BY id DESC LIMIT $limit");
    }

    /* ------------------------------ báo cáo ------------------------------ */
    public function report(array $period): array
    {
        $rk = $this->ranking($period);
        $tiers = ['excellent' => 0, 'good' => 0, 'pass' => 0, 'weak' => 0];
        foreach ($rk as $r) $tiers[$r['tier']]++;
        $byGrade = [];
        foreach ($rk as $r) $byGrade[$r['grade']][] = $r;
        ksort($byGrade);
        $prev = $this->previousPeriod($period);
        $pm = $prev ? $this->rankMap($prev) : [];
        foreach ($rk as &$r) {
            $r['prev_rank'] = $pm[$r['id']]['rank'] ?? null;
            $r['prev_total'] = $pm[$r['id']]['total'] ?? null;
            $r['move'] = isset($pm[$r['id']]) ? $pm[$r['id']]['rank'] - $r['rank'] : null;
        }
        unset($r);
        $criteria = $this->rows(
            "SELECT k.code, k.name, k.group_key, COUNT(*) AS times, SUM(e.points) AS pts FROM sm_cp_entries e JOIN sm_cp_criteria k ON k.id = e.criterion_id
             WHERE e.period_id = ? AND e.status = 'approved' GROUP BY k.id, k.code, k.name, k.group_key ORDER BY ABS(SUM(e.points)) DESC",
            [$period['id']]
        );
        foreach ($criteria as &$c) { $c['times'] = (int) $c['times']; $c['pts'] = $this->num($c['pts']); }
        unset($c);
        return ['period' => $period, 'previous' => $prev, 'ranking' => $rk, 'by_grade' => $byGrade, 'tiers' => $tiers, 'criteria' => $criteria, 'awards' => $this->awards((int) $period['id'])];
    }
}
