<?php

namespace Modules\Refund\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Chạy SAU middleware FeeStaffToken của dự án.
 * Tìm thông tin nhân viên mà FeeStaffToken đã đặt vào request (thử nhiều tên khóa),
 * nếu không có thì tự kiểm tra Bearer token (sha256) trong sm_staff_tokens.
 * Kết quả: $request->attributes['rf_actor'] = [id, name, role].
 *
 * Nếu bạn biết tên khóa chính xác của FeeStaffToken, chỉ cần sửa mảng KEYS bên dưới.
 */
class RefundAuth
{
    private const KEYS = ['fee_staff', 'kt_staff', 'sm_fee_staff', 'fee_user', 'sm_staff', 'staff', 'user'];

    public function handle(Request $request, Closure $next)
    {
        $staff = null;
        foreach (self::KEYS as $k) {
            if ($request->attributes->has($k) && $request->attributes->get($k)) {
                $staff = (array) $request->attributes->get($k);
                break;
            }
        }
        $staff ??= $this->fromToken($request->bearerToken());

        if (! $staff) {
            return response()->json(['success' => false, 'message' => 'Không xác định được tài khoản kế toán. Hãy đăng nhập lại.'], 401);
        }

        $id = $staff['id'] ?? $staff['staff_id'] ?? null;
        $row = $id ? DB::table('sm_staff_accounts')->where('id', $id)->first(['id', 'full_name', 'role']) : null;

        $request->attributes->set('rf_actor', [
            'id' => $id ? (int) $id : null,
            'name' => $row->full_name ?? ($staff['full_name'] ?? $staff['name'] ?? 'Kế toán'),
            'role' => $row->role ?? ($staff['role'] ?? 'accountant'),
        ]);

        return $next($request);
    }

    private function fromToken(?string $token): ?array
    {
        if (! $token) {
            return null;
        }
        $r = DB::table('sm_staff_tokens as t')->join('sm_staff_accounts as a', 'a.id', '=', 't.staff_id')
            ->where('t.token_hash', hash('sha256', $token))->where('t.expires_at', '>', now())
            ->first(['a.id', 'a.full_name', 'a.role']);

        return $r ? ['id' => $r->id, 'full_name' => $r->full_name, 'role' => $r->role] : null;
    }
}
