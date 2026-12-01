<?php

namespace Modules\TeacherGrade\Support;

/**
 * Quy tắc điểm theo Thông tư 22/2021/TT-BGDĐT (THPT). Gom một chỗ để các service dùng chung.
 */
final class GradeRules
{
    public const ADMIN_ROLES = ['super_admin', 'principal', 'vice_principal', 'academic'];

    /** Cột điểm số, theo thứ tự nhập. */
    public const COLUMNS = ['tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck'];

    public const LABELS = [
        'tx1' => 'ĐĐGtx 1', 'tx2' => 'ĐĐGtx 2', 'tx3' => 'ĐĐGtx 3', 'tx4' => 'ĐĐGtx 4',
        'gk' => 'Giữa kỳ', 'ck' => 'Cuối kỳ', 'tbm' => 'TB môn', 'assessment' => 'Nhận xét',
    ];

    public const PASS_VALUES = ['Đạt', 'Chưa đạt'];

    public const BANDS = [
        ['key' => 'excellent', 'label' => 'Giỏi', 'min' => 8.0],
        ['key' => 'good', 'label' => 'Khá', 'min' => 6.5],
        ['key' => 'average', 'label' => 'Trung bình', 'min' => 5.0],
        ['key' => 'weak', 'label' => 'Yếu', 'min' => 3.5],
        ['key' => 'poor', 'label' => 'Kém', 'min' => -1],
    ];

    /** Số cột ĐĐGtx tối thiểu theo số tiết/năm (35 tuần): ≤35 tiết → 2, ≤70 tiết → 3, >70 tiết → 4. */
    public static function requiredTx(int $periodsPerWeek): int
    {
        $year = $periodsPerWeek * 35;

        return $year <= 35 ? 2 : ($year <= 70 ? 3 : 4);
    }

    /** TB môn = (ΣĐĐGtx + 2×GK + 3×CK) / (số cột ĐĐGtx đã có + 5). Thiếu GK hoặc CK thì chưa tính. */
    public static function tbm(array $v): ?float
    {
        if (($v['gk'] ?? null) === null || ($v['ck'] ?? null) === null) {
            return null;
        }
        $tx = array_values(array_filter([$v['tx1'] ?? null, $v['tx2'] ?? null, $v['tx3'] ?? null, $v['tx4'] ?? null], fn ($x) => $x !== null));

        return round((array_sum(array_map('floatval', $tx)) + 2 * (float) $v['gk'] + 3 * (float) $v['ck']) / (count($tx) + 5), 1);
    }

    public static function band(?float $v): ?string
    {
        if ($v === null) {
            return null;
        }
        foreach (self::BANDS as $b) {
            if ($v >= $b['min']) {
                return $b['key'];
            }
        }

        return 'poor';
    }

    /**
     * Xếp loại học lực THPT (TT22): Tốt / Khá / Đạt / Chưa đạt.
     * $subjects: [['name'=>..., 'tbm'=>float|null], ...] (chỉ các môn tính điểm).
     */
    public static function academicRank(array $subjects): ?string
    {
        $scored = array_values(array_filter($subjects, fn ($s) => $s['tbm'] !== null));
        if (! $scored || count($scored) < count($subjects)) {
            return null; // chưa đủ điểm các môn
        }
        $avg = array_sum(array_column($scored, 'tbm')) / count($scored);
        $min = min(array_column($scored, 'tbm'));
        $core = array_values(array_filter($scored, fn ($s) => in_array(mb_strtolower($s['name']), ['toán', 'ngữ văn'], true)));
        $coreOk = fn (float $t) => ! $core || max(array_column($core, 'tbm')) >= $t;

        if ($avg >= 8.0 && $coreOk(8.0) && $min >= 6.5) return 'Tốt';
        if ($avg >= 6.5 && $coreOk(6.5) && $min >= 5.0) return 'Khá';
        if ($avg >= 5.0 && $coreOk(5.0) && $min >= 3.5) return 'Đạt';

        return 'Chưa đạt';
    }
}
