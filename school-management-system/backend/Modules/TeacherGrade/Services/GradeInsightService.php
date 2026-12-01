<?php

namespace Modules\TeacherGrade\Services;

use Illuminate\Support\Facades\DB;
use Modules\TeacherGrade\Exceptions\GradeException;
use Modules\TeacherGrade\Support\GradeRules;

/** Tổng quan tiến độ, bảng điểm lớp chủ nhiệm (mọi môn), hồ sơ điểm học sinh. */
class GradeInsightService
{
    public function __construct(private GradeScope $scope) {}

    public function meta(array $ctx): array
    {
        $y = $ctx['year'];
        $sems = DB::table('sm_semesters')->where('school_year_id', $y->id)->orderBy('code')->get();
        $cur = $sems->firstWhere('is_current', 1);

        return [
            'teacher' => ['id' => (int) $ctx['teacher']->id, 'code' => $ctx['teacher']->code,
                'full_name' => $ctx['teacher']->full_name, 'main_subject' => $ctx['teacher']->main_subject],
            'is_admin' => $ctx['is_admin'], 'read_only' => $ctx['read_only'],
            'school_year' => ['id' => (int) $y->id, 'label' => $y->label],
            'semesters' => $sems->map(fn ($s) => ['code' => (int) $s->code, 'name' => $s->name, 'is_current' => (bool) $s->is_current])->all(),
            'current_semester' => $cur ? (int) $cur->code : 1,
            'assignments' => $ctx['assignments'],
            'homeroom' => $ctx['homeroom'],
            'windows' => $this->scope->windowsOverview($ctx),
            'columns' => GradeRules::LABELS,
            'bands' => GradeRules::BANDS,
            'formula' => 'TB môn = (ΣĐĐGtx + 2×Giữa kỳ + 3×Cuối kỳ) ÷ (số cột ĐĐGtx + 5) — Thông tư 22/2021/TT-BGDĐT',
            'server_time' => now()->toIso8601String(),
        ];
    }

    public function overview(array $ctx, int $semester): array
    {
        $this->scope->assertSemester($semester);
        $yearId = (int) $ctx['year']->id;
        $items = [];
        $sumDone = $sumTotal = 0;

        foreach ($ctx['assignments'] as $a) {
            $total = (int) DB::table('sm_enrollments')->where('class_id', $a['class_id'])->where('school_year_id', $yearId)->count();
            $g = DB::table('sm_grades')->where('school_year_id', $yearId)->where('semester', $semester)
                ->where('class_id', $a['class_id'])->where('subject_id', $a['subject_id'])
                ->selectRaw('SUM(CASE WHEN tbm IS NOT NULL OR assessment IS NOT NULL THEN 1 ELSE 0 END) AS done, AVG(tbm) AS avg_tbm, '
                    . 'SUM(CASE WHEN tbm < 5 THEN 1 ELSE 0 END) AS below, MAX(updated_at) AS last_at')->first();
            $done = (int) ($g->done ?? 0);
            $lock = $this->scope->lockState($ctx, $semester, $a['class_id'], $a['subject_id']);
            $sumDone += $done;
            $sumTotal += $total;
            $items[] = $a + [
                'total' => $total, 'done' => $done, 'percent' => $total ? round($done * 100 / $total) : 0,
                'avg' => $g->avg_tbm !== null ? round((float) $g->avg_tbm, 2) : null,
                'below' => (int) ($g->below ?? 0), 'last_at' => $g->last_at ?? null, 'lock' => $lock,
            ];
        }

        $homeroom = [];
        foreach ($ctx['homeroom'] as $h) {
            $subs = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')
                ->where('cs.class_id', $h['class_id'])->get(['s.id', 's.kind']);
            $total = (int) DB::table('sm_enrollments')->where('class_id', $h['class_id'])->where('school_year_id', $yearId)->count();
            $done = (int) DB::table('sm_grades')->where('school_year_id', $yearId)->where('semester', $semester)->where('class_id', $h['class_id'])
                ->whereRaw('(tbm IS NOT NULL OR assessment IS NOT NULL)')->count();
            $avg = DB::table('sm_grades')->where('school_year_id', $yearId)->where('semester', $semester)->where('class_id', $h['class_id'])->avg('tbm');
            $expect = $total * count($subs);
            $homeroom[] = $h + ['students' => $total, 'subjects' => count($subs), 'percent' => $expect ? round($done * 100 / $expect) : 0,
                'avg' => $avg !== null ? round((float) $avg, 2) : null];
        }

        $recent = DB::table('sm_grade_changes as g')->join('sm_students as s', 's.id', '=', 'g.student_id')
            ->join('sm_classes as c', 'c.id', '=', 'g.class_id')->join('sm_subjects as sb', 'sb.id', '=', 'g.subject_id')
            ->where('g.teacher_id', $ctx['teacher']->id)->orderByDesc('g.id')->limit(8)
            ->get(['g.id', 's.full_name', 'c.name as class_name', 'sb.name as subject_name', 'g.column_name', 'g.old_value', 'g.new_value', 'g.created_at'])
            ->map(fn ($r) => (array) $r + ['column_label' => GradeRules::LABELS[$r->column_name] ?? $r->column_name])->all();

        $pending = (int) DB::table('sm_grade_unlock_requests')->where('teacher_id', $ctx['teacher']->id)->where('status', 'pending')->count();

        return [
            'semester' => $semester, 'items' => $items, 'homeroom' => $homeroom, 'recent' => $recent,
            'totals' => ['done' => $sumDone, 'total' => $sumTotal, 'percent' => $sumTotal ? round($sumDone * 100 / $sumTotal) : 0,
                'classes' => count($ctx['assignments']), 'open' => count(array_filter($items, fn ($i) => $i['lock']['open'])),
                'locked' => count(array_filter($items, fn ($i) => ! $i['lock']['open'])), 'pending_requests' => $pending],
        ];
    }

