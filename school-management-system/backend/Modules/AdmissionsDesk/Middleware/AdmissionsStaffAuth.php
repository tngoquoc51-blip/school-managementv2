<?php

namespace Modules\AdmissionsDesk\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Xác thực nhân sự cho Hồ sơ tuyển sinh.
 *  - read : academic, principal, super_admin, admin ...   - write: academic, super_admin, admin
 * Mặc định KHÔNG bắt đăng nhập riêng (dùng chung phiên của hệ thống). Muốn bật: ADMISSIONS_AUTH=true trong .env.
 * Nếu trình duyệt gửi Bearer token hợp lệ (sm_staff_tokens) thì dùng đúng tên người đó ghi vào lịch sử.
 */
class AdmissionsStaffAuth
{
    public const READ_ROLES  = ['academic', 'giao_vu', 'principal', 'vice_principal', 'super_admin', 'admin'];
    public const WRITE_ROLES = ['academic', 'giao_vu', 'super_admin', 'admin'];

    public function handle(Request $request, Closure $next, string $mode = 'read')
    {
        $strict = filter_var(env('ADMISSIONS_AUTH', false), FILTER_VALIDATE_BOOLEAN);
        $staff = null;
        if ($token = $request->bearerToken()) {
            $staff = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
                ->where('t.token_hash', hash('sha256', $token))->where('t.expires_at', '>', now()->format('Y-m-d H:i:s'))
                ->select('a.id', 'a.username', 'a.full_name', 'a.role', 'a.status')->first();
            if ($staff && $staff->status !== 'active') {
                $staff = null;
            }
        }
        if (! $strict) {
            $request->attributes->set('staff', $staff ?: (object) ['id' => 0, 'username' => 'giaovu', 'full_name' => 'Giáo vụ', 'role' => 'admin']);
            return $next($request);
        }
        if (! $staff) {
            return response()->json(['success' => false, 'message' => 'Phiên đăng nhập hết hạn, vui lòng đăng nhập lại.'], 401);
        }
        $allowed = $mode === 'write' ? self::WRITE_ROLES : self::READ_ROLES;
        if (! in_array($staff->role, $allowed, true)) {
            return response()->json(['success' => false, 'message' => $mode === 'write' ? 'Tài khoản chỉ có quyền xem.' : 'Bạn không có quyền truy cập Hồ sơ tuyển sinh.'], 403);
        }
        $request->attributes->set('staff', $staff);
        return $next($request);
    }
}
