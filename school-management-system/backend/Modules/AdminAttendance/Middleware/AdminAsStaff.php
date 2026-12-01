<?php

namespace Modules\AdminAttendance\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * Cho tài khoản Quản trị (Sanctum) dùng lại nghiệp vụ điểm danh của Ban giám hiệu (GvAttendanceController):
 * gắn danh tính "super_admin" vào request như một nhân viên, để mọi quy tắc (khóa ngày, duyệt đơn, mở khóa tiết…) giữ nguyên
 * và dữ liệu luôn khớp với cổng BGH / GVCN / giáo viên / học sinh (cùng các bảng sm_att_*, sm_ca_*).
 * Phải đặt SAU auth:sanctum.
 */
class AdminAsStaff
{
    public function handle(Request $request, Closure $next)
    {
        $u = $request->user();
        if (! $u) {
            return response()->json(['message' => 'Chưa đăng nhập.'], 401);
        }
        $request->attributes->set('sm_staff', [
            'id' => 0,
            'username' => mb_substr((string) ($u->username ?? $u->email ?? 'admin'), 0, 40),
            'name' => mb_substr((string) ($u->name ?? 'Quản trị hệ thống'), 0, 80),
            'role' => 'super_admin',
            'role_label' => 'Quản trị hệ thống',
        ]);

        return $next($request);
    }
}
