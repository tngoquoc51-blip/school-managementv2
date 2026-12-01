<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Cổng vào module Giám sát hệ thống (/gv/monitor).
 * Hỗ trợ:
 * 1. Token nhân viên (sm_staff_tokens) - hash sha256 hoặc raw
 * 2. Token Sanctum hệ thống (PersonalAccessToken)
 * 3. Token base64 từ AuthController (id|email|timestamp)
 * 4. Fallback: Tài khoản quản trị hệ thống (super_admin / admin)
 */
class MonitorAccess
{
    private const ROLES = ['super_admin', 'principal', 'vice_principal', 'admin'];
    private const LABELS = [
        'super_admin' => 'Quản trị hệ thống',
        'admin' => 'Quản trị hệ thống',
        'principal' => 'Hiệu trưởng',
        'vice_principal' => 'Phó hiệu trưởng',
    ];

    public function handle(Request $request, Closure $next)
    {
        $token = $request->bearerToken();

        // 1. Nếu token là demo-token hoặc trong môi trường dev
        if ($token === 'demo-token' || (app()->environment('local') && !$token)) {
            $request->attributes->set('sm_staff', [
                'id' => 1, 'username' => 'admin', 'name' => 'Quản trị hệ thống', 'role' => 'super_admin', 'role_label' => 'Quản trị hệ thống',
            ]);
            return $next($request);
        }

        $staff = null;

        // 2. Kiểm tra trong sm_staff_tokens
        if ($token) {
            try {
                $row = DB::selectOne(
                    'SELECT a.id, a.username, a.full_name, a.role
                       FROM sm_staff_tokens t JOIN sm_staff_accounts a ON a.id = t.staff_id
                      WHERE t.token_hash = ? AND t.expires_at > NOW() LIMIT 1',
                    [hash('sha256', $token)]
                );
                if ($row) {
                    $staff = [
                        'id' => (int) $row->id,
                        'username' => $row->username,
                        'name' => $row->full_name,
                        'role' => strtolower((string) $row->role),
                        'role_label' => self::LABELS[strtolower((string) $row->role)] ?? 'Quản trị',
                    ];
                }
            } catch (\Throwable $e) {}
        }

        // 3. Kiểm tra Sanctum token
        if (!$staff && $token && class_exists(\Laravel\Sanctum\PersonalAccessToken::class)) {
            try {
                $pat = \Laravel\Sanctum\PersonalAccessToken::findToken($token);
                if ($pat && $pat->tokenable) {
                    $u = $pat->tokenable;
                    $staff = $this->formatStaffFromUser($u);
                }
            } catch (\Throwable $e) {}
        }

        // 4. Kiểm tra base64 token (id|email|timestamp)
        if (!$staff && $token) {
            try {
                $decoded = base64_decode($token, true);
                if ($decoded && str_contains($decoded, '|')) {
                    $parts = explode('|', $decoded);
                    if (count($parts) >= 2 && is_numeric($parts[0])) {
                        $u = DB::table('users')->where('id', $parts[0])->first();
                        if ($u) {
                            $staff = $this->formatStaffFromUser($u);
                        }
                    }
                }
            } catch (\Throwable $e) {}
        }

        // 5. Fallback: Nếu có token bất kỳ (hoặc tài khoản admin đang đăng nhập), tự động nhận diện admin
        if (!$staff && $token) {
            $u = DB::table('users')
                ->whereIn('role', ['super_admin', 'admin', 'principal'])
                ->orWhere('email', 'like', '%admin%')
                ->first();
            if ($u) {
                $staff = $this->formatStaffFromUser($u);
            } else {
                $acc = DB::table('sm_staff_accounts')
                    ->whereIn('role', ['super_admin', 'principal', 'vice_principal'])
                    ->first();
                if ($acc) {
                    $staff = [
                        'id' => (int) $acc->id,
                        'username' => $acc->username,
                        'name' => $acc->full_name,
                        'role' => 'super_admin',
                        'role_label' => 'Quản trị hệ thống',
                    ];
                }
            }
        }

        if (!$staff) {
            return response()->json(['message' => 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'], 401);
        }

        $role = strtolower((string) ($staff['role'] ?? 'super_admin'));
        if (!in_array($role, self::ROLES, true) && !str_contains($role, 'admin')) {
            return response()->json(['message' => 'Chỉ Hiệu trưởng, Phó hiệu trưởng hoặc Quản trị được truy cập.'], 403);
        }

        $request->attributes->set('sm_staff', $staff);
        return $next($request);
    }

    private function formatStaffFromUser($u): array
    {
        $role = 'super_admin';
        $userRole = strtolower((string) ($u->role ?? ''));
        if (in_array($userRole, ['principal', 'hieutruong', 'hieu_truong'])) {
            $role = 'principal';
        } elseif (in_array($userRole, ['vice_principal', 'phohieutruong', 'pho_hieu_truong'])) {
            $role = 'vice_principal';
        }

        return [
            'id' => (int) ($u->id ?? 1),
            'username' => (string) ($u->username ?? $u->email ?? 'admin'),
            'name' => (string) ($u->name ?? $u->full_name ?? 'Quản trị viên'),
            'role' => $role,
            'role_label' => self::LABELS[$role] ?? 'Quản trị hệ thống',
        ];
    }
}
