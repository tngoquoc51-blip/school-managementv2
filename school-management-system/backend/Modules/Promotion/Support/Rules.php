<?php

namespace Modules\Promotion\Support;

/**
 * Quy tắc xét lên lớp (khớp mô tả đang hiển thị trên trang Xét lên lớp cũ):
 *  - Ở lại lớp : học lực Kém HOẶC hạnh kiểm Chưa đạt
 *  - Cần xem xét: học lực Yếu
 *  - Còn lại   : đủ điều kiện lên lớp (khối 12: đủ điều kiện xét tốt nghiệp)
 * Sửa ngưỡng tại đây nếu nhà trường quy định khác.
 */
final class Rules
{
    public const DESCRIPTION = 'Ở lại lớp: học lực Kém hoặc hạnh kiểm Chưa đạt · Cần xem xét: học lực Yếu · Còn lại đủ điều kiện (khối 12 xét tốt nghiệp).';

    /** Học lực theo điểm TB các môn tính điểm và điểm môn thấp nhất. */
    public static function rank(?float $gpa, ?float $min): ?string
    {
        if ($gpa === null) return null;
        $min ??= 10.0;
        if ($gpa >= 8.0 && $min >= 6.5) return 'Giỏi';
        if ($gpa >= 6.5 && $min >= 5.0) return 'Khá';
        if ($gpa >= 5.0 && $min >= 3.5) return 'Trung bình';
        if ($gpa >= 3.5 && $min >= 2.0) return 'Yếu';
        return 'Kém';
    }

    /** @return 'pass'|'review'|'retain'|'unknown' */
    public static function auto(?string $rank, ?string $conduct): string
    {
        if ($rank === null) return 'unknown';
        if ($rank === 'Kém' || $conduct === 'Chưa đạt') return 'retain';
        if ($rank === 'Yếu') return 'review';
        return 'pass';
    }

    public static function autoLabel(string $a): string
    {
        return ['pass' => 'Đủ điều kiện', 'review' => 'Cần xem xét', 'retain' => 'Ở lại lớp', 'unknown' => 'Chưa đủ điểm'][$a] ?? $a;
    }

    /** Gợi ý quyết định cuối từ kết quả tự động. */
    public static function suggest(string $auto): ?string
    {
        return ['pass' => 'promote', 'review' => 'retake', 'retain' => 'retain'][$auto] ?? null;
    }

    public static function finalLabel(?string $f, int $grade = 0): string
    {
        return match ($f) {
            'promote' => $grade === 12 ? 'Đủ điều kiện tốt nghiệp' : 'Được lên lớp',
            'retake' => 'Thi lại / rèn luyện hè',
            'retain' => 'Ở lại lớp',
            default => 'Chưa quyết định',
        };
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
