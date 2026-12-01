<?php

namespace Modules\ParentPortal\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Xác định "ai đang đăng nhập" và "đang xem học sinh nào".
 * Hỗ trợ 2 kiểu đăng nhập:
 *  1) Tài khoản phụ huynh trong bảng users (token Sanctum) -> con lấy từ pp_links
 *     (hoặc tự khớp theo tên bố/mẹ/người giám hộ trong sm_student_profiles).
 *  2) Tài khoản học sinh (sm_accounts + sm_api_tokens) -> phụ huynh dùng tài khoản của con.
 */
final class Ctx
{
    /** @return array{key:string,user_id:?int,account_id:?int,student_id:?int,name:string}|null */
    public static function authenticate(Request $request): ?array
    {
        $token = $request->bearerToken();
        if (!$token) {
            return null;
        }

        // 1) Sanctum (users)
        try {
            if (class_exists(\Laravel\Sanctum\PersonalAccessToken::class)) {
                $pat = \Laravel\Sanctum\PersonalAccessToken::findToken($token);
                $alive = $pat && (!$pat->expires_at || $pat->expires_at->isFuture());
                if ($alive && $pat->tokenable && str_ends_with((string) $pat->tokenable_type, 'User')) {
                    $u = $pat->tokenable;
                    return ['key' => 'u' . $u->id, 'user_id' => (int) $u->id, 'account_id' => null, 'student_id' => null, 'name' => (string) $u->name];
                }
            }
        } catch (\Throwable) {
            // bỏ qua, thử kiểu đăng nhập tiếp theo
        }

        // 2) Tài khoản học sinh (sm_api_tokens lưu sha256 của token)
        try {
            $plain = str_contains($token, '|') ? explode('|', $token, 2)[1] : $token;
            $acc = DB::table('sm_api_tokens as t')
                ->join('sm_accounts as a', 'a.id', '=', 't.account_id')
                ->join('sm_students as s', 's.id', '=', 'a.student_id')
                ->where('t.token_hash', hash('sha256', $plain))
                ->where('t.expires_at', '>', now())
                ->first(['a.id', 'a.student_id', 's.full_name']);
            if ($acc) {
                return ['key' => 'a' . $acc->id, 'user_id' => null, 'account_id' => (int) $acc->id, 'student_id' => (int) $acc->student_id, 'name' => 'Phụ huynh ' . $acc->full_name];
            }
        } catch (\Throwable) {
        }

        return null;
    }

    public static function owner(Request $r): array
    {
        $o = $r->attributes->get('pp_owner');
        if (!$o) {
            throw new PortalException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 401);
        }
        return $o;
    }

    /** Danh sách mã học sinh (con) mà tài khoản được xem. */
    public static function children(array $owner): array
    {
        $ids = [];
        if ($owner['account_id']) {
            $ids[] = (int) $owner['student_id'];
            $ids = array_merge($ids, DB::table('pp_links')->where('account_id', $owner['account_id'])->pluck('student_id')->all());
        }
        if ($owner['user_id']) {
            $ids = array_merge($ids, DB::table('pp_links')->where('user_id', $owner['user_id'])->orderByDesc('is_primary')->pluck('student_id')->all());
            if (!$ids) {
                $name = $owner['name'];
                $ids = DB::table('sm_student_profiles')
                    ->where(fn ($q) => $q->where('father_name', $name)->orWhere('mother_name', $name)->orWhere('guardian_name', $name))
                    ->pluck('student_id')->all();
            }
        }
        return array_values(array_unique(array_map('intval', $ids)));
    }

    /** Học sinh đang xem (child_id trên query / header X-Child-Id, mặc định con đầu tiên). */
    public static function child(Request $r): int
    {
        $owner = self::owner($r);
        $all = self::children($owner);
        if (!$all) {
            throw new PortalException('Tài khoản chưa được liên kết với học sinh nào. Vui lòng liên hệ nhà trường.', 403);
        }
        $want = (int) ($r->query('child_id') ?: $r->header('X-Child-Id') ?: $r->input('child_id') ?: 0);
        if ($want && !in_array($want, $all, true)) {
            throw new PortalException('Bạn không có quyền xem học sinh này.', 403);
        }
        return $want ?: $all[0];
    }

    public static function yearId(): int
    {
        $id = DB::table('sm_school_years')->where('is_current', 1)->orderByDesc('id')->value('id');
        return (int) ($id ?: DB::table('sm_school_years')->max('id'));
    }

    public static function hasTable(string $t): bool
    {
        static $cache = [];
        return $cache[$t] ??= Schema::hasTable($t);
    }
}