    /** Bảng điểm cả lớp chủ nhiệm: mọi môn. $semester = 0 → cả năm (HK1 + 2×HK2)/3. */
    public function homeroom(array $ctx, int $classId, int $semester): array
    {
        if (! $ctx['is_admin'] && ! $this->scope->isHomeroom($ctx, $classId)) {
            throw new GradeException('Chỉ giáo viên chủ nhiệm mới xem được bảng điểm tất cả các môn của lớp.', 403);
        }
        if ($semester !== 0) {
            $this->scope->assertSemester($semester);
        }
        $yearId = (int) $ctx['year']->id;
        $class = DB::table('sm_classes')->where('id', $classId)->where('school_year_id', $yearId)->first(['id', 'name', 'grade']);
        if (! $class) {
            throw new GradeException('Không tìm thấy lớp.', 404);
        }

        $subjects = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'cs.teacher_id')->where('cs.class_id', $classId)->orderBy('s.sort_order')
            ->get(['s.id', 's.name', 's.code', 's.kind', 's.color', 't.full_name as teacher_name'])
            ->map(fn ($s) => ['id' => (int) $s->id, 'name' => $s->name, 'code' => $s->code, 'kind' => $s->kind, 'color' => $s->color, 'teacher' => $s->teacher_name])->all();

        $students = $this->scope->classStudents($yearId, $classId);
        $q = DB::table('sm_grades')->where('school_year_id', $yearId)->where('class_id', $classId);
        if ($semester) {
            $q->where('semester', $semester);
        }
        $map = [];
        foreach ($q->get(['student_id', 'subject_id', 'semester', 'tbm', 'assessment']) as $g) {
            $map[$g->student_id][$g->subject_id][(int) $g->semester] = ['tbm' => $g->tbm !== null ? (float) $g->tbm : null, 'a' => $g->assessment];
        }

        $rows = [];
        $missing = array_fill_keys(array_column($subjects, 'id'), 0);
        foreach ($students as $st) {
            $cells = [];
            $forRank = [];
            $passFail = 0;
            foreach ($subjects as $sub) {
                $by = $map[$st->id][$sub['id']] ?? [];
                if ($sub['kind'] === 'pass') {
                    $pick = $semester ? ($by[$semester]['a'] ?? null) : ($by[2]['a'] ?? $by[1]['a'] ?? null);
                    $cells[$sub['id']] = ['tbm' => null, 'a' => $pick];
                    if ($pick === null) $missing[$sub['id']]++;
                    if ($pick === 'Chưa đạt') $passFail++;
                    continue;
                }
                if ($semester) {
                    $v = $by[$semester]['tbm'] ?? null;
                } else {
                    $h1 = $by[1]['tbm'] ?? null;
                    $h2 = $by[2]['tbm'] ?? null;
                    $v = ($h1 !== null && $h2 !== null) ? round(($h1 + 2 * $h2) / 3, 1) : null;
                }
                $cells[$sub['id']] = ['tbm' => $v, 'a' => null];
                if ($v === null) $missing[$sub['id']]++;
                $forRank[] = ['name' => $sub['name'], 'tbm' => $v];
            }
            $scored = array_values(array_filter(array_column($forRank, 'tbm'), fn ($x) => $x !== null));
            $avg = $scored ? round(array_sum($scored) / count($scored), 2) : null;
            $rank = GradeRules::academicRank($forRank);
            if ($rank !== null && $passFail > 0 && in_array($rank, ['Tốt', 'Khá'], true)) {
                $rank = 'Đạt';
            }
            $rows[] = ['student_id' => (int) $st->id, 'code' => $st->code, 'full_name' => $st->full_name, 'cells' => $cells,
                'avg' => $avg, 'rank' => $rank, 'complete' => count($scored) === count($forRank)];
        }
        // Xếp hạng theo điểm TB (đồng hạng nhận cùng thứ tự).
        $sorted = collect($rows)->filter(fn ($r) => $r['avg'] !== null)->sortByDesc('avg')->values();
        $pos = [];
        foreach ($sorted as $i => $r) {
            $pos[$r['student_id']] = ($i > 0 && $sorted[$i - 1]['avg'] === $r['avg']) ? $pos[$sorted[$i - 1]['student_id']] : $i + 1;
        }
        foreach ($rows as &$r) {
            $r['position'] = $pos[$r['student_id']] ?? null;
        }
        unset($r);

