<?php

namespace Modules\Promotion\Support;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Xác thực nhân viên Giáo vụ. Hỗ trợ:
 *  1) sm_staff_tokens + sm_staff_accounts (token lưu sha256)
 *  2) Sanctum (bảng users / personal_access_tokens)
 * Quyền ghi (duyệt, khóa): biến .env PROMOTION_MANAGE_ROLES="academic,admin,..." (để trống = mọi tài khoản đã đăng nhập).
 */
class Staff
{
    public function handle(Request $request, Closure $next)
    {
        $me = self::authenticate($request);
        if (!$me) {
            $why = $request->bearerToken()
                ? 'Mã đăng nhập không khớp tài khoản nhân viên nào (sm_staff_tokens / personal_access_tokens).'
                : 'Yêu cầu không kèm mã đăng nhập (Authorization).';
            return response()->json(['success' => false, 'message' => 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 'reason' => $why], 401);
        }
        $request->attributes->set('pm_staff', $me);
        return $next($request);
    }

    /** @return array{id:int,name:string,role:string,source:string}|null */
    public static function authenticate(Request $request): ?array
    {
        $token = $request->bearerToken();
        if (!$token) return null;
        $plain = str_contains($token, '|') ? explode('|', $token, 2)[1] : $token;

        try {
            $row = DB::table('sm_staff_tokens as t')
                ->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->where('t.token_hash', hash('sha256', $plain))
                ->where('t.expires_at', '>', now())
                ->first(['a.id', 'a.full_name', 'a.role']);
            if ($row) return ['id' => (int) $row->id, 'name' => (string) $row->full_name, 'role' => (string) $row->role, 'source' => 'staff'];
        } catch (\Throwable) {
        }

        try {
            if (class_exists(\Laravel\Sanctum\PersonalAccessToken::class)) {
                $pat = \Laravel\Sanctum\PersonalAccessToken::findToken($token);
                if ($pat && (!$pat->expires_at || $pat->expires_at->isFuture()) && $pat->tokenable && str_ends_with((string) $pat->tokenable_type, 'User')) {
                    $u = $pat->tokenable;
                    return ['id' => (int) $u->id, 'name' => (string) $u->name, 'role' => (string) ($u->role ?? 'user'), 'source' => 'user'];
                }
            }
        } catch (\Throwable) {
        }
        return null;
    }

    public static function me(Request $r): array
    {
        $m = $r->attributes->get('pm_staff');
        if (!$m) throw new PromotionException('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 401);
        return $m;
    }

    public static function canManage(array $me): bool
    {
        $roles = array_filter(array_map('trim', explode(',', (string) env('PROMOTION_MANAGE_ROLES', ''))));
        return !$roles || in_array($me['role'], $roles, true);
    }

    public static function requireManage(array $me): void
    {
        if (!self::canManage($me)) throw new PromotionException('Tài khoản của bạn không có quyền thực hiện thao tác này.', 403);
    }
}
