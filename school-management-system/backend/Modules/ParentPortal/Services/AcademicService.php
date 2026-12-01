<?php

namespace Modules\ParentPortal\Services;

use Illuminate\Support\Facades\DB;
use Modules\ParentPortal\Support\Ctx;
use Modules\ParentPortal\Support\Grading;

/** Học tập: điểm, xếp hạng trong lớp, so sánh với lớp, xu hướng, rèn luyện. */
class AcademicService
{
    /** Các lần học (năm học + lớp) của học sinh, mới nhất trước. */
    public function enrollments(int $sid): array
    {
        return DB::table('sm_enrollments as e')
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->join('sm_school_years as y', 'y.id', '=', 'e.school_year_id')
            ->where('e.student_id', $sid)
            ->orderByDesc('y.start_date')
            ->get(['e.school_year_id as year_id', 'e.class_id', 'c.name as class_name', 'c.grade', 'c.homeroom_teacher_id', 'y.label', 'y.is_current'])
            ->map(fn ($r) => (array) $r)->all();
    }

    public function current(int $sid): ?array
    {
        $list = $this->enrollments($sid);
        foreach ($list as $e) {
            if ($e['is_current']) return $e;
        }
        return $list[0] ?? null;
    }

    public function academics(int $sid, ?int $yearId = null, ?int $semester = null): array
    {
        $enrolls = $this->enrollments($sid);
        $en = null;
        foreach ($enrolls as $e) {
            if ($yearId ? $e['year_id'] === $yearId : (bool) $e['is_current']) { $en = $e; break; }
        }
        $en ??= $enrolls[0] ?? null;
        if (!$en) {
            return ['years' => [], 'year' => null, 'semester' => 0, 'subjects' => [], 'summary' => null, 'trend' => [], 'conduct' => []];
        }

        $semsAvailable = DB::table('sm_grades')->where('student_id', $sid)->where('school_year_id', $en['year_id'])
            ->whereNotNull('tbm')->distinct()->orderBy('semester')->pluck('semester')->map(fn ($v) => (int) $v)->all();
        $sem = $semester !== null && ($semester === 0 || in_array($semester, $semsAvailable, true))
            ? $semester
            : (count($semsAvailable) ? max($semsAvailable) : 1);

        // Điểm chi tiết của em
        $mine = DB::table('sm_grades as g')
            ->join('sm_subjects as s', 's.id', '=', 'g.subject_id')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'g.teacher_id')
            ->where('g.student_id', $sid)->where('g.school_year_id', $en['year_id'])
            ->orderBy('s.sort_order')
            ->get(['g.semester', 'g.subject_id', 's.name as subject', 's.kind', 's.code', 't.full_name as teacher',
                'g.tx1', 'g.tx2', 'g.tx3', 'g.tx4', 'g.gk', 'g.ck', 'g.tbm', 'g.assessment', 'g.updated_at']);

        // Điểm cả lớp (để tính hạng và trung bình lớp) – một truy vấn duy nhất
        $classRows = DB::table('sm_grades as g')
            ->join('sm_enrollments as e', function ($j) {
                $j->on('e.student_id', '=', 'g.student_id')->on('e.school_year_id', '=', 'g.school_year_id');
            })
            ->join('sm_subjects as s', 's.id', '=', 'g.subject_id')
            ->where('g.school_year_id', $en['year_id'])->where('e.class_id', $en['class_id'])
            ->get(['g.student_id', 'g.subject_id', 'g.semester', 'g.tbm', 's.kind']);

        $by = [];       // [student][subject][semester] = tbm
        $kind = [];     // subject => kind
        foreach ($classRows as $r) {
            $by[$r->student_id][$r->subject_id][(int) $r->semester] = $r->tbm === null ? null : (float) $r->tbm;
            $kind[$r->subject_id] = $r->kind;
        }
        $tbmOf = function (array $subjMap, int $s) {
            return $s === 0 ? Grading::yearTbm($subjMap[1] ?? null, $subjMap[2] ?? null) : ($subjMap[$s] ?? null);
        };
        $gpaOf = function (int $student, int $s) use ($by, $kind, $tbmOf) {
            $vals = [];
            foreach ($by[$student] ?? [] as $subj => $map) {
                if (($kind[$subj] ?? 'score') !== 'score') continue;
                $v = $tbmOf($map, $s);
                if ($v !== null) $vals[] = $v;
            }
            return $vals ? array_sum($vals) / count($vals) : null;
        };

        // Hạng trong lớp
        $gpas = [];
        foreach (array_keys($by) as $st) {
            $g = $gpaOf((int) $st, $sem);
            if ($g !== null) $gpas[(int) $st] = $g;
        }
        arsort($gpas);
        $my = $gpas[$sid] ?? null;
        $rank = $my === null ? null : 1 + count(array_filter($gpas, fn ($g) => $g > $my + 1e-9));
        $classAvg = $gpas ? array_sum($gpas) / count($gpas) : null;
        $top = $gpas ? max($gpas) : null;

        // Trung bình lớp từng môn
        $subjAvg = [];
        foreach ($kind as $subj => $_) {
            $vals = [];
            foreach ($by as $map) {
                $v = isset($map[$subj]) ? $tbmOf($map[$subj], $sem) : null;
                if ($v !== null) $vals[] = $v;
            }
            $subjAvg[$subj] = $vals ? array_sum($vals) / count($vals) : null;
        }

