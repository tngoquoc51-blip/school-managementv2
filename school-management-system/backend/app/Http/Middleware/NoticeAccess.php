<?php

namespace App\Http\Middleware;

use App\Support\AcademicRepo;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Cổng vào API Ban Giám hiệu (/api/gv/notices/*, /api/gv/ca/*, /api/v1/bgh/classes/*, ...).
 *  - Token nhân viên thật (sm_staff_tokens) hoặc token Sanctum (users) và vai trò phải là:
 *    Hiệu trưởng, Phó hiệu trưởng hoặc Quản trị.
 *  - CHỈ khi APP_ENV=local: chấp nhận "demo-token" của cổng demo (vai Hiệu trưởng).
 */
class NoticeAccess
{
    private const ROLES = ['super_admin', 'principal', 'vice_principal'];

    public function handle(Request $request, Closure $next)
    {
        $token = $request->bearerToken();

        if ($token === 'demo-token' && config('app.env') === 'local') {
            $request->attributes->set('sm_staff', [
                'id' => 0, 'username' => 'bgh_demo', 'name' => 'Hiệu trưởng (demo)',
                'role' => 'principal', 'role_label' => 'Hiệu trưởng',
            ]);
            return $next($request);
        }

        $staff = (new AcademicRepo(DB::connection()->getPdo()))->authenticate($token);
        if (!$staff) {
            return response()->json(['message' => 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'], 401);
        }

        $role = (string) ($staff['role'] ?? '');
        if (!in_array($role, self::ROLES, true)) {
            return response()->json(['message' => 'Chức năng này chỉ dành cho Ban Giám hiệu.'], 403);
        }

        $request->attributes->set('sm_staff', $staff);
        $request->attributes->set('sm_staff_token', $token);

        return $next($request);
    }
}
