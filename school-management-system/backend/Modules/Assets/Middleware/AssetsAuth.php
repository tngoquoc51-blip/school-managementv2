<?php

namespace Modules\Assets\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Xác thực cho module Tài sản & vật tư.
 *
 * Chấp nhận (theo thứ tự):
 *   1. Token thật của nhân sự trong bảng sm_staff_tokens (lưu sha256).
 *   2. Token Sanctum của tài khoản hệ thống có vai trò kế toán / hiệu trưởng / hiệu phó / quản trị.
 *   3. "demo-token" (trang đăng nhập Kế toán hiện đang là đăng nhập thử) - CHỈ khi APP_ENV=local/testing
 *      hoặc ACCOUNTANT_AUTH=false. Trên server thật (APP_ENV=production) token này bị từ chối.
 *
 * Quyền: mode "read"  → accountant, principal, vice_principal, super_admin, admin
 *        mode "write" → accountant, super_admin, admin
 */
class AssetsAuth
{
    private const READ_ROLES  = ['accountant', 'principal', 'vice_principal', 'super_admin', 'admin'];
    private const WRITE_ROLES = ['accountant', 'super_admin', 'admin'];

    public function handle(Request $request, Closure $next, string $mode = 'read')
    {
        $devOpen = filter_var(env('ACCOUNTANT_AUTH', true), FILTER_VALIDATE_BOOLEAN) === false;
        $token = $request->bearerToken();

        if ($devOpen && ! $token) {
            $staff = $this->demoStaff();
        } elseif (! $token) {
            return $this->deny('Bạn chưa đăng nhập.', 401);
        } else {
            $staff = $this->fromStaffToken($token)
                ?? $this->fromSanctum($token)
                ?? ((str_starts_with($token, 'demo') && ($devOpen || in_array(config('app.env'), ['local', 'testing'], true))) ? $this->demoStaff() : null);
        }

        if (! $staff) {
            return $this->deny('Phiên đăng nhập không hợp lệ hoặc đã hết hạn, vui lòng đăng nhập lại.', 401);
        }

        $allowed = $mode === 'write' ? self::WRITE_ROLES : self::READ_ROLES;
        if (! in_array($staff->role, $allowed, true)) {
            return $this->deny($mode === 'write'
                ? 'Tài khoản của bạn chỉ có quyền xem, không được thao tác này.'
                : 'Bạn không có quyền truy cập khu vực Tài sản & Vật tư.', 403);
        }

        $request->attributes->set('staff', $staff);
        return $next($request);
    }

    private function fromStaffToken(string $token): ?object
    {
        try {
            $s = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->where('t.token_hash', hash('sha256', $token))->where('t.expires_at', '>', now()->format('Y-m-d H:i:s'))
                ->where('a.status', 'active')->first(['a.id', 'a.username', 'a.full_name', 'a.role']);
            return $s ?: null;
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function fromSanctum(string $token): ?object
    {
        if (! class_exists(\Laravel\Sanctum\PersonalAccessToken::class)) {
            return null;
        }
        try {
            $pat = \Laravel\Sanctum\PersonalAccessToken::findToken($token);
            $u = $pat?->tokenable;
            if (! $u || ! method_exists($u, 'getRoleNames')) {
                return null;
            }
            $roles = $u->getRoleNames()->all();
            foreach (['super_admin', 'admin', 'accountant', 'principal', 'vice_principal'] as $r) {
                if (in_array($r, $roles, true)) {
                    return (object) ['id' => (int) $u->id, 'username' => $u->email ?? ('user' . $u->id), 'full_name' => $u->name ?? 'Quản trị', 'role' => $r];
                }
            }
        } catch (\Throwable $e) {
        }
        return null;
    }

    /** Tài khoản kế toán thật đầu tiên trong sm_staff_accounts (để nhật ký ghi đúng tên), nếu không có thì dùng tên mặc định. */
    private function demoStaff(): object
    {
        try {
            $a = DB::table('sm_staff_accounts')->where('role', 'accountant')->where('status', 'active')->orderBy('id')->first(['id', 'username', 'full_name', 'role']);
            if ($a) {
                return $a;
            }
        } catch (\Throwable $e) {
        }
        return (object) ['id' => 0, 'username' => 'ketoan', 'full_name' => 'Kế toán', 'role' => 'accountant'];
    }

    private function deny(string $message, int $status)
    {
        return response()->json(['success' => false, 'message' => $message], $status);
    }
}
