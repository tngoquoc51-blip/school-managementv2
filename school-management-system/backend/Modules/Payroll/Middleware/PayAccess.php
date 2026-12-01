<?php

namespace Modules\Payroll\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Xác thực cho phân hệ Lương & Phụ cấp (dữ liệu nhạy cảm). Nhận 3 kiểu token như khu Kế toán.
 *   1) Sanctum (bảng users + vai trò Spatie)  2) AcademicRepo::authenticate  3) bảng sm_staff_tokens (sha256)
 * Đọc: accountant, principal, vice_principal, super_admin. Ghi: accountant, principal, super_admin. Duyệt bảng lương: principal, super_admin.
 */
class PayAccess
{
    public const READ_ROLES = ['accountant', 'principal', 'vice_principal', 'super_admin'];
    public const WRITE_ROLES = ['accountant', 'principal', 'super_admin'];
    public const APPROVE_ROLES = ['principal', 'super_admin'];

    public function handle(Request $request, Closure $next)
    {
        $token = $request->bearerToken() ?: $request->query('access_token');
        if (! $token) return $this->deny(401, 'Chưa đăng nhập');

        $who = $this->viaSanctum($token) ?? $this->viaAcademicRepo($token) ?? $this->viaTokenTable($token);
        if (! $who) return $this->deny(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại bằng tài khoản Kế toán.');

        $roles = array_values(array_intersect(self::READ_ROLES, $who['roles']));
        if (! $roles) return $this->deny(403, 'Tài khoản này không có quyền vào phân hệ Lương & Phụ cấp (vai trò: ' . (implode(', ', $who['roles']) ?: 'không có') . ')');

        $request->attributes->set('log_actor', [
            'id' => $who['id'], 'username' => $who['username'], 'full_name' => $who['full_name'],
            'role' => $roles[0], 'can_approve' => (bool) array_intersect(self::APPROVE_ROLES, $roles), 'can_admin' => (bool) array_intersect(self::WRITE_ROLES, $roles),
        ]);

        return $next($request);
    }

    private function viaSanctum(string $token): ?array
    {
        try {
            $pat = \Laravel\Sanctum\PersonalAccessToken::findToken($token);
            if (! $pat || ($pat->expires_at && $pat->expires_at->isPast())) return null;
            $user = $pat->tokenable;
            if (! $user) return null;
            $roles = method_exists($user, 'getRoleNames') ? $user->getRoleNames()->all() : [];
            foreach (['role', 'role_name', 'role_code'] as $a) if (! empty($user->{$a}) && is_string($user->{$a})) $roles[] = $user->{$a};
            return ['id' => (int) $user->getAuthIdentifier(), 'username' => (string) ($user->email ?? $user->username ?? ''),
                'full_name' => (string) ($user->name ?? $user->full_name ?? $user->email ?? ''), 'roles' => array_values(array_unique($roles))];
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function viaAcademicRepo(string $token): ?array
    {
        $repo = '\\App\\Support\\AcademicRepo';
        if (! class_exists($repo)) return null;
        try {
            $staff = (new $repo(DB::connection()->getPdo()))->authenticate($token);
            if (! $staff) return null;
            $s = is_array($staff) ? $staff : (array) json_decode(json_encode($staff), true);
            $id = $s['id'] ?? $s['staff_id'] ?? null; $role = $s['role'] ?? $s['role_code'] ?? $s['role_name'] ?? null;
            if ($id === null || ! $role) return null;
            return ['id' => (int) $id, 'username' => (string) ($s['username'] ?? ''), 'full_name' => (string) ($s['full_name'] ?? $s['name'] ?? $s['username'] ?? ''), 'roles' => [(string) $role]];
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function viaTokenTable(string $token): ?array
    {
        try {
            $row = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->where('t.token_hash', hash('sha256', $token))->where('t.expires_at', '>', date('Y-m-d H:i:s'))->where('a.status', 'active')
                ->first(['a.id', 'a.username', 'a.full_name', 'a.role']);
            return $row ? ['id' => (int) $row->id, 'username' => $row->username, 'full_name' => $row->full_name, 'roles' => [$row->role]] : null;
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function deny(int $code, string $msg)
    {
        return response()->json(['success' => false, 'message' => $msg, 'errors' => null], $code);
    }
}
