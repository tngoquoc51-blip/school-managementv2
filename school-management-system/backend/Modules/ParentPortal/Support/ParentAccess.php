<?php

namespace Modules\ParentPortal\Support;

use Closure;
use Illuminate\Http\Request;

class ParentAccess
{
    public function handle(Request $request, Closure $next)
    {
        $owner = Ctx::authenticate($request);
        if (!$owner) {
            $why = $request->bearerToken() ? 'Mã đăng nhập không khớp tài khoản phụ huynh nào (kiểm tra bảng personal_access_tokens / sm_api_tokens).' : 'Yêu cầu không kèm mã đăng nhập (Authorization).';
            return response()->json(['success' => false, 'message' => 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 'reason' => $why], 401);
        }
        $request->attributes->set('pp_owner', $owner);
        return $next($request);
    }
}
