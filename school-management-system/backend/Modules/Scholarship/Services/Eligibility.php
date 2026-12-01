<?php

namespace Modules\Scholarship\Services;

use Illuminate\Support\Facades\DB;

/** Tính điểm trung bình, hạnh kiểm, diện chính sách và điểm ưu tiên từ dữ liệu thật. */
class Eligibility
{
    public const CONDUCT = ['Chưa đạt' => 1, 'Đạt' => 2, 'Khá' => 3, 'Tốt' => 4];
    public const CONDUCT_WEIGHT = ['Chưa đạt' => 0.2, 'Đạt' => 0.5, 'Khá' => 0.75, 'Tốt' => 1.0];
    /** Diện khó khăn được tính là "cần hỗ trợ" và điểm ưu tiên tương ứng. */
    public const NEED_POINTS = ['poor_household' => 30, 'policy_family' => 25, 'near_poor' => 20];
    public const KIND_LABEL = ['poor_household' => 'Hộ nghèo', 'policy_family' => 'Con thương binh, liệt sĩ', 'near_poor' => 'Hộ cận nghèo', 'sibling' => 'Anh chị em cùng học', 'other' => 'Diện khác'];

    public function __construct(private SchGuard $g) {}

    private function gpaCol(string $basis): string
    {
        return ['sem1' => 'g.gpa1', 'sem2' => 'g.gpa2'][$basis] ?? 'g.gpa_year';
    }

    private function conductCol(string $basis): string
    {
        return ['sem1' => 'cd.hk1', 'sem2' => 'cd.hk2'][$basis] ?? 'cd.year_result';
    }

    public function priority(?float $gpa, ?string $conduct, ?string $needTag): int
    {
        $s = $this->g->settings();
        $wsum = max(1, $s['w_gpa'] + $s['w_conduct'] + $s['w_need']);
        $v = $s['w_gpa'] * (($gpa ?? 0) / 10) + $s['w_conduct'] * (self::CONDUCT_WEIGHT[$conduct ?? ''] ?? 0.5)
            + $s['w_need'] * ((self::NEED_POINTS[$needTag ?? ''] ?? 0) / 30);
        return (int) max(0, min(100, round($v / $wsum * 100)));
    }

    /** Diện khó khăn nặng nhất của học sinh trong năm học. */
    public function needTag(int $studentId, int $year): ?string
    {
        $kinds = DB::table('sm_fee_waivers')->where('student_id', $studentId)->where('school_year_id', $year)->pluck('kind')->all();
        $best = null;
        foreach ($kinds as $k) if (isset(self::NEED_POINTS[$k]) && (! $best || self::NEED_POINTS[$k] > self::NEED_POINTS[$best])) $best = $k;
        return $best;
    }

    /** Ảnh chụp thông tin xét duyệt: lớp, điểm, hạnh kiểm, diện chính sách, điểm ưu tiên. */
    public function snapshot(object $program, int $studentId, int $year): array
    {
        $enr = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->where('e.student_id', $studentId)->where('e.school_year_id', $year)->first(['c.id as class_id', 'c.grade', 'c.name as class_name']);
        $g = DB::table('v_sch_gpa')->where('student_id', $studentId)->where('school_year_id', $year)->first();
        $cd = DB::table('sm_conduct')->where('student_id', $studentId)->where('school_year_id', $year)->first();
        $gpa = $g ? (float) (['sem1' => $g->gpa1, 'sem2' => $g->gpa2][$program->gpa_basis] ?? $g->gpa_year) : null;
        $conduct = $cd ? (['sem1' => $cd->hk1, 'sem2' => $cd->hk2][$program->gpa_basis] ?? $cd->year_result) : null;
        $need = $this->needTag($studentId, $year);
        return ['enrolled' => (bool) $enr, 'class_id' => $enr->class_id ?? null, 'grade' => $enr->grade ?? null, 'class_name' => $enr->class_name ?? null,
            'gpa' => $gpa, 'conduct' => $conduct ?: null, 'need_tag' => $need, 'score' => $this->priority($gpa, $conduct, $need)];
    }

