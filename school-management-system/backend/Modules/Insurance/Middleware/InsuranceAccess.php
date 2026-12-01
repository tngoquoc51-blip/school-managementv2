<?php

namespace Modules\Insurance\Middleware;

use Closure;
use Illuminate\Http\Request;
use Modules\Accountant\Middleware\StaffTokenAuth;

/**
 * Cổng vào API Bảo hiểm y tế.
 *  - Token nhân viên thật (sm_staff_tokens): kiểm tra vai trò bằng StaffTokenAuth (:read / :write).
 *  - CHỈ khi APP_ENV=local: chấp nhận "demo-token" của cổng đăng nhập Kế toán (vai Kế toán, được ghi)
 *    để chạy thử trên máy cá nhân không bị đẩy ra trang đăng nhập. Trên máy chủ thật token demo bị từ chối.
 */
class InsuranceAccess
{
    public function handle(Request $request, Closure $next, string $mode = 'read')
    {
        if ($request->bearerToken() === 'demo-token' && config('app.env') === 'local') {
            $request->attributes->set('staff', (object) [
                'id' => 0, 'username' => 'ketoan_demo', 'full_name' => 'Kế toán (chế độ thử)', 'role' => 'accountant',
            ]);
            return $next($request);
        }

        return app(StaffTokenAuth::class)->handle($request, $next, $mode);
    }
}
