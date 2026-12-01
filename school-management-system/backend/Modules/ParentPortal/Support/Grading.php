<?php

namespace Modules\ParentPortal\Support;

/** Quy tắc xếp loại học lực (rút gọn theo Thông tư 22/2021/TT-BGDĐT). */
final class Grading
{
    public static function classify(?float $gpa, ?float $min): ?string
    {
        if ($gpa === null) {
            return null;
        }
        $min ??= 10;
        if ($gpa >= 8.0 && $min >= 6.5) return 'Tốt';
        if ($gpa >= 6.5 && $min >= 5.0) return 'Khá';
        if ($gpa >= 5.0 && $min >= 3.5) return 'Đạt';
        return 'Chưa đạt';
    }

    /** Mức màu cho một điểm: good|ok|warn|bad. */
    public static function level(?float $score): string
    {
        if ($score === null) return 'none';
        if ($score >= 8.0) return 'good';
        if ($score >= 6.5) return 'ok';
        if ($score >= 5.0) return 'warn';
        return 'bad';
    }

    /** Điểm TB môn cả năm = (HK1 + 2×HK2) / 3. */
    public static function yearTbm(?float $hk1, ?float $hk2): ?float
    {
        if ($hk1 !== null && $hk2 !== null) return ($hk1 + 2 * $hk2) / 3;
        return $hk2 ?? $hk1;
    }

    public static function r(?float $v, int $d = 2): ?float
    {
        return $v === null ? null : round($v, $d);
    }
}
