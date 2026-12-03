<?php

namespace Modules\Auth\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * Gắn vào nhóm 'api' (xem bootstrap/app.php) => áp dụng cho MỌI module.
 * Chỉ thu hồi phiên khi tài khoản bị KHÓA HẲN / ngừng hoạt động.
 * Khóa tạm (nhập sai mật khẩu) chỉ chặn việc đăng nhập mới, KHÔNG đá người đang dùng.
 */
class EnsureAccountActive
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user('sanctum');

        if ($user && ($user->status ?? 'active') !== 'active') {
            $user->tokens()->delete();

            return response()->json([
                'success' => false,
                'code'    => 'account_locked',
                'message' => 'Tài khoản đã bị khóa hoặc ngừng hoạt động.',
            ], 423);
        }

        return $next($request);
    }
}
