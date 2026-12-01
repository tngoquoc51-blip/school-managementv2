<?php

namespace Modules\Academic\Middleware;

use App\Models\User;
use App\Support\AcademicRepo;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;
use Modules\Academic\Support\Bgh;
use Symfony\Component\HttpFoundation\Response;

/**
 * Xác thực & kiểm tra quyền truy cập khu vực Chuyên môn – Ban Giám hiệu (/api/v1/academic/bgh/*).
 * Chấp nhận:
 *   1) Token Sanctum (đăng nhập cổng chính /login)
 *   2) Token Staff (đăng nhập cổng BGH /login/bgh, bảng sm_staff_tokens)
 *   3) Demo token ở môi trường local
 */
class EnsureBghAccess
{
    private const ROLE_MAP = [
        'super_admin' => 'super_admin',
        'admin' => 'super_admin',
        'principal' => 'principal',
        'hieu_truong' => 'principal',
        'vice_principal' => 'vice_principal',
        'pho_hieu_truong' => 'vice_principal',
        'bgh' => 'principal',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $bearer = $request->bearerToken();

        // 0. Demo token ở môi trường local
        if ($bearer === 'demo-token' && config('app.env') === 'local') {
            $staff = [
                'id' => 0,
                'username' => 'bgh_demo',
                'name' => 'Hiệu trưởng (demo)',
                'role' => 'principal',
                'role_label' => 'Hiệu trưởng',
            ];
            $request->attributes->set('sm_staff', $staff);
            $u = new User();
            $u->id = 0;
            $u->name = 'Hiệu trưởng (demo)';
            $u->role = 'principal';
            $request->setUserResolver(fn () => $u);
            return $next($request);
        }

        // 1. Kiểm tra nếu đã có user từ Sanctum guard
        $user = $request->user();

        // 2. Nếu chưa có user nhưng bearer token là Sanctum token (chứa '|')
        if (!$user && $bearer && str_contains($bearer, '|')) {
            try {
                $pat = PersonalAccessToken::findToken($bearer);
                if ($pat && $pat->tokenable) {
                    $user = $pat->tokenable;
                    $request->setUserResolver(fn () => $user);
                }
            } catch (\Throwable $e) {}
        }

        if ($user) {
            $roles = $this->resolveUserRoles($user);
            if (array_intersect($roles, Bgh::ROLES)) {
                return $next($request);
            }
            return response()->json(['success' => false, 'message' => 'Bạn không có quyền truy cập khu vực Ban Giám hiệu'], 403);
        }

        // 3. Nếu không phải Sanctum token, kiểm tra qua AcademicRepo (sm_staff_tokens)
        if ($bearer) {
            try {
                $staff = (new AcademicRepo(DB::connection()->getPdo()))->authenticate($bearer);
                if ($staff) {
                    $role = (string) ($staff['role'] ?? '');
                    $norm = self::ROLE_MAP[$role] ?? $role;
                    if (in_array($norm, Bgh::ROLES, true)) {
                        $request->attributes->set('sm_staff', $staff);
                        $u = new User();
                        $u->id = $staff['id'] ?? 1;
                        $u->name = $staff['name'] ?? $staff['full_name'] ?? 'Ban Giám hiệu';
                        $u->role = $norm;
                        $request->setUserResolver(fn () => $u);
                        return $next($request);
                    }
                    return response()->json(['success' => false, 'message' => 'Bạn không có quyền truy cập khu vực Ban Giám hiệu'], 403);
                }
            } catch (\Throwable $e) {}
        }

        return response()->json(['success' => false, 'message' => 'Chưa đăng nhập'], 401);
    }

    private function resolveUserRoles($user): array
    {
        $roles = [];
        if (method_exists($user, 'getRoleNames')) {
            try {
                $roles = $user->getRoleNames()->values()->all();
            } catch (\Throwable $e) {}
        }

        if (empty($roles)) {
            try {
                $rows = DB::select(
                    'SELECT r.name FROM model_has_roles mr JOIN roles r ON r.id = mr.role_id WHERE mr.model_id = ? AND mr.model_type IN (?, ?)',
                    [$user->getKey(), get_class($user), 'App\\Models\\User']
                );
                $roles = array_map(fn ($r) => $r->name, $rows);
            } catch (\Throwable $e) {}
        }

        if (empty($roles) && !empty($user->role)) {
            $roles = [(string) $user->role];
        }

        if (empty($roles) && !empty($user->current_role)) {
            $roles = [(string) $user->current_role];
        }

        if (empty($roles)) {
            $uname = strtolower((string) ($user->username ?? ''));
            $email = strtolower((string) ($user->email ?? ''));
            if (str_contains($uname, 'hieutruong') || str_contains($uname, 'bgh') || str_contains($email, 'hieutruong') || str_contains($email, 'bgh')) {
                $roles = ['principal'];
            } elseif (in_array($uname, ['admin', 'superadmin'], true) || str_contains($email, 'admin@')) {
                $roles = ['super_admin'];
            }
        }

        return array_map(fn ($r) => self::ROLE_MAP[strtolower($r)] ?? strtolower($r), $roles);
    }
}