        $rankCount = ['Tốt' => 0, 'Khá' => 0, 'Đạt' => 0, 'Chưa đạt' => 0, 'Chưa đủ điểm' => 0];
        foreach ($rows as $r) {
            $rankCount[$r['rank'] ?? 'Chưa đủ điểm']++;
        }
        $avgs = array_values(array_filter(array_column($rows, 'avg'), fn ($x) => $x !== null));

        return [
            'class' => ['id' => (int) $class->id, 'name' => $class->name, 'grade' => (int) $class->grade],
            'semester' => $semester, 'subjects' => $subjects, 'rows' => $rows,
            'missing' => $missing,
            'summary' => ['students' => count($rows), 'avg' => $avgs ? round(array_sum($avgs) / count($avgs), 2) : null,
                'ranks' => $rankCount, 'complete' => count(array_filter($rows, fn ($r) => $r['complete']))],
        ];
    }

    /** Hồ sơ điểm một học sinh: GVCN thấy mọi môn; giáo viên bộ môn chỉ thấy môn mình dạy. */
    public function student(array $ctx, int $studentId): array
    {
        $yearId = (int) $ctx['year']->id;
        $enr = DB::table('sm_enrollments as e')->join('sm_students as s', 's.id', '=', 'e.student_id')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.student_id', $studentId)->where('e.school_year_id', $yearId)
            ->first(['s.id', 's.code', 's.full_name', 's.gender', 's.birth_date', 'c.id as class_id', 'c.name as class_name']);
        if (! $enr) {
            throw new GradeException('Không tìm thấy học sinh trong năm học hiện tại.', 404);
        }
        $classId = (int) $enr->class_id;
        $this->scope->assertCanView($ctx, $classId);
        $all = $ctx['is_admin'] || $this->scope->isHomeroom($ctx, $classId);
        $mine = array_column(array_filter($ctx['assignments'], fn ($a) => $a['class_id'] === $classId), 'subject_id');

        $subs = DB::table('sm_class_subjects as cs')->join('sm_subjects as s', 's.id', '=', 'cs.subject_id')->where('cs.class_id', $classId)->orderBy('s.sort_order')
            ->get(['s.id', 's.name', 's.kind', 's.color']);
        $g = DB::table('sm_grades')->where('student_id', $studentId)->where('school_year_id', $yearId)->get()->groupBy('subject_id');
        $out = [];
        foreach ($subs as $s) {
            if (! $all && ! in_array((int) $s->id, $mine, true)) {
                continue;
            }
            $sem = [];
            foreach ([1, 2] as $k) {
                $row = ($g[$s->id] ?? collect())->firstWhere('semester', $k);
                $sem[$k] = $row ? ['tx1' => $row->tx1, 'tx2' => $row->tx2, 'tx3' => $row->tx3, 'tx4' => $row->tx4, 'gk' => $row->gk, 'ck' => $row->ck,
                    'tbm' => $row->tbm !== null ? (float) $row->tbm : null, 'assessment' => $row->assessment] : null;
            }
            $h1 = $sem[1]['tbm'] ?? null;
            $h2 = $sem[2]['tbm'] ?? null;
            $out[] = ['subject_id' => (int) $s->id, 'name' => $s->name, 'kind' => $s->kind, 'color' => $s->color, 'sem' => $sem,
                'year' => ($h1 !== null && $h2 !== null) ? round(($h1 + 2 * $h2) / 3, 1) : null];
        }
        $changes = DB::table('sm_grade_changes as g')->join('sm_subjects as sb', 'sb.id', '=', 'g.subject_id')
            ->where('g.student_id', $studentId)->where('g.school_year_id', $yearId)
            ->when(! $all, fn ($q) => $q->whereIn('g.subject_id', $mine ?: [0]))
            ->orderByDesc('g.id')->limit(15)
            ->get(['sb.name as subject_name', 'g.semester', 'g.column_name', 'g.old_value', 'g.new_value', 'g.reason', 'g.account_name', 'g.created_at'])
            ->map(fn ($r) => (array) $r + ['column_label' => GradeRules::LABELS[$r->column_name] ?? $r->column_name])->all();

        return ['student' => (array) $enr, 'scope' => $all ? 'all' : 'mine', 'subjects' => $out, 'changes' => $changes];
    }
}