    /** Danh sách tiêu chí đạt / chưa đạt của học sinh so với chương trình. */
    public function checks(object $program, array $snap): array
    {
        $out = [];
        $out[] = ['key' => 'enrolled', 'label' => 'Đang theo học trong năm học', 'ok' => $snap['enrolled'], 'detail' => $snap['enrolled'] ? 'Lớp ' . $snap['class_name'] : 'Chưa xếp lớp'];
        $grades = array_filter(array_map('intval', explode(',', $program->grades)));
        $out[] = ['key' => 'grade', 'label' => 'Khối lớp thuộc phạm vi', 'ok' => ! $grades || in_array((int) $snap['grade'], $grades), 'detail' => 'Khối ' . ($snap['grade'] ?? '—') . ' / áp dụng ' . $program->grades];
        if ($program->min_gpa !== null) {
            $out[] = ['key' => 'gpa', 'label' => "Điểm trung bình ≥ {$program->min_gpa}", 'ok' => $snap['gpa'] !== null && $snap['gpa'] >= (float) $program->min_gpa, 'detail' => $snap['gpa'] !== null ? 'Đạt ' . number_format($snap['gpa'], 2) : 'Chưa có điểm'];
        }
        if ($program->min_conduct) {
            $ok = (self::CONDUCT[$snap['conduct'] ?? ''] ?? 0) >= (self::CONDUCT[$program->min_conduct] ?? 0);
            $out[] = ['key' => 'conduct', 'label' => "Hạnh kiểm từ {$program->min_conduct}", 'ok' => $ok, 'detail' => $snap['conduct'] ?: 'Chưa có hạnh kiểm'];
        }
        if ($program->need_required) {
            $out[] = ['key' => 'need', 'label' => 'Thuộc diện hộ nghèo / cận nghèo / chính sách', 'ok' => (bool) $snap['need_tag'], 'detail' => $snap['need_tag'] ? self::KIND_LABEL[$snap['need_tag']] : 'Chưa có hồ sơ miễn giảm'];
        }
        return $out;
    }

    public function eligible(array $checks): bool
    {
        foreach ($checks as $c) if (! $c['ok']) return false;
        return true;
    }

    /** Học sinh đủ điều kiện nhưng chưa có hồ sơ ở chương trình này, xếp theo điểm ưu tiên. */
    public function candidates(object $p, int $year, int $limit = 200): array
    {
        $gpa = $this->gpaCol($p->gpa_basis);
        $cond = $this->conductCol($p->gpa_basis);
        $needSub = DB::table('sm_fee_waivers')->where('school_year_id', $year)->whereIn('kind', array_keys(self::NEED_POINTS))
            ->selectRaw("student_id, SUBSTRING_INDEX(GROUP_CONCAT(kind ORDER BY FIELD(kind,'near_poor','policy_family','poor_household') DESC), ',', 1) AS kind")->groupBy('student_id');
        $q = DB::table('sm_enrollments as e')
            ->join('sm_students as s', 's.id', '=', 'e.student_id')->join('sm_classes as c', 'c.id', '=', 'e.class_id')
            ->leftJoin('v_sch_gpa as g', fn ($j) => $j->on('g.student_id', '=', 'e.student_id')->on('g.school_year_id', '=', 'e.school_year_id'))
            ->leftJoin('sm_conduct as cd', fn ($j) => $j->on('cd.student_id', '=', 'e.student_id')->on('cd.school_year_id', '=', 'e.school_year_id'))
            ->leftJoinSub($needSub, 'nw', 'nw.student_id', '=', 'e.student_id')
            ->where('e.school_year_id', $year)
            ->whereNotExists(fn ($x) => $x->select(DB::raw(1))->from('sm_sch_applications as a')->whereColumn('a.student_id', 'e.student_id')
                ->where('a.program_id', $p->id)->where('a.school_year_id', $year)->whereNotIn('a.status', ['rejected', 'withdrawn']));
        $grades = array_filter(array_map('intval', explode(',', $p->grades)));
        if ($grades) $q->whereIn('c.grade', $grades);
        if ($p->min_gpa !== null) $q->where($gpa, '>=', $p->min_gpa);
        if ($p->min_conduct) $q->whereRaw("FIELD($cond,'Chưa đạt','Đạt','Khá','Tốt') >= ?", [self::CONDUCT[$p->min_conduct] ?? 1]);
        if ($p->need_required) $q->whereNotNull('nw.kind');
        $total = (clone $q)->count();
        $rows = $q->orderByRaw("$gpa DESC")->orderBy('s.id')->limit($limit)
            ->get(['s.id as student_id', 's.code', 's.full_name', 'c.name as class_name', 'c.grade', DB::raw("$gpa as gpa"), DB::raw("$cond as conduct"), 'nw.kind as need_tag']);
        $list = $rows->map(function ($x) {
            $x->gpa = $x->gpa !== null ? (float) $x->gpa : null;
            $x->score = $this->priority($x->gpa, $x->conduct, $x->need_tag);
            return $x;
        })->sortByDesc('score')->values();
        return ['total' => $total, 'list' => $list];
    }

