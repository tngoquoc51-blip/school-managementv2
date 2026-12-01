<?php

namespace Modules\Promotion\Services;

use Illuminate\Support\Facades\DB;
use Modules\Promotion\Support\Rules;

/** Tính điểm TB năm, học lực, hạnh kiểm, kết quả tự động và quyết định đã lưu cho từng học sinh. */
class EvaluationService
{
    public function years(): array
    {
        return DB::table('sm_school_years')->orderByDesc('start_date')
            ->get(['id', 'label', 'is_current'])->map(fn ($y) => ['id' => (int) $y->id, 'label' => $y->label, 'is_current' => (bool) $y->is_current])->all();
    }

    public function yearId(?int $want): int
    {
        if ($want) return $want;
        $id = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id');
        return (int) ($id ?: DB::table('sm_school_years')->max('id'));
    }

    public function classes(int $yearId): array
    {
        return DB::table('sm_classes as c')
            ->leftJoin('sm_teachers as t', 't.id', '=', 'c.homeroom_teacher_id')
            ->orderBy('c.grade')->orderBy('c.name')
            ->get(['c.id', 'c.name', 'c.grade', 'c.homeroom_teacher_id', 't.full_name as homeroom'])
            ->map(fn ($c) => ['id' => (int) $c->id, 'name' => $c->name, 'grade' => (int) $c->grade, 'homeroom' => $c->homeroom, 'homeroom_id' => $c->homeroom_teacher_id ? (int) $c->homeroom_teacher_id : null])->all();
    }

    /**
     * Đánh giá toàn bộ học sinh của năm học (hoặc một lớp).
     * @return array<int,array> danh sách học sinh, mỗi phần tử gồm điểm, học lực, hạnh kiểm, kết quả tự động, quyết định.
     */
    public function evaluate(int $yearId, ?int $classId = null, ?int $studentId = null): array
    {
        $enr = DB::table('sm_enrollments as e')
            ->join('sm_students as st', 'st.id', '=', 'e.student_id')
            ->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.school_year_id', $yearId)
            ->when($classId, fn ($q) => $q->where('e.class_id', $classId))
            ->when($studentId, fn ($q) => $q->where('e.student_id', $studentId))
            ->orderBy('c.grade')->orderBy('c.name')->orderBy('st.full_name')
            ->get(['e.student_id', 'e.class_id', 'st.code', 'st.full_name', 'st.gender', 'c.name as class_name', 'c.grade']);

        $ids = $enr->pluck('student_id')->all();
        if (!$ids) return [];

        // Điểm các môn: tbm theo học kỳ
        $g = DB::table('sm_grades as g')
            ->join('sm_subjects as s', 's.id', '=', 'g.subject_id')
            ->where('g.school_year_id', $yearId)->where('s.kind', 'score')->whereNotNull('g.tbm')
            ->whereIn('g.student_id', $ids)
            ->get(['g.student_id', 'g.subject_id', 's.name as subject', 'g.semester', 'g.tbm']);
        $by = [];
        $subjName = [];
        foreach ($g as $r) {
            $by[$r->student_id][$r->subject_id][(int) $r->semester] = (float) $r->tbm;
            $subjName[$r->subject_id] = $r->subject;
        }

        $conduct = DB::table('sm_conduct')->where('school_year_id', $yearId)->whereIn('student_id', $ids)
            ->get(['student_id', 'hk1', 'hk2', 'year_result'])->keyBy('student_id');
        $dec = DB::table('pm_decisions')->where('school_year_id', $yearId)->whereIn('student_id', $ids)->get()->keyBy('student_id');
        $locks = DB::table('pm_locks')->where('school_year_id', $yearId)->pluck('locked_at', 'class_id')->all();

        $out = [];
        foreach ($enr as $e) {
            $subjects = [];
            $vals = [];
            foreach ($by[$e->student_id] ?? [] as $sid => $map) {
                $tbm = Rules::yearTbm($map[1] ?? null, $map[2] ?? null);
                if ($tbm === null) continue;
                $vals[] = $tbm;
                $subjects[] = ['subject_id' => (int) $sid, 'subject' => $subjName[$sid], 'hk1' => Rules::r($map[1] ?? null), 'hk2' => Rules::r($map[2] ?? null), 'year' => Rules::r($tbm)];
            }
            $gpa = $vals ? array_sum($vals) / count($vals) : null;
            $min = $vals ? min($vals) : null;
            $c = $conduct[$e->student_id] ?? null;
            $cond = $c ? ($c->year_result ?: ($c->hk2 ?: $c->hk1)) : null;
            $rank = Rules::rank($gpa, $min);
            $auto = Rules::auto($rank, $cond);
            $d = $dec[$e->student_id] ?? null;
            $low = array_values(array_filter($subjects, fn ($s) => $s['year'] !== null && $s['year'] < 5));
            $out[] = [
                'student_id' => (int) $e->student_id, 'code' => $e->code, 'full_name' => $e->full_name, 'gender' => $e->gender,
                'class_id' => (int) $e->class_id, 'class_name' => $e->class_name, 'grade' => (int) $e->grade,
                'gpa' => Rules::r($gpa), 'min_score' => Rules::r($min), 'rank' => $rank, 'conduct' => $cond,
                'below5' => count($low), 'low_subjects' => array_map(fn ($s) => ['subject_id' => $s['subject_id'], 'subject' => $s['subject'], 'year' => $s['year']], $low),
                'auto' => $auto, 'auto_label' => Rules::autoLabel($auto), 'suggest' => Rules::suggest($auto),
                'final' => $d?->final_result, 'final_label' => Rules::finalLabel($d?->final_result, (int) $e->grade),
                'reason' => $d?->reason, 'decided_by' => $d?->decided_by, 'decided_at' => $d?->decided_at,
                'locked' => isset($locks[$e->class_id]),
                'subjects' => $subjects,
            ];
        }

        // Hạng trong lớp theo điểm TB
        $groups = [];
        foreach ($out as $i => $s) if ($s['gpa'] !== null) $groups[$s['class_id']][$i] = $s['gpa'];
        foreach ($groups as $arr) {
            arsort($arr);
            foreach ($arr as $i => $gpa) {
                $out[$i]['class_rank'] = 1 + count(array_filter($arr, fn ($x) => $x > $gpa + 1e-9));
                $out[$i]['class_size'] = count($arr);
            }
        }
        return $out;
    }
}
