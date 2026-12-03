<?php

namespace Modules\StudentDash\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Xác định học sinh đang đăng nhập (middleware StudentToken gắn tài khoản vào request) và các hàm tính điểm dùng chung.
 * Mọi truy vấn đều theo student_id của chính tài khoản, nên học sinh không thể xem dữ liệu của em khác.
 */
trait StudentCtx
{
    protected function me(Request $r): array
    {
        $acc = $r->attributes->get('sm_account');
        $sid = (int) ($acc['student_id'] ?? 0);
        abort_unless($sid > 0, 401, 'Phiên đăng nhập không hợp lệ.');
        $st = DB::table('sm_students')->where('id', $sid)->first(['id', 'code', 'full_name', 'gender', 'birth_date']);
        abort_unless($st, 404, 'Không tìm thấy học sinh.');
        $year = DB::table('sm_school_years')->where('is_current', 1)->first(['id', 'label']);
        abort_unless($year, 404, 'Chưa có năm học hiện tại.');
        $cls = DB::table('sm_enrollments as e')->join('sm_classes as c', 'c.id', '=', 'e.class_id')->where('e.student_id', $sid)->where('e.school_year_id', $year->id)
            ->first(['c.id', 'c.name', 'c.grade', 'c.homeroom_teacher_id']);
        abort_unless($cls, 404, 'Học sinh chưa được xếp lớp ở năm học hiện tại.');
        return ['sid' => $sid, 'st' => $st, 'sy' => (int) $year->id, 'year' => $year->label, 'cls' => $cls, 'cid' => (int) $cls->id, 'account_id' => (int) ($acc['id'] ?? 0)];
    }

    /** Điểm TB cả năm theo quy chế: (HK1 + 2×HK2) / 3; thiếu một kỳ thì lấy kỳ còn lại. */
    protected function yearTbm(?float $h1, ?float $h2): ?float
    {
        if ($h1 !== null && $h2 !== null) {
            return ($h1 + 2 * $h2) / 3;
        }
        return $h2 ?? $h1;
    }

    protected function rankOf(?float $a): ?string
    {
        return $a === null ? null : ($a >= 8 ? 'Giỏi' : ($a >= 6.5 ? 'Khá' : ($a >= 5 ? 'Trung bình' : ($a >= 3.5 ? 'Yếu' : 'Kém'))));
    }

    protected function mean(array $v): ?float
    {
        $v = array_values(array_filter($v, fn ($x) => $x !== null));
        return $v ? array_sum($v) / count($v) : null;
    }

    /** Thứ hạng (1 = cao nhất, đồng hạng cùng số) của $value trong tập $all. */
    protected function rankIn(float $value, array $all): int
    {
        return 1 + count(array_filter($all, fn ($x) => $x > $value + 1e-9));
    }
}
