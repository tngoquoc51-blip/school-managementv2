<?php

namespace App\Http\Middleware;

use App\Services\Notices\AcademicNoticeDelivery;
use Closure;
use Illuminate\Http\Request;

/**
 * Cổng vào API Thông báo của Cổng Giáo vụ (/api/gv/an/*).
 * Dùng token nhân viên thật (StaffToken); vai trò được phép: Giáo vụ, Hiệu trưởng, Phó hiệu trưởng, Quản trị.
 * Giáo viên bộ môn / chủ nhiệm không vào được.
 */
class AcademicNoticeAccess
{
    private const ROLES = ['academic', 'super_admin', 'principal', 'vice_principal'];

    public function handle(Request $request, Closure $next)
    {
        return app(StaffToken::class)->handle($request, function ($req) use ($next) {
            $role = (string) (((array) $req->attributes->get('sm_staff'))['role'] ?? '');
            if (! in_array($role, self::ROLES, true)) {
                return response()->json(['message' => 'Chức năng này chỉ dành cho Giáo vụ và Ban Giám hiệu.'], 403);
            }

            AcademicNoticeDelivery::sync();                 // chép lượt đọc mới nhất của học sinh / giáo viên
            $resp = $next($req);
            if (! $req->isMethod('GET')) {
                AcademicNoticeDelivery::sync(true);         // vừa gửi / thu hồi / nhắc lại → giao tới các cổng ngay
            }

            return $resp;
        });
    }
}
