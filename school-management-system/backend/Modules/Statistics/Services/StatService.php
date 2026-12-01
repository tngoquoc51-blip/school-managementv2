<?php

namespace Modules\Statistics\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Các hàm dùng chung cho báo cáo: năm học, học kỳ, ngưỡng xếp loại, bộ lọc. */
class StatService
{
    public function years()
    {
        return DB::table('sm_school_years')->orderByDesc('start_date')->get(['id', 'label', 'start_date', 'end_date', 'is_current', 'status']);
    }

    /** Trả về [yearId, semesterCode] từ request (mặc định: hiện hành). */
    public function context(Request $r): array
    {
        $years = $this->years();
        $cur = $years->firstWhere('is_current', 1) ?? $years->first();
        $y = (int) ($r->query('year') ?: ($cur->id ?? 0));
        $sem = DB::table('sm_semesters')->where('school_year_id', $y)->orderByDesc('is_current')->orderBy('code')->first();
        $s = (int) ($r->query('semester') ?: ($sem->code ?? 1));
        return [$y, in_array($s, [1, 2], true) ? $s : 1];
    }

    /** Ngưỡng xếp loại học lực lấy từ Cài đặt hệ thống > Quy chế học vụ (nếu có). */
    public function thresholds(): array
    {
        $t = ['pass' => 5.0, 'good' => 6.5, 'excellent' => 8.0];
        try {
            $rows = DB::table('sys_settings')->where('grp', 'academic')->whereIn('skey', ['pass_score', 'good_score', 'excellent_score'])->pluck('svalue', 'skey');
            if (isset($rows['pass_score']) && $rows['pass_score'] !== '') $t['pass'] = (float) $rows['pass_score'];
            if (isset($rows['good_score']) && $rows['good_score'] !== '') $t['good'] = (float) $rows['good_score'];
            if (isset($rows['excellent_score']) && $rows['excellent_score'] !== '') $t['excellent'] = (float) $rows['excellent_score'];
        } catch (\Throwable) {}
        return $t;
    }

    /** Đi muộn có tính là có mặt không (bảng sm_ca_settings.late_counts_present). */
    public function lateCounts(): int
    {
        try { return (int) (DB::table('sm_ca_settings')->where('k', 'late_counts_present')->value('v') ?? 1) ? 1 : 0; }
        catch (\Throwable) { return 1; }
    }

    public function levelCase(array $t): string
    {
        $e = (float) $t['excellent']; $g = (float) $t['good']; $p = (float) $t['pass'];
        return "CASE WHEN a >= $e THEN 'Giỏi' WHEN a >= $g THEN 'Khá' WHEN a >= $p THEN 'Trung bình' WHEN a >= 3.5 THEN 'Yếu' ELSE 'Kém' END";
    }

    public const LEVELS = ['Giỏi', 'Khá', 'Trung bình', 'Yếu', 'Kém'];

    /** Truy vấn điểm môn tính điểm của 1 học kỳ, kèm bộ lọc khối/lớp/môn. */
    public function gradeQuery(int $y, int $s, $grade = null, $classId = null, $subjectId = null)
    {
        $q = DB::table('sm_grades as g')
            ->join('sm_classes as c', 'c.id', '=', 'g.class_id')
            ->join('sm_subjects as sb', 'sb.id', '=', 'g.subject_id')
            ->where('g.school_year_id', $y)->where('g.semester', $s)
            ->whereNotNull('g.tbm')->where('sb.kind', 'score');
        if ($grade)     $q->where('c.grade', (int) $grade);
        if ($classId)   $q->where('g.class_id', (int) $classId);
        if ($subjectId) $q->where('g.subject_id', (int) $subjectId);
        return $q;
    }

    public function r1($v, int $d = 1): ?float
    {
        return $v === null ? null : round((float) $v, $d);
    }

    /** Ghi nhật ký xuất báo cáo. */
    public function logExport(Request $r, string $type, array $params, int $rows): void
    {
        try {
            DB::table('rpt_export_logs')->insert([
                'user_id' => $r->user()->id ?? null, 'user_name' => $r->user()->name ?? null,
                'report_type' => $type, 'params' => json_encode($params, JSON_UNESCAPED_UNICODE),
                'row_count' => $rows, 'ip' => $r->ip(), 'created_at' => now(),
            ]);
        } catch (\Throwable $e) { report($e); }
    }
}
