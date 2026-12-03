<?php

namespace Modules\Auth\Middleware;

use Closure;
use Illuminate\Http\Request;

/**
 * Áp tự động cho mọi module (trừ Auth) qua ModuleLoaderServiceProvider.
 * Quy tắc nằm trong config/module_access.php
 */
class EnsureModuleAccess
{
    public function handle(Request $request, Closure $next, string $module)
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['success' => false, 'code' => 'unauthenticated', 'message' => 'Chưa đăng nhập.'], 401);
        }

        if ($user->hasRole('super_admin')) {
            return $next($request);
        }

        $rules = config("module_access.modules.{$module}");
        $mode  = in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true) ? 'read' : 'write';
        $allowed = $rules[$mode] ?? [];

        if (! $allowed || ! $user->hasAnyRole($allowed)) {
            return response()->json([
                'success' => false,
                'code'    => 'forbidden_role',
                'message' => 'Vai trò của bạn không có quyền truy cập chức năng này.',
            ], 403);
        }

        return $next($request);
    }
}
