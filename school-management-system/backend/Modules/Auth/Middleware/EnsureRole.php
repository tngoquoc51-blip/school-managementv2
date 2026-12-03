<?php

namespace Modules\Auth\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Dùng: ->middleware('role.is:super_admin,principal') */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $user = $request->user();

        if (! $user || ! $user->hasAnyRole($roles)) {
            return response()->json([
                'success' => false,
                'code'    => 'forbidden_role',
                'message' => 'Vai trò của bạn không có quyền thực hiện chức năng này.',
            ], 403);
        }

        return $next($request);
    }
}
