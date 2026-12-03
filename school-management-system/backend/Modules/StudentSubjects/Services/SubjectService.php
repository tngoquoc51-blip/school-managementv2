<?php
// Đặt tại: backend/Modules/StudentSubjects/Services/SubjectService.php

namespace Modules\StudentSubjects\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Chi tiết môn học (cổng học sinh) – dữ liệu thật:
 * sm_grades · sm_class_subjects · sm_subjects · sm_teachers · sm_enrollments · sm_conduct
 * sm_exam_schedules/periods · sm_homework(+submissions) · sm_att_lessons · sm_timetable · sm_grade_changes
 * và 3 bảng mới: sm_hs_subject_goals · sm_hs_subject_notes · sm_hs_grade_reviews (database/sql/student_subjects.sql)
 */
class SubjectService
{
    private const COLS = ['tx1' => 'Thường xuyên 1', 'tx2' => 'Thường xuyên 2', 'tx3' => 'Thường xuyên 3', 'tx4' => 'Thường xuyên 4', 'gk' => 'Giữa kỳ', 'ck' => 'Cuối kỳ', 'tbm' => 'Trung bình môn'];
    private const WEEKDAY = [2 => 'Thứ 2', 3 => 'Thứ 3', 4 => 'Thứ 4', 5 => 'Thứ 5', 6 => 'Thứ 6', 7 => 'Thứ 7'];

    private function all(string $sql, array $b = []): array { return array_map(fn ($r) => (array) $r, DB::select($sql, $b)); }
    private function one(string $sql, array $b = []): ?array { $r = DB::selectOne($sql, $b); return $r ? (array) $r : null; }
    private static function num($v): ?float { return $v === null || $v === '' ? null : (float) $v; }
    private static function r1(?float $v): ?float { return $v === null ? null : round($v, 1); }
    public static function rank(?float $n): ?string
    {
        if ($n === null) return null;
        return $n >= 8 ? 'Giỏi' : ($n >= 6.5 ? 'Khá' : ($n >= 5 ? 'Trung bình' : ($n >= 3.5 ? 'Yếu' : 'Kém')));
    }
    private static function yearAvg(?float $a, ?float $b): ?float { return ($a !== null && $b !== null) ? round(($a + 2 * $b) / 3, 1) : null; }

    /** Các bảng mới đã được tạo chưa? Nếu chưa, trang vẫn chạy, chỉ tắt các tính năng ghi dữ liệu. */
    public function features(): array
    {
        $f = [];
        foreach (['goals' => 'sm_hs_subject_goals', 'notes' => 'sm_hs_subject_notes', 'reviews' => 'sm_hs_grade_reviews'] as $k => $t) {
            try { $f[$k] = Schema::hasTable($t); } catch (\Throwable $e) { $f[$k] = false; }
        }
        return $f;
    }

