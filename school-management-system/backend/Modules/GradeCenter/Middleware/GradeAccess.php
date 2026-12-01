<?php

namespace Modules\GradeCenter\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Modules\GradeCenter\Services\Actor;

/**
 * Tự xác thực, hỗ trợ cả 2 loại đăng nhập của hệ thống:
 *  1) Token nhân viên (sm_staff_tokens + sm_staff_accounts)
 *  2) Token Sanctum (users + Spatie role) — cổng quản trị /admin
 * Route KHÔNG cần thêm middleware auth khác.
 */
class GradeAccess
{
    public const ROLES = ['academic', 'vice_principal', 'principal', 'super_admin', 'admin'];

    public function handle(Request $request, Closure $next)
    {
        $actor = $this->resolve($request);
        if (! $actor) {
            return response()->json(['success' => false, 'message' => 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'], 401);
        }
        if (! $this->allowed($actor)) {
            return response()->json(['success' => false, 'message' => 'Bạn không có quyền quản lý điểm (Giáo vụ / Ban giám hiệu). Vai trò hiện tại: ' . (implode(', ', $actor->roles) ?: 'không có') . '.'], 403);
        }
        $request->attributes->set('gc_actor', $actor);
        return $next($request);
    }

    /** Chấp nhận tên vai trò chuẩn và các biến thể (academic_staff, giao_vu, Giáo vụ, hieu_truong...) */
    private function allowed(Actor $a): bool
    {
        if ($a->hasAnyRole(self::ROLES)) return true;
        foreach ($a->roles as $r) {
            $n = strtolower(preg_replace('/[\s\-]+/', '_', trim((string) $r)));
            foreach (['academic', 'giao_vu', 'giaovu', 'giáo_vụ', 'principal', 'vice_principal', 'hieu_truong', 'hieutruong', 'hiệu_trưởng', 'pho_hieu', 'admin', 'bgh', 'education_office', 'registrar'] as $k) {
                if ($n === $k || str_contains($n, $k)) return true;
            }
        }
        return false;
    }

    private function resolve(Request $request): ?Actor
    {
        $raw = $request->bearerToken();
        if (! $raw) return null;

        // 1) Token nhân viên
        $cands = array_values(array_unique(array_filter([
            hash('sha256', $raw),
            str_contains($raw, '|') ? hash('sha256', explode('|', $raw, 2)[1]) : null,
            hash_hmac('sha256', $raw, (string) config('app.key')),
        ])));
        try {
            $s = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->whereIn('t.token_hash', $cands)->where('t.expires_at', '>', now())->where('a.status', 'active')
                ->first(['a.id', 'a.full_name', 'a.role', 'a.teacher_id']);
        } catch (\Throwable $e) { $s = null; }
        if ($s) {
            $roles = [$s->role];
            // Tài khoản GV khác vai trò của cùng một giáo viên (vd GVCN + GV bộ môn) → gộp vai trò
            if ($s->teacher_id) $roles = array_values(array_unique(array_merge($roles, DB::table('sm_staff_accounts')->where('teacher_id', $s->teacher_id)->where('status', 'active')->pluck('role')->all())));
            return new Actor((int) $s->id, (string) $s->full_name, $roles, $s->teacher_id ? (int) $s->teacher_id : null, 'staff');
        }

        // 2) Sanctum + Spatie
        try { $u = $request->user('sanctum'); } catch (\Throwable $e) { $u = null; }
        if ($u && method_exists($u, 'getRoleNames')) {
            try { $tid = DB::table('sm_teacher_users')->where('user_id', $u->id)->value('teacher_id'); } catch (\Throwable $e) { $tid = null; }
            $roles = $u->getRoleNames()->all();
            try {
                $mail = strtolower((string) ($u->email ?? ''));
                if ($mail !== '') {
                    $extra = DB::table('sm_staff_accounts')->whereRaw('LOWER(username) = ?', [$mail])->where('status', 'active')->pluck('role')->all();
                    $roles = array_values(array_unique(array_merge($roles, $extra)));
                }
            } catch (\Throwable $e) {}
            return new Actor((int) $u->id, (string) ($u->name ?? ('#' . $u->id)), $roles, $tid ? (int) $tid : null, 'user');
        }
        return null;
    }
}