    /** Mức sử dụng của chương trình: số suất đã cấp, tiền đã cam kết và đã chi. */
    public function usage(int $programId): array
    {
        $a = DB::table('sm_sch_awards')->where('program_id', $programId)->whereIn('status', ['active', 'suspended', 'completed'])
            ->selectRaw('COUNT(*) n, COALESCE(SUM(amount),0) committed')->first();
        $paid = (int) DB::table('sm_sch_payouts as p')->join('sm_sch_awards as w', 'w.id', '=', 'p.award_id')
            ->where('w.program_id', $programId)->where('p.status', 'paid')->sum('p.amount');
        $apps = DB::table('sm_sch_applications')->where('program_id', $programId)->selectRaw("COUNT(*) total, SUM(status IN ('submitted','reviewing','need_info','recommended')) pending")->first();
        return ['awards' => (int) $a->n, 'committed' => (int) $a->committed, 'paid' => $paid, 'applications' => (int) $apps->total, 'pending' => (int) $apps->pending];
    }

    /** Số tiền quỹ đã cam kết cho tất cả chương trình dùng quỹ này. */
    public function fundCommitted(int $fundId): int
    {
        return (int) DB::table('sm_sch_awards as w')->join('sm_sch_programs as p', 'p.id', '=', 'w.program_id')
            ->where('p.fund_id', $fundId)->whereIn('w.status', ['active', 'suspended', 'completed'])->sum('w.amount');
    }

    /** Tạo hồ sơ cho học sinh (trả về id, hoặc null nếu chưa xếp lớp / đã có hồ sơ). */
    public function createApplication(object $program, int $studentId, int $year, string $source, string $actor, ?string $reason = null): ?int
    {
        $snap = $this->snapshot($program, $studentId, $year);
        if (! $snap['enrolled']) return null;
        $dup = DB::table('sm_sch_applications')->where('program_id', $program->id)->where('student_id', $studentId)->where('school_year_id', $year)
            ->whereNotIn('status', ['rejected', 'withdrawn'])->exists();
        if ($dup) return null;
        $docs = [];
        foreach (json_decode($program->docs ?? '[]', true) ?: [] as $d) $docs[$d] = false;
        $now = now();
        return DB::transaction(function () use ($program, $studentId, $year, $source, $actor, $reason, $snap, $docs, $now) {
            $id = DB::table('sm_sch_applications')->insertGetId([
                'code' => 'TMP' . uniqid(), 'program_id' => $program->id, 'student_id' => $studentId, 'school_year_id' => $year, 'class_id' => $snap['class_id'],
                'source' => $source, 'gpa' => $snap['gpa'], 'conduct' => $snap['conduct'], 'need_tag' => $snap['need_tag'], 'score' => $snap['score'],
                'reason' => $reason, 'docs' => json_encode($docs, JSON_UNESCAPED_UNICODE), 'status' => 'submitted', 'proposed_amount' => $program->amount,
                'created_by' => $actor, 'created_at' => $now, 'updated_at' => $now,
            ]);
            DB::table('sm_sch_applications')->where('id', $id)->update(['code' => sprintf('HS-%s-%05d', date('Y'), $id)]);
            DB::table('sm_sch_logs')->insert(['entity' => 'application', 'entity_id' => $id, 'student_id' => $studentId, 'action' => 'create',
                'summary' => 'Tiếp nhận hồ sơ: ' . $program->name, 'actor_name' => $actor, 'created_at' => $now]);
            return $id;
        });
    }
}