    /* ------------------------------------------------------------------ năm học của học sinh */
    private function years(int $sid, ?int $yearId): array
    {
        $years = $this->all("SELECT y.id, y.label, y.is_current, c.id AS class_id, c.name AS class_name, c.grade
            FROM sm_enrollments e JOIN sm_school_years y ON y.id = e.school_year_id JOIN sm_classes c ON c.id = e.class_id
            WHERE e.student_id = ? ORDER BY y.start_date", [$sid]);
        foreach ($years as &$y) { $y['id'] = (int) $y['id']; $y['class_id'] = (int) $y['class_id']; $y['grade'] = (int) $y['grade']; $y['is_current'] = (int) $y['is_current'] === 1; }
        unset($y);
        $pick = null;
        foreach ($years as $y) if ($yearId && $y['id'] === $yearId) $pick = $y;
        if (!$pick) foreach ($years as $y) if ($y['is_current']) $pick = $y;
        if (!$pick && $years) $pick = end($years);
        return [$years, $pick];
    }

    /** Toàn bộ điểm của học sinh: [year][semester][subject_id] = row */
    private function myGrades(int $sid): array
    {
        $m = [];
        foreach ($this->all('SELECT id, school_year_id, semester, subject_id, tx1, tx2, tx3, tx4, gk, ck, tbm, assessment, updated_at FROM sm_grades WHERE student_id = ?', [$sid]) as $r) {
            $m[(int) $r['school_year_id']][(int) $r['semester']][(int) $r['subject_id']] = $r;
        }
        return $m;
    }

    /** Điểm cả lớp của một năm học: [subject_id][sem] = [student_id => tbm]; sem 0 = cả năm. */
    private function classValues(int $classId, int $yearId): array
    {
        $by = [];
        foreach ($this->all('SELECT student_id, subject_id, semester, tbm FROM sm_grades WHERE class_id = ? AND school_year_id = ? AND tbm IS NOT NULL', [$classId, $yearId]) as $r) {
            $by[(int) $r['subject_id']][(int) $r['semester']][(int) $r['student_id']] = (float) $r['tbm'];
        }
        foreach ($by as $sub => $sems) {
            foreach (($sems[1] ?? []) as $stu => $a) {
                if (isset($sems[2][$stu])) $by[$sub][0][$stu] = self::yearAvg($a, $sems[2][$stu]);
            }
        }
        return $by;
    }

    private function stat(array $vals, ?float $mine): ?array
    {
        if (!$vals) return null;
        $n = count($vals);
        $rank = $mine === null ? null : 1 + count(array_filter($vals, fn ($v) => $v > $mine));
        return ['avg' => round(array_sum($vals) / $n, 1), 'max' => max($vals), 'min' => min($vals), 'n' => $n, 'rank' => $rank];
    }

    private function weights(int $subjectId, int $grade): array
    {
        $r = $this->one('SELECT tx_count, w_tx, w_gk, w_ck FROM sm_subject_curriculum WHERE subject_id = ? AND grade = ?', [$subjectId, $grade]);
        return ['tx' => (int) ($r['w_tx'] ?? 1) ?: 1, 'gk' => (int) ($r['w_gk'] ?? 2) ?: 2, 'ck' => (int) ($r['w_ck'] ?? 3) ?: 3];
    }

    /* ------------------------------------------------------------------ TỔNG QUAN */
    public function overview(int $sid, ?int $yearId, int $sem): array
    {
        $sem = in_array($sem, [0, 1, 2], true) ? $sem : 2;
        [$years, $y] = $this->years($sid, $yearId);
        $features = $this->features();
        if (!$y) return ['years' => [], 'year' => null, 'sem' => $sem, 'subjects' => [], 'summary' => null, 'alerts' => [], 'exams' => ['upcoming' => [], 'recent' => []], 'features' => $features];

        $yid = $y['id']; $cid = $y['class_id'];
        $mine = $this->myGrades($sid);
        $cv = $this->classValues($cid, $yid);

        // năm trước (để so sánh xu hướng)
        $prevYear = null;
        foreach ($years as $i => $yy) if ($yy['id'] === $yid && $i > 0) $prevYear = $years[$i - 1]['id'];

        $subs = $this->all("SELECT cs.id AS cs_id, cs.teacher_id, sb.id AS subject_id, sb.code, sb.name, sb.kind, sb.periods_per_week AS periods,
                COALESCE(NULLIF(sp.color,''), sb.color) AS color, sp.department, t.full_name AS teacher
            FROM sm_class_subjects cs JOIN sm_subjects sb ON sb.id = cs.subject_id
            LEFT JOIN sm_subject_profiles sp ON sp.subject_id = sb.id LEFT JOIN sm_teachers t ON t.id = cs.teacher_id
            WHERE cs.class_id = ? ORDER BY sb.sort_order, sb.id", [$cid]);

        // mục tiêu
        $goals = [];
        if ($features['goals']) {
            foreach ($this->all('SELECT subject_id, target FROM sm_hs_subject_goals WHERE student_id = ? AND school_year_id = ? AND semester = ?', [$sid, $yid, $sem]) as $g) $goals[(int) $g['subject_id']] = (float) $g['target'];
        }
        $pendingReviews = [];
        if ($features['reviews']) {
            foreach ($this->all("SELECT subject_id, COUNT(*) n FROM sm_hs_grade_reviews WHERE student_id = ? AND school_year_id = ? AND status = 'pending' GROUP BY subject_id", [$sid, $yid]) as $r) $pendingReviews[(int) $r['subject_id']] = (int) $r['n'];
        }
        // bài tập + chuyên cần theo môn
        $hw = [];
        foreach ($this->all("SELECT h.class_subject_id AS cs, COUNT(*) total,
                SUM(CASE WHEN hs.id IS NULL AND h.due_at >= NOW() THEN 1 ELSE 0 END) open_n,
                SUM(CASE WHEN hs.id IS NULL AND h.due_at < NOW() THEN 1 ELSE 0 END) missed
            FROM sm_homework h JOIN sm_class_subjects cs ON cs.id = h.class_subject_id AND cs.class_id = ?
            LEFT JOIN sm_homework_submissions hs ON hs.homework_id = h.id AND hs.student_id = ?
            WHERE h.status = 'published' GROUP BY h.class_subject_id", [$cid, $sid]) as $r) $hw[(int) $r['cs']] = $r;
        $att = [];
        $attSql = "SELECT class_subject_id AS cs, COUNT(*) total, SUM(status = 'unexcused') unexcused, SUM(status = 'excused') excused, SUM(status = 'late') late
            FROM sm_att_lessons WHERE student_id = ? AND school_year_id = ?" . ($sem ? ' AND semester = ?' : '') . ' GROUP BY class_subject_id';
        foreach ($this->all($attSql, $sem ? [$sid, $yid, $sem] : [$sid, $yid]) as $r) $att[(int) $r['cs']] = $r;

        $items = []; $alerts = [];
        foreach ($subs as $s) {
            $sub = (int) $s['subject_id'];
            $pass = $s['kind'] === 'pass';
            $g1 = $mine[$yid][1][$sub] ?? null; $g2 = $mine[$yid][2][$sub] ?? null;
            $cur = $sem === 1 ? $g1 : ($sem === 2 ? $g2 : null);
            $tbm = $sem === 0 ? self::yearAvg(self::num($g1['tbm'] ?? null), self::num($g2['tbm'] ?? null)) : self::num($cur['tbm'] ?? null);
            $assess = $pass ? ($sem === 0 ? ($g2['assessment'] ?? $g1['assessment'] ?? null) : ($cur['assessment'] ?? null)) : null;

            // kỳ trước
            $prev = null;
            if ($sem === 2) $prev = self::num($g1['tbm'] ?? null);
            elseif ($sem === 1 && $prevYear) $prev = self::num($mine[$prevYear][2][$sub]['tbm'] ?? null);
            elseif ($sem === 0 && $prevYear) $prev = self::yearAvg(self::num($mine[$prevYear][1][$sub]['tbm'] ?? null), self::num($mine[$prevYear][2][$sub]['tbm'] ?? null));

            $stat = $pass ? null : $this->stat($cv[$sub][$sem] ?? [], $tbm);
            $csid = (int) $s['cs_id'];
            $goal = $goals[$sub] ?? null;
            $item = [
                'subject_id' => $sub, 'cs_id' => $csid, 'code' => $s['code'], 'name' => $s['name'], 'color' => $s['color'], 'department' => $s['department'],
                'kind' => $pass ? 'pass' : 'score', 'periods' => (int) $s['periods'], 'teacher' => $s['teacher'], 'teacher_id' => (int) $s['teacher_id'],
                'grade_id' => $cur ? (int) $cur['id'] : null,
                'tx' => $cur ? [self::num($cur['tx1']), self::num($cur['tx2']), self::num($cur['tx3']), self::num($cur['tx4'])] : [],
                'gk' => self::num($cur['gk'] ?? null), 'ck' => self::num($cur['ck'] ?? null), 'tbm' => $tbm,
                'rank' => $pass ? $assess : self::rank($tbm), 'assessment' => $assess,
                'prev' => $prev, 'delta' => ($tbm !== null && $prev !== null) ? round($tbm - $prev, 1) : null,
                'class' => $stat, 'goal' => $goal,
                'updated_at' => $cur['updated_at'] ?? null,
                'hw_open' => (int) ($hw[$csid]['open_n'] ?? 0), 'hw_missed' => (int) ($hw[$csid]['missed'] ?? 0), 'hw_total' => (int) ($hw[$csid]['total'] ?? 0),
                'absent' => (int) ($att[$csid]['unexcused'] ?? 0), 'excused' => (int) ($att[$csid]['excused'] ?? 0), 'late' => (int) ($att[$csid]['late'] ?? 0),
                'reviews_pending' => $pendingReviews[$sub] ?? 0,
            ];
            $items[] = $item;

            if (!$pass && $tbm !== null) {
                if ($tbm < 5) $alerts[] = ['level' => 'danger', 'subject_id' => $sub, 'title' => $s['name'] . ' đang dưới trung bình (' . number_format($tbm, 1) . ')', 'text' => 'Cần cải thiện để không ảnh hưởng xếp loại học lực.'];
                elseif ($item['delta'] !== null && $item['delta'] <= -0.5) $alerts[] = ['level' => 'warn', 'subject_id' => $sub, 'title' => $s['name'] . ' giảm ' . number_format(abs($item['delta']), 1) . ' điểm so với kỳ trước', 'text' => 'Từ ' . number_format($prev, 1) . ' xuống ' . number_format($tbm, 1) . '.'];
                if ($goal !== null && $tbm < $goal) $alerts[] = ['level' => 'info', 'subject_id' => $sub, 'title' => $s['name'] . ' chưa đạt mục tiêu ' . number_format($goal, 1), 'text' => 'Hiện ' . number_format($tbm, 1) . ' – còn thiếu ' . number_format($goal - $tbm, 1) . ' điểm.'];
                if ($tbm >= 9) $alerts[] = ['level' => 'ok', 'subject_id' => $sub, 'title' => $s['name'] . ' đạt mức xuất sắc (' . number_format($tbm, 1) . ')', 'text' => 'Hãy duy trì phong độ tốt này.'];
            }
            if ($item['hw_open'] > 0) $alerts[] = ['level' => 'info', 'subject_id' => $sub, 'title' => $s['name'] . ': ' . $item['hw_open'] . ' bài tập đang chờ nộp', 'text' => 'Vào mục Bài tập để nộp đúng hạn.'];
            if ($item['absent'] >= 3) $alerts[] = ['level' => 'warn', 'subject_id' => $sub, 'title' => $s['name'] . ': nghỉ không phép ' . $item['absent'] . ' tiết', 'text' => 'Số tiết vắng nhiều có thể ảnh hưởng kết quả môn học.'];
        }

        // tổng hợp
        $scored = array_values(array_filter($items, fn ($i) => $i['kind'] === 'score' && $i['tbm'] !== null));
        $gpa = $scored ? round(array_sum(array_column($scored, 'tbm')) / count($scored), 1) : null;
        $prevScored = array_values(array_filter($items, fn ($i) => $i['kind'] === 'score' && $i['prev'] !== null));
        $prevGpa = $prevScored ? round(array_sum(array_column($prevScored, 'prev')) / count($prevScored), 1) : null;
        $counts = ['Giỏi' => 0, 'Khá' => 0, 'Trung bình' => 0, 'Yếu' => 0, 'Kém' => 0];
        foreach ($scored as $i) $counts[$i['rank']]++;
        $sorted = $scored; usort($sorted, fn ($a, $b) => $b['tbm'] <=> $a['tbm']);
        $conduct = $this->one('SELECT hk1, hk2, year_result FROM sm_conduct WHERE student_id = ? AND school_year_id = ?', [$sid, $yid]);
        $goalItems = array_filter($items, fn ($i) => $i['goal'] !== null && $i['tbm'] !== null);
        $summary = [
            'gpa' => $gpa, 'gpa_rank' => self::rank($gpa), 'prev_gpa' => $prevGpa, 'delta' => ($gpa !== null && $prevGpa !== null) ? round($gpa - $prevGpa, 1) : null,
            'subjects' => count($items), 'scored' => count($scored), 'counts' => $counts,
            'best' => $sorted ? ['name' => $sorted[0]['name'], 'tbm' => $sorted[0]['tbm']] : null,
            'weakest' => $sorted ? ['name' => end($sorted)['name'], 'tbm' => end($sorted)['tbm']] : null,
            'below_avg' => count(array_filter($scored, fn ($i) => $i['tbm'] < 5)),
            'goal_total' => count($goalItems), 'goal_met' => count(array_filter($goalItems, fn ($i) => $i['tbm'] >= $i['goal'])),
            'conduct' => $conduct ? ($sem === 1 ? $conduct['hk1'] : ($sem === 2 ? $conduct['hk2'] : $conduct['year_result'])) : null,
            'hw_open' => array_sum(array_column($items, 'hw_open')), 'absent' => array_sum(array_column($items, 'absent')),
        ];

        // lịch thi của khối
        $exams = $this->all("SELECT es.exam_date, es.start_time, es.duration_minutes, es.exam_format, sb.id AS subject_id, sb.name AS subject, ep.name AS period_name
            FROM sm_exam_schedules es JOIN sm_exam_periods ep ON ep.id = es.exam_period_id AND ep.school_year_id = ?
            JOIN sm_subjects sb ON sb.id = es.subject_id WHERE es.grade = ? ORDER BY es.exam_date, es.start_time", [$yid, $y['grade']]);
        $today = date('Y-m-d');
        $up = array_values(array_filter($exams, fn ($e) => $e['exam_date'] >= $today));
        $past = array_reverse(array_values(array_filter($exams, fn ($e) => $e['exam_date'] < $today)));
        foreach (array_slice($up, 0, 3) as $e) {
            $d = (int) ((strtotime($e['exam_date']) - strtotime($today)) / 86400);
            if ($d <= 14) $alerts[] = ['level' => 'warn', 'subject_id' => (int) $e['subject_id'], 'title' => 'Sắp thi ' . $e['subject'] . ' (' . date('d/m', strtotime($e['exam_date'])) . ')', 'text' => $d === 0 ? 'Thi hôm nay.' : "Còn $d ngày – " . $e['period_name'] . '.'];
        }
        $order = ['danger' => 0, 'warn' => 1, 'info' => 2, 'ok' => 3];
        usort($alerts, fn ($a, $b) => $order[$a['level']] <=> $order[$b['level']]);

        return ['years' => $years, 'year' => $y, 'sem' => $sem, 'subjects' => $items, 'summary' => $summary, 'alerts' => array_slice($alerts, 0, 12),
            'exams' => ['upcoming' => array_slice($up, 0, 6), 'recent' => array_slice($past, 0, 6)], 'features' => $features];
    }

    /* ------------------------------------------------------------------ CHI TIẾT 1 MÔN */
    public function detail(int $sid, int $subjectId, ?int $yearId, int $sem): ?array
    {
        $sem = in_array($sem, [0, 1, 2], true) ? $sem : 2;
        [$years, $y] = $this->years($sid, $yearId);
        if (!$y) return null;
        $yid = $y['id']; $cid = $y['class_id'];
        $cs = $this->one("SELECT cs.id AS cs_id, cs.teacher_id, sb.id, sb.code, sb.name, sb.kind, sb.periods_per_week AS periods,
                COALESCE(NULLIF(sp.color,''), sb.color) AS color, sp.department, sp.description, t.full_name AS teacher, t.code AS teacher_code, t.email AS teacher_email
            FROM sm_class_subjects cs JOIN sm_subjects sb ON sb.id = cs.subject_id
            LEFT JOIN sm_subject_profiles sp ON sp.subject_id = sb.id LEFT JOIN sm_teachers t ON t.id = cs.teacher_id
            WHERE cs.class_id = ? AND cs.subject_id = ?", [$cid, $subjectId]);
        if (!$cs) return null;
        $pass = $cs['kind'] === 'pass';
        $features = $this->features();
        $w = $this->weights($subjectId, $y['grade']);

        // quá trình qua các năm + so với trung bình lớp
        $mine = $this->myGrades($sid);
        $classIds = array_column($years, 'class_id');
        $avgMap = [];
        if ($classIds) {
            $in = implode(',', array_fill(0, count($classIds), '?'));
            foreach ($this->all("SELECT school_year_id, semester, AVG(tbm) a FROM sm_grades WHERE subject_id = ? AND class_id IN ($in) AND tbm IS NOT NULL GROUP BY school_year_id, semester", array_merge([$subjectId], $classIds)) as $r)
                $avgMap[(int) $r['school_year_id']][(int) $r['semester']] = round((float) $r['a'], 1);
        }
        $history = [];
        foreach ($years as $yy) {
            $a = self::num($mine[$yy['id']][1][$subjectId]['tbm'] ?? null); $b = self::num($mine[$yy['id']][2][$subjectId]['tbm'] ?? null);
            $history[] = ['year_id' => $yy['id'], 'label' => $yy['label'], 'class_name' => $yy['class_name'], 'hk1' => $a, 'hk2' => $b, 'year' => self::yearAvg($a, $b),
                'assess1' => $mine[$yy['id']][1][$subjectId]['assessment'] ?? null, 'assess2' => $mine[$yy['id']][2][$subjectId]['assessment'] ?? null,
                'class_hk1' => $avgMap[$yy['id']][1] ?? null, 'class_hk2' => $avgMap[$yy['id']][2] ?? null];
        }

        // thành phần điểm của các học kỳ trong năm đang chọn
        $semesters = [];
        foreach ([1, 2] as $s) {
            $g = $mine[$yid][$s][$subjectId] ?? null;
            $semesters[] = ['semester' => $s, 'grade_id' => $g ? (int) $g['id'] : null,
                'tx' => $g ? [self::num($g['tx1']), self::num($g['tx2']), self::num($g['tx3']), self::num($g['tx4'])] : [],
                'gk' => self::num($g['gk'] ?? null), 'ck' => self::num($g['ck'] ?? null), 'tbm' => self::num($g['tbm'] ?? null),
                'assessment' => $g['assessment'] ?? null, 'updated_at' => $g['updated_at'] ?? null];
        }

        // phân bố điểm cả lớp (học kỳ / cả năm đang chọn)
        $vals = $this->classValues($cid, $yid)[$subjectId][$sem] ?? [];
        $myTbm = $sem === 0 ? self::yearAvg($semesters[0]['tbm'], $semesters[1]['tbm']) : ($semesters[$sem - 1]['tbm'] ?? null);
        $buckets = [['l' => 'Dưới 3.5', 'f' => 0, 't' => 3.5], ['l' => '3.5 – 4.9', 'f' => 3.5, 't' => 5], ['l' => '5.0 – 6.4', 'f' => 5, 't' => 6.5], ['l' => '6.5 – 7.9', 'f' => 6.5, 't' => 8], ['l' => '8.0 – 10', 'f' => 8, 't' => 10.1]];
        foreach ($buckets as &$bk) {
            $bk['n'] = count(array_filter($vals, fn ($v) => $v >= $bk['f'] && $v < $bk['t']));
            $bk['mine'] = $myTbm !== null && $myTbm >= $bk['f'] && $myTbm < $bk['t'];
        }
        unset($bk);
        $dist = ['buckets' => $buckets, 'stat' => $pass ? null : $this->stat($vals, $myTbm)];

        // nhật ký điều chỉnh điểm
        $changes = array_map(function ($r) {
            $r['column_label'] = self::COLS[$r['column_name']] ?? $r['column_name'];
            return $r;
        }, $this->all('SELECT column_name, old_value, new_value, reason, account_name, semester, created_at FROM sm_grade_changes WHERE student_id = ? AND subject_id = ? ORDER BY id DESC LIMIT 20', [$sid, $subjectId]));

        // lịch thi môn
        $exams = $this->all("SELECT es.exam_date, es.start_time, es.duration_minutes, es.exam_format, ep.name AS period_name, ep.code
            FROM sm_exam_schedules es JOIN sm_exam_periods ep ON ep.id = es.exam_period_id AND ep.school_year_id = ?
            WHERE es.subject_id = ? AND es.grade = ? ORDER BY es.exam_date", [$yid, $subjectId, $y['grade']]);

        // bài tập
        $hwRows = $this->all("SELECT h.id, h.title, h.type, h.due_at, h.max_score, hs.status AS my_status, hs.score, hs.is_late, hs.submitted_at
            FROM sm_homework h LEFT JOIN sm_homework_submissions hs ON hs.homework_id = h.id AND hs.student_id = ?
            WHERE h.class_subject_id = ? AND h.status = 'published' ORDER BY h.due_at DESC LIMIT 12", [$sid, $cs['cs_id']]);
        $hwSum = $this->one("SELECT COUNT(*) total, SUM(hs.id IS NOT NULL) submitted, SUM(hs.status = 'graded') graded, SUM(hs.id IS NULL AND h.due_at < NOW()) missed,
                SUM(hs.id IS NULL AND h.due_at >= NOW()) open_n, AVG(CASE WHEN hs.status = 'graded' THEN hs.score / NULLIF(h.max_score, 0) * 10 END) avg10
            FROM sm_homework h LEFT JOIN sm_homework_submissions hs ON hs.homework_id = h.id AND hs.student_id = ?
            WHERE h.class_subject_id = ? AND h.status = 'published'", [$sid, $cs['cs_id']]);

        // chuyên cần môn
        $attRows = $this->all('SELECT status, COUNT(*) n FROM sm_att_lessons WHERE student_id = ? AND class_subject_id = ? AND school_year_id = ? GROUP BY status', [$sid, $cs['cs_id'], $yid]);
        $att = ['present' => 0, 'late' => 0, 'excused' => 0, 'unexcused' => 0];
        foreach ($attRows as $r) $att[$r['status']] = (int) $r['n'];
        $att['total'] = array_sum($att);
        $att['rate'] = $att['total'] ? round(($att['present'] + $att['late']) * 100 / $att['total'], 1) : null;
        $absences = $this->all("SELECT att_date, period, status, note FROM sm_att_lessons WHERE student_id = ? AND class_subject_id = ? AND school_year_id = ? AND status <> 'present' ORDER BY att_date DESC, period DESC LIMIT 8", [$sid, $cs['cs_id'], $yid]);

        // thời khóa biểu của môn
        $slots = $this->all('SELECT weekday, period FROM sm_timetable WHERE class_subject_id = ? ORDER BY weekday, period', [$cs['cs_id']]);
        foreach ($slots as &$sl) { $sl['weekday'] = (int) $sl['weekday']; $sl['period'] = (int) $sl['period']; $sl['label'] = self::WEEKDAY[$sl['weekday']] ?? ''; }
        unset($sl);
        $periods = $this->all('SELECT id, start_time, end_time FROM sm_periods ORDER BY id');

        // dữ liệu cá nhân (bảng mới)
        $goals = $notes = $reviews = [];
        if ($features['goals']) $goals = $this->all('SELECT id, semester, target FROM sm_hs_subject_goals WHERE student_id = ? AND school_year_id = ? AND subject_id = ?', [$sid, $yid, $subjectId]);
        if ($features['notes']) $notes = $this->all('SELECT id, content, created_at FROM sm_hs_subject_notes WHERE student_id = ? AND subject_id = ? ORDER BY id DESC LIMIT 30', [$sid, $subjectId]);
        if ($features['reviews']) {
            $reviews = array_map(function ($r) { $r['column_label'] = self::COLS[$r['column_name']] ?? $r['column_name']; return $r; },
                $this->all('SELECT id, semester, column_name, current_value, reason, status, response, responded_by, created_at, responded_at FROM sm_hs_grade_reviews WHERE student_id = ? AND subject_id = ? AND school_year_id = ? ORDER BY id DESC LIMIT 20', [$sid, $subjectId, $yid]));
        }

        return [
            'year' => $y, 'sem' => $sem,
            'subject' => ['id' => (int) $cs['id'], 'cs_id' => (int) $cs['cs_id'], 'code' => $cs['code'], 'name' => $cs['name'], 'kind' => $pass ? 'pass' : 'score',
                'periods' => (int) $cs['periods'], 'color' => $cs['color'], 'department' => $cs['department'], 'description' => $cs['description']],
            'teacher' => ['id' => (int) $cs['teacher_id'], 'name' => $cs['teacher'], 'code' => $cs['teacher_code']],
            'weights' => $w, 'semesters' => $semesters, 'history' => $history, 'distribution' => $dist, 'changes' => $changes, 'exams' => $exams,
            'homework' => ['rows' => $hwRows, 'summary' => $hwSum ? array_map(fn ($v) => $v === null ? null : (float) $v, $hwSum) : null],
            'attendance' => $att, 'absences' => $absences, 'timetable' => ['slots' => $slots, 'periods' => $periods],
            'goals' => $goals, 'notes' => $notes, 'reviews' => $reviews, 'features' => $features,
        ];
    }

    /* ------------------------------------------------------------------ THAO TÁC GHI */
    private function fail(int $status, string $msg): array { return ['ok' => false, 'status' => $status, 'message' => $msg]; }

    private function enrolled(int $sid, int $yearId): bool
    {
        return DB::table('sm_enrollments')->where('student_id', $sid)->where('school_year_id', $yearId)->exists();
    }

    private function inClass(int $sid, int $yearId, int $subjectId): bool
    {
        return DB::table('sm_enrollments as e')->join('sm_class_subjects as cs', 'cs.class_id', '=', 'e.class_id')
            ->where('e.student_id', $sid)->where('e.school_year_id', $yearId)->where('cs.subject_id', $subjectId)->exists();
    }

    public function setGoal(int $sid, int $yearId, int $sem, int $subjectId, float $target): array
    {
        if (!$this->features()['goals']) return $this->fail(503, 'Chưa tạo bảng dữ liệu. Hãy chạy file student_subjects.sql.');
        if (!in_array($sem, [0, 1, 2], true)) return $this->fail(422, 'Học kỳ không hợp lệ.');
        if ($target < 0 || $target > 10) return $this->fail(422, 'Mục tiêu phải từ 0 đến 10 điểm.');
        if (!$this->inClass($sid, $yearId, $subjectId)) return $this->fail(404, 'Không tìm thấy môn học trong lớp của bạn.');
        $target = round($target, 1);
        DB::statement('INSERT INTO sm_hs_subject_goals (student_id, school_year_id, semester, subject_id, target) VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE target = VALUES(target)', [$sid, $yearId, $sem, $subjectId, $target]);
        return ['ok' => true, 'status' => 200, 'message' => 'Đã đặt mục tiêu ' . number_format($target, 1) . ' điểm.', 'data' => ['target' => $target]];
    }

    public function deleteGoal(int $sid, int $yearId, int $sem, int $subjectId): array
    {
        if (!$this->features()['goals']) return $this->fail(503, 'Chưa tạo bảng dữ liệu.');
        DB::table('sm_hs_subject_goals')->where('student_id', $sid)->where('school_year_id', $yearId)->where('semester', $sem)->where('subject_id', $subjectId)->delete();
        return ['ok' => true, 'status' => 200, 'message' => 'Đã xóa mục tiêu.', 'data' => []];
    }

    public function addNote(int $sid, int $yearId, int $subjectId, string $content): array
    {
        if (!$this->features()['notes']) return $this->fail(503, 'Chưa tạo bảng dữ liệu. Hãy chạy file student_subjects.sql.');
        $content = trim($content);
        if (mb_strlen($content) < 2) return $this->fail(422, 'Nội dung ghi chú quá ngắn.');
        if (mb_strlen($content) > 500) return $this->fail(422, 'Ghi chú tối đa 500 ký tự.');
        if (!$this->inClass($sid, $yearId, $subjectId)) return $this->fail(404, 'Không tìm thấy môn học trong lớp của bạn.');
        if (DB::table('sm_hs_subject_notes')->where('student_id', $sid)->where('subject_id', $subjectId)->count() >= 50) return $this->fail(422, 'Mỗi môn tối đa 50 ghi chú. Hãy xóa bớt ghi chú cũ.');
        $id = DB::table('sm_hs_subject_notes')->insertGetId(['student_id' => $sid, 'subject_id' => $subjectId, 'school_year_id' => $yearId, 'content' => $content, 'created_at' => now()]);
        return ['ok' => true, 'status' => 200, 'message' => 'Đã lưu ghi chú.', 'data' => ['id' => $id]];
    }

    public function deleteNote(int $sid, int $id): array
    {
        if (!$this->features()['notes']) return $this->fail(503, 'Chưa tạo bảng dữ liệu.');
        $n = DB::table('sm_hs_subject_notes')->where('id', $id)->where('student_id', $sid)->delete();
        return $n ? ['ok' => true, 'status' => 200, 'message' => 'Đã xóa ghi chú.', 'data' => []] : $this->fail(404, 'Không tìm thấy ghi chú.');
    }

    public function createReview(int $sid, int $gradeId, string $column, string $reason): array
    {
        if (!$this->features()['reviews']) return $this->fail(503, 'Chưa tạo bảng dữ liệu. Hãy chạy file student_subjects.sql.');
        if (!in_array($column, ['tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck'], true)) return $this->fail(422, 'Cột điểm không hợp lệ.');
        $reason = trim($reason);
        if (mb_strlen($reason) < 10) return $this->fail(422, 'Hãy nêu lý do cụ thể (ít nhất 10 ký tự).');
        if (mb_strlen($reason) > 500) return $this->fail(422, 'Lý do tối đa 500 ký tự.');
        $g = DB::table('sm_grades')->where('id', $gradeId)->where('student_id', $sid)->first();
        if (!$g) return $this->fail(404, 'Không tìm thấy điểm cần xem lại.');
        if ($g->{$column} === null) return $this->fail(422, 'Cột điểm này chưa có điểm.');
        if (DB::table('sm_hs_grade_reviews')->where('grade_id', $gradeId)->where('column_name', $column)->where('status', 'pending')->exists()) return $this->fail(422, 'Bạn đã gửi yêu cầu cho cột điểm này và đang chờ giáo viên xử lý.');
        if (DB::table('sm_hs_grade_reviews')->where('student_id', $sid)->where('status', 'pending')->count() >= 5) return $this->fail(422, 'Bạn đang có 5 yêu cầu chờ xử lý. Vui lòng chờ giáo viên phản hồi.');
        $id = DB::table('sm_hs_grade_reviews')->insertGetId([
            'student_id' => $sid, 'grade_id' => $gradeId, 'school_year_id' => $g->school_year_id, 'semester' => $g->semester, 'subject_id' => $g->subject_id,
            'column_name' => $column, 'current_value' => number_format((float) $g->{$column}, 1), 'reason' => $reason, 'status' => 'pending', 'created_at' => now(),
        ]);
        return ['ok' => true, 'status' => 200, 'message' => 'Đã gửi yêu cầu xem lại điểm ' . (self::COLS[$column] ?? $column) . '.', 'data' => ['id' => $id]];
    }

    public function cancelReview(int $sid, int $id): array
    {
        if (!$this->features()['reviews']) return $this->fail(503, 'Chưa tạo bảng dữ liệu.');
        $n = DB::table('sm_hs_grade_reviews')->where('id', $id)->where('student_id', $sid)->where('status', 'pending')->update(['status' => 'cancelled', 'responded_at' => now()]);
        return $n ? ['ok' => true, 'status' => 200, 'message' => 'Đã hủy yêu cầu.', 'data' => []] : $this->fail(422, 'Chỉ hủy được yêu cầu đang chờ xử lý.');
    }

    /* ------------------------------------------------------------------ XUẤT BẢNG ĐIỂM */
    public function exportRows(int $sid, ?int $yearId): array
    {
        [, $y] = $this->years($sid, $yearId);
        if (!$y) return [[], []];
        $mine = $this->myGrades($sid);
        $subs = $this->all('SELECT sb.id, sb.name, sb.kind, t.full_name AS teacher FROM sm_class_subjects cs JOIN sm_subjects sb ON sb.id = cs.subject_id
            LEFT JOIN sm_teachers t ON t.id = cs.teacher_id WHERE cs.class_id = ? ORDER BY sb.sort_order, sb.id', [$y['class_id']]);
        $f = fn ($v) => $v === null ? '' : number_format((float) $v, 1, '.', '');
        $head = ['Môn học', 'Giáo viên', 'TX1', 'TX2', 'TX3', 'TX4', 'Giữa kỳ HK1', 'Cuối kỳ HK1', 'TBM HK1', 'Giữa kỳ HK2', 'Cuối kỳ HK2', 'TBM HK2', 'Cả năm', 'Xếp loại'];
        $rows = [];
        foreach ($subs as $s) {
            $a = $mine[$y['id']][1][$s['id']] ?? null; $b = $mine[$y['id']][2][$s['id']] ?? null;
            $yr = self::yearAvg(self::num($a['tbm'] ?? null), self::num($b['tbm'] ?? null));
            $rows[] = [$s['name'], $s['teacher'], $f($b['tx1'] ?? null), $f($b['tx2'] ?? null), $f($b['tx3'] ?? null), $f($b['tx4'] ?? null),
                $f($a['gk'] ?? null), $f($a['ck'] ?? null), $s['kind'] === 'pass' ? ($a['assessment'] ?? '') : $f($a['tbm'] ?? null),
                $f($b['gk'] ?? null), $f($b['ck'] ?? null), $s['kind'] === 'pass' ? ($b['assessment'] ?? '') : $f($b['tbm'] ?? null),
                $s['kind'] === 'pass' ? '' : $f($yr), $s['kind'] === 'pass' ? ($b['assessment'] ?? '') : (self::rank($yr) ?? '')];
        }
        return [$head, $rows, $y];
    }
}
