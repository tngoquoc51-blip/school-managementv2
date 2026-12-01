<?php

namespace Modules\Statistics\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Ai được xem báo cáo thống kê. Tài chính chỉ dành cho nhóm có quyền (kiểm tra thêm trong controller). */
class ReportAccess
{
    public const ROLES = ['super_admin', 'principal', 'vice_principal', 'academic', 'accountant'];
    public const FINANCE_ROLES = ['super_admin', 'principal', 'vice_principal', 'accountant'];

    public function handle(Request $request, Closure $next)
    {
        $u = $request->user();
        if (! $u || ! $u->hasAnyRole(self::ROLES)) {
            return response()->json(['success' => false, 'message' => 'Bạn không có quyền xem báo cáo thống kê.'], 403);
        }
        return $next($request);
    }
}