        // Bảng điểm môn của em theo học kỳ đang chọn
        $perSubject = [];
        foreach ($mine as $g) {
            $row = $perSubject[$g->subject_id] ?? [
                'subject_id' => (int) $g->subject_id, 'subject' => $g->subject, 'code' => $g->code, 'kind' => $g->kind,
                'teacher' => $g->teacher, 'tx' => [], 'gk' => null, 'ck' => null, 'tbm' => null, 'assessment' => null, 'updated_at' => null,
            ];
            $semNo = (int) $g->semester;
            if ($sem === 0 || $semNo === $sem) {
                if ($sem !== 0) {
                    $row['tx'] = array_values(array_filter([$g->tx1, $g->tx2, $g->tx3, $g->tx4], fn ($v) => $v !== null));
                    $row['tx'] = array_map('floatval', $row['tx']);
                    $row['gk'] = $g->gk === null ? null : (float) $g->gk;
                    $row['ck'] = $g->ck === null ? null : (float) $g->ck;
                    $row['assessment'] = $g->assessment;
                    $row['updated_at'] = $g->updated_at;
                }
            }
            $perSubject[$g->subject_id] = $row;
        }
        $minScore = null;
        $subjects = [];
        foreach ($perSubject as $subj => $row) {
            $tbm = isset($by[$sid][$subj]) ? $tbmOf($by[$sid][$subj], $sem) : null;
            $row['tbm'] = Grading::r($tbm);
            $row['class_avg'] = Grading::r($subjAvg[$subj] ?? null);
            $row['delta'] = $tbm !== null && ($subjAvg[$subj] ?? null) !== null ? round($tbm - $subjAvg[$subj], 2) : null;
            $row['level'] = $row['kind'] === 'score' ? Grading::level($tbm) : 'none';
            if ($row['kind'] === 'score' && $tbm !== null) {
                $minScore = $minScore === null ? $tbm : min($minScore, $tbm);
            }
            $subjects[] = $row;
        }

        $summary = [
            'gpa' => Grading::r($my),
            'classification' => Grading::classify($my, $minScore),
            'min_score' => Grading::r($minScore),
            'rank' => $rank,
            'class_size' => count($gpas),
            'class_avg' => Grading::r($classAvg),
            'top_gpa' => Grading::r($top),
            'best' => $this->extreme($subjects, true),
            'weakest' => $this->extreme($subjects, false),
            'below5' => count(array_filter($subjects, fn ($s) => $s['kind'] === 'score' && $s['tbm'] !== null && $s['tbm'] < 5)),
        ];

        return [
            'years' => array_map(fn ($e) => ['year_id' => $e['year_id'], 'label' => $e['label'], 'class_name' => $e['class_name'], 'is_current' => (bool) $e['is_current']], $enrolls),
            'year' => ['year_id' => $en['year_id'], 'label' => $en['label'], 'class_name' => $en['class_name'], 'grade' => (int) $en['grade']],
            'semesters' => $semsAvailable,
            'semester' => $sem,
            'subjects' => $subjects,
            'summary' => $summary,
            'trend' => $this->trend($sid),
            'conduct' => $this->conduct($sid),
        ];
    }

    private function extreme(array $subjects, bool $best): ?array
    {
        $c = array_values(array_filter($subjects, fn ($s) => $s['kind'] === 'score' && $s['tbm'] !== null));
        if (!$c) return null;
        usort($c, fn ($a, $b) => $best ? $b['tbm'] <=> $a['tbm'] : $a['tbm'] <=> $b['tbm']);
        return ['subject' => $c[0]['subject'], 'tbm' => $c[0]['tbm']];
    }

    /** Điểm TB từng học kỳ qua các năm – vẽ biểu đồ xu hướng. */
    public function trend(int $sid): array
    {
        $rows = DB::table('sm_grades as g')
            ->join('sm_subjects as s', function ($j) { $j->on('s.id', '=', 'g.subject_id')->where('s.kind', '=', 'score'); })
            ->join('sm_school_years as y', 'y.id', '=', 'g.school_year_id')
            ->where('g.student_id', $sid)->whereNotNull('g.tbm')
            ->groupBy('g.school_year_id', 'y.label', 'y.start_date', 'g.semester')
            ->orderBy('y.start_date')->orderBy('g.semester')
            ->selectRaw('g.school_year_id as year_id, y.label, g.semester, AVG(g.tbm) as gpa')->get();
        return $rows->map(fn ($r) => ['year_id' => (int) $r->year_id, 'label' => "HK{$r->semester} · " . $r->label, 'semester' => (int) $r->semester, 'gpa' => round((float) $r->gpa, 2)])->all();
    }

    public function conduct(int $sid): array
    {
        return DB::table('sm_conduct as c')->join('sm_school_years as y', 'y.id', '=', 'c.school_year_id')
            ->where('c.student_id', $sid)->orderByDesc('y.start_date')
            ->get(['c.school_year_id as year_id', 'y.label', 'c.hk1', 'c.hk2', 'c.year_result'])->map(fn ($r) => (array) $r)->all();
    }

    public function conductNow(int $sid, ?int $yearId = null): ?array
    {
        $yearId ??= Ctx::yearId();
        $row = DB::table('sm_conduct')->where('student_id', $sid)->where('school_year_id', $yearId)->first();
        return $row ? (array) $row : null;
    }
}
