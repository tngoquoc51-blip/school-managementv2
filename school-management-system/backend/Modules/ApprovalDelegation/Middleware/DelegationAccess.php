<?php

namespace Modules\ApprovalDelegation\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\ApprovalDelegation\Services\Actor;

/**
 * Tự xác thực, hỗ trợ cả 2 loại đăng nhập của hệ thống:
 *  1) Token nhân viên (sm_staff_tokens + sm_staff_accounts) — cổng Ban giám hiệu / giáo vụ / giáo viên
 *  2) Token Sanctum (users + Spatie role) — cổng quản trị
 * Route KHÔNG cần thêm middleware auth khác.
 */
class DelegationAccess
{
    /** Vai trò được vào module. Người chỉ là bên nhận ủy quyền (vd giáo vụ) chỉ thấy các ủy quyền liên quan tới mình. */
    public const ROLES = ['super_admin', 'principal', 'vice_principal', 'academic'];

    public function handle(Request $request, Closure $next)
    {
        $actor = $this->resolve($request);
        if (! $actor) {
            return response()->json(['success' => false, 'message' => 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'], 401);
        }
        if (! $actor->hasAnyRole(self::ROLES)) {
            return response()->json(['success' => false, 'message' => 'Bạn không có quyền sử dụng chức năng ủy quyền phê duyệt.'], 403);
        }
        $request->attributes->set('dg_actor', $actor);
        return $next($request);
    }

    private function resolve(Request $request): ?Actor
    {
        $raw = $request->bearerToken();
        if (! $raw) return null;

        $cands = array_values(array_unique(array_filter([
            hash('sha256', $raw),
            str_contains($raw, '|') ? hash('sha256', explode('|', $raw, 2)[1]) : null,
            hash_hmac('sha256', $raw, (string) config('app.key')),
        ])));
        try {
            $s = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->whereIn('t.token_hash', $cands)->where('t.expires_at', '>', now())->where('a.status', 'active')
                ->first(['a.id', 'a.full_name', 'a.role']);
        } catch (\Throwable $e) { $s = null; }
        if ($s) return new Actor((int) $s->id, (string) $s->full_name, [$s->role], (int) $s->id, 'staff');

        try { $u = $request->user('sanctum'); } catch (\Throwable $e) { $u = null; }
        if ($u && method_exists($u, 'getRoleNames')) {
            $sid = null;
            try {
                $sid = DB::table('sm_staff_accounts')->whereIn('username', array_filter([(string) ($u->email ?? ''), (string) ($u->username ?? '')]))->value('id');
            } catch (\Throwable $e) {}
            return new Actor((int) $u->id, (string) ($u->name ?? ('#' . $u->id)), $u->getRoleNames()->all(), $sid ? (int) $sid : null, 'user');
        }
        return null;
    }
}
